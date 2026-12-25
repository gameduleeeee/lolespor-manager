import type {
  Champion, DraftState, Fixture, GameResult, GameState, MatchSession, MatchSummary, Player, PlayerGameStat,
  Role, TacticStyle, Team, TimelineEvent,
} from '../types';
import { CHAMPIONS, DIFFICULTY_SETTINGS, ROLE_LABEL, ROLES, TACTIC_STYLES, formatDate, money } from './data';
import {
  addHistory, addLedger, addNews, advanceKnowledge, analystDraftBonus, applyWeeklyFinances, chance, clamp,
  coachQualityFor, draftOrder, ensureRelations, equipmentAverage, fillLineup, fixtureWinnerId, getMainPlayers,
  getNextUserFixture, getRelation, getStaffQuality, getStandings, getStarters, getTeam, getUserTeam, isStarter,
  newDraftState, overall, phaseForDay, pick, roleRating, rint, rnd, rosterRating,
  runDailyTraining, seriesScore, setForm, setMorale, tacticAdvantage, tacticName, tacticTr, weeklyPlayerDevelopment,
  weeklySquadMood,
} from './core';
import { ensureBrackets, refreshStaffMarket, weeklyAIBusiness } from './world';

/* ------------------------------------------------------------------ */
/* Takım gücü                                                          */
/* ------------------------------------------------------------------ */

export const STYLE_PICK_TAGS: Record<TacticStyle, string[]> = {
  aggressive: ['early', 'tempo', 'pick'], scaling: ['scaling', 'teamfight'], teamfight: ['teamfight', 'objective'],
  splitpush: ['splitpush', 'scaling'], objective: ['objective', 'tempo'], pick: ['pick', 'tempo'],
  rotation: ['tempo', 'objective', 'splitpush'], balanced: ['objective', 'teamfight', 'tempo'],
};

export function startingSynergy(state: GameState, teamId: string): number {
  const starters = getStarters(state, teamId);
  if (starters.length < 2) return 50;
  let sum = 0, n = 0;
  for (let i = 0; i < starters.length; i++) {
    for (let j = i + 1; j < starters.length; j++) {
      sum += teamId === state.userTeamId ? getRelation(state, starters[i].player.id, starters[j].player.id) : 58;
      n++;
    }
  }
  return n ? sum / n : 50;
}

export function teamPower(
  state: GameState, teamId: string, ownStyle: TacticStyle, oppStyle: TacticStyle, isHome: boolean,
  draftMod = 0, prepBonus = 0,
): number {
  const team = getTeam(state, teamId);
  const starters = getStarters(state, teamId);
  let sum = 0;
  for (const s of starters) {
    const p = s.player;
    if (p.injuryWeeks > 0) continue;
    const rr = roleRating(p.attrs, s.role);
    const mult = 0.86 + (p.form / 100) * 0.14 + (p.morale / 100) * 0.075 - (p.fatigue / 100) * 0.1
      + ((p.trust - 50) / 100) * 0.02 + (p.experience - 50) / 1400;
    sum += rr * mult * (s.outOfRole ? 0.86 : 1);
  }
  let base = sum / 5; // eksik ilk beş oyuncusu ağır cezalandırılır
  const coach = coachQualityFor(state, team);
  base += (coach - 60) * 0.0022;
  const synergy = startingSynergy(state, teamId);
  base += ((synergy - 50) / 100) * 0.09;
  if (team.isUser) {
    const f = state.facilities;
    base += (f.trainingArea + f.scrimRoom + f.coachRoom) * 0.0014 + equipmentAverage(state) * 0.0012;
    base += prepBonus + (state.flags.bootcampDays > 0 ? 0.012 : 0);
    base += (getStaffQuality(state, 'PSYCHOLOGIST') * 0.00003);
  } else {
    base *= DIFFICULTY_SETTINGS[state.difficulty].aiMult;
  }
  return base + tacticAdvantage(ownStyle, oppStyle) + draftMod + (isHome ? 0.012 : 0);
}
function styleFor(state: GameState, teamId: string, override?: TacticStyle | null): TacticStyle {
  if (teamId === state.userTeamId && override) return override;
  return getTeam(state, teamId).style;
}

/* ------------------------------------------------------------------ */
/* Harita simülasyonu                                                  */
/* ------------------------------------------------------------------ */

const KILL_W: Record<Role, number> = { TOP: 0.12, JGL: 0.15, MID: 0.22, ADC: 0.35, SUP: 0.08 };
const DEATH_W: Record<Role, number> = { TOP: 0.18, JGL: 0.2, MID: 0.16, ADC: 0.15, SUP: 0.23 };
const ASSIST_W: Record<Role, number> = { TOP: 0.13, JGL: 0.2, MID: 0.23, ADC: 0.19, SUP: 0.3 };

function allocate(total: number, items: { id: string; role: Role }[], weights: Record<Role, number>, noise = 0.28): Record<string, number> {
  const out: Record<string, number> = {};
  if (!items.length) return out;
  const raw = items.map((it) => ({ id: it.id, w: Math.max(0.02, weights[it.role] * rnd(1 - noise, 1 + noise)) }));
  const sum = raw.reduce((s, x) => s + x.w, 0);
  let allocated = 0;
  const fractions: { id: string; frac: number }[] = [];
  for (const x of raw) {
    const exact = (x.w / sum) * total;
    const base = Math.floor(exact);
    out[x.id] = base;
    allocated += base;
    fractions.push({ id: x.id, frac: exact - base });
  }
  fractions.sort((a, b) => b.frac - a.frac);
  let i = 0;
  while (allocated < total) {
    const f = fractions[i % fractions.length];
    out[f.id] += 1;
    allocated++;
    i++;
  }
  return out;
}

function timelineFor(
  home: Team, away: Team, homeWon: boolean, duration: number, kills: [number, number],
  dragons: [number, number], barons: [number, number], towers: [number, number], champNames?: { home: string[]; away: string[] },
): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  const winSide: 'home' | 'away' = homeWon ? 'home' : 'away';
  const loseSide: 'home' | 'away' = homeWon ? 'away' : 'home';
  const sideTeam = (s: 'home' | 'away') => (s === 'home' ? home : away);
  const sideKills = (s: 'home' | 'away') => (s === 'home' ? kills[0] : kills[1]);
  const sideDragons = (s: 'home' | 'away') => (s === 'home' ? dragons[0] : dragons[1]);
  const sideBarons = (s: 'home' | 'away') => (s === 'home' ? barons[0] : barons[1]);
  const sideTowers = (s: 'home' | 'away') => (s === 'home' ? towers[0] : towers[1]);
  const champFor = (s: 'home' | 'away') => {
    const names = s === 'home' ? champNames?.home : champNames?.away;
    return names && names.length ? pick(names) : pick(CHAMPIONS).name;
  };
  // İlk kan
  const fbMinute = rint(3, 8);
  if (sideKills(winSide) + sideKills(loseSide) > 0) {
    events.push({ minute: fbMinute, type: 'blood', side: winSide, text: `${champFor(winSide)} ilk kanı getiriyor; ${sideTeam(winSide).short} erken avantaj arıyor.` });
  }
  // Ejderler
  const dragonNames = ['Ateş Ejderi', 'Toprak Ejderi', 'Rüzgâr Ejderi', 'Su Ejderi', 'Kimyasal Ejderi', 'Hextech Ejderi'];
  const dragonTotal = dragons[0] + dragons[1];
  let dMin = 7 + rint(0, 3);
  for (let i = 0; i < Math.min(5, dragonTotal); i++) {
    const side: 'home' | 'away' = i < dragons[0] ? 'home' : 'away';
    events.push({ minute: dMin, type: 'dragon', side, text: `${sideTeam(side).short}, ${pick(dragonNames)}'ni alarak hedef puanını artırıyor.` });
    dMin += rint(4, 5);
  }
  // Kuleler
  for (let i = 0; i < 3; i++) {
    const side: 'home' | 'away' = i < 2 ? winSide : loseSide;
    events.push({ minute: 11 + i * rint(3, 5) + rint(0, 2), type: 'tower', side, text: `${sideTeam(side).short} ${i === 0 ? 'ilk kuleyi' : i === 1 ? 'iç kuleyi' : 'bir yan kuleyi'} yıkıyor.` });
  }
  // Baronlar
  let bMin = 20 + rint(0, 3);
  for (let i = 0; i < Math.min(3, barons[0] + barons[1]); i++) {
    const side: 'home' | 'away' = i < barons[0] ? 'home' : 'away';
    events.push({ minute: bMin, type: 'baron', side, text: `${sideTeam(side).short} Baron Nashor'u ele geçiriyor! ${side === winSide ? 'Altın farkı açılıyor.' : 'Rakip nefes almakta zorlanıyor.'}` });
    bMin += rint(6, 7);
  }
  // Takım savaşı / ace
  const maxKills = Math.max(kills[0], kills[1]);
  if (maxKills >= 12 || chance(0.55)) {
    events.push({ minute: rint(23, Math.max(24, duration - 6)), type: 'ace', side: winSide, text: `${sideTeam(winSide).short} büyük takım savaşını kazanıyor; ${champFor(winSide)} öne çıkıyor!` });
  }
  events.push({ minute: duration, type: 'end', side: winSide, text: `${sideTeam(winSide).short} Nexus'u patlatıyor ve haritayı kazanıyor. (${kills[0]}-${kills[1]}, ${Math.floor(duration)} dk)` });
  events.sort((a, b) => a.minute - b.minute);
  // Son olayın final olduğundan emin ol
  const final = events.pop() as TimelineEvent;
  events.push({ ...final, minute: duration, type: 'end' });
  return events;
}

export interface SimMapOptions {
  userStyle?: TacticStyle | null;
  draftModifier?: { home: number; away: number };
  prepBonus?: number;
  champNames?: { home: string[]; away: string[] };
  neutral?: boolean;
}

export function simulateMap(state: GameState, homeId: string, awayId: string, opts: SimMapOptions = {}): GameResult {
  const home = getTeam(state, homeId);
  const away = getTeam(state, awayId);
  const homeStyle = styleFor(state, homeId, opts.userStyle);
  const awayStyle = styleFor(state, awayId, opts.userStyle);
  const homePower = teamPower(state, homeId, homeStyle, awayStyle, !opts.neutral, opts.draftModifier?.home ?? 0, homeId === state.userTeamId ? (opts.prepBonus ?? 0) : 0);
  const awayPower = teamPower(state, awayId, awayStyle, homeStyle, false, opts.draftModifier?.away ?? 0, awayId === state.userTeamId ? (opts.prepBonus ?? 0) : 0);
  const winProb = 1 / (1 + Math.exp(-(homePower - awayPower) / 0.055));
  const homeWon = Math.random() < winProb;
  const winnerId = homeWon ? homeId : awayId;
  const loserId = homeWon ? awayId : homeId;
  const duration = rint(24, 41);
  const winnerKills = rint(9, 22) + Math.round(Math.max(0, (homeWon ? winProb : 1 - winProb) - 0.5) * 10);
  let loserKills = clamp(Math.round(winnerKills * rnd(0.35, 0.86)), 3, winnerKills - 1);
  if (loserKills < 1) loserKills = 1;
  const kills: [number, number] = homeWon ? [winnerKills, loserKills] : [loserKills, winnerKills];

  const winnerGold = rint(57, 71) * 1000 + duration * 260;
  const loserGold = Math.max(40000, winnerGold - rint(6000, 20000));
  const gold: [number, number] = homeWon ? [winnerGold, loserGold] : [loserGold, winnerGold];

  const winnerTowers = rint(6, 11);
  const loserTowers = rint(0, 5);
  const towers: [number, number] = homeWon ? [winnerTowers, loserTowers] : [loserTowers, winnerTowers];
  const winnerDragons = rint(1, 5);
  const loserDragons = rint(0, 3);
  const dragons: [number, number] = homeWon ? [winnerDragons, loserDragons] : [loserDragons, winnerDragons];
  const winnerBarons = Math.max(0, rint(0, 3) - (chance(0.25) ? 1 : 0));
  const loserBarons = winnerBarons >= 2 ? rint(0, 1) : rint(0, 2);
  const barons: [number, number] = homeWon ? [winnerBarons, loserBarons] : [loserBarons, winnerBarons];

  const homeStarters = getStarters(state, homeId).filter((s) => s.player.injuryWeeks <= 0);
  const awayStarters = getStarters(state, awayId).filter((s) => s.player.injuryWeeks <= 0);
  const homeItems = homeStarters.map((s) => ({ id: s.player.id, role: s.role }));
  const awayItems = awayStarters.map((s) => ({ id: s.player.id, role: s.role }));
  const homeKillsAlloc = allocate(kills[0], homeItems, KILL_W);
  const awayKillsAlloc = allocate(kills[1], awayItems, KILL_W);
  const homeDeathsAlloc = allocate(kills[1], homeItems, DEATH_W);
  const awayDeathsAlloc = allocate(kills[0], awayItems, DEATH_W);
  const homeAssistsAlloc = allocate(Math.round(kills[0] * 2.15), homeItems, ASSIST_W);
  const awayAssistsAlloc = allocate(Math.round(kills[1] * 2.15), awayItems, ASSIST_W);

  const playerStats: Record<string, PlayerGameStat> = {};
  const ratingFor = (p: Player, won: boolean, role: Role): number => {
    const base = 5.75 + (won ? 0.95 : -0.45) + rnd(-1.15, 1.35) + (roleRating(p.attrs, role) - 65) / 38 + (p.form - 65) / 220;
    return clamp(base, 3.0, 9.7);
  };
  const fillStats = (starters: { role: Role; player: Player }[], kAlloc: Record<string, number>, dAlloc: Record<string, number>, aAlloc: Record<string, number>, won: boolean) => {
    for (const s of starters) {
      const p = s.player;
      playerStats[p.id] = {
        kills: kAlloc[p.id] ?? 0, deaths: dAlloc[p.id] ?? 0, assists: aAlloc[p.id] ?? 0,
        rating: Math.round(ratingFor(p, won, s.role) * 10) / 10, mvp: false,
      };
    }
  };
  fillStats(homeStarters, homeKillsAlloc, homeDeathsAlloc, homeAssistsAlloc, homeWon);
  fillStats(awayStarters, awayKillsAlloc, awayDeathsAlloc, awayAssistsAlloc, !homeWon);

  // MVP: kazanan takımdan en yüksek performans
  const winnerStarters = homeWon ? homeStarters : awayStarters;
  let mvpId = winnerStarters.length ? winnerStarters[0].player.id : '';
  let best = -1;
  for (const s of winnerStarters) {
    const st = playerStats[s.player.id];
    if (!st) continue;
    const score = st.rating + st.kills * 0.035 + st.assists * 0.012 - st.deaths * 0.02 + rnd(0, 0.35) + (s.player.attrs.clutch - 60) / 300;
    if (score > best) { best = score; mvpId = s.player.id; }
  }
  if (mvpId && playerStats[mvpId]) {
    playerStats[mvpId].mvp = true;
    playerStats[mvpId].rating = Math.min(10, Math.round((playerStats[mvpId].rating + 0.3) * 10) / 10);
  }
  const timeline = timelineFor(home, away, homeWon, duration, kills, dragons, barons, towers, opts.champNames);
  return {
    homeId, awayId, winnerId, kills, gold, towers, dragons, barons, duration, playerStats, timeline, mvpPlayerId: mvpId,
  };
}

export function applyGameStats(state: GameState, games: GameResult[]): void {
  for (const game of games) {
    for (const [pid, st] of Object.entries(game.playerStats)) {
      const p = state.players[pid];
      if (!p) continue;
      p.seasonStats.games += 1;
      p.seasonStats.kills += st.kills;
      p.seasonStats.deaths += st.deaths;
      p.seasonStats.assists += st.assists;
      p.seasonStats.ratingSum += st.rating;
      if (st.mvp) { p.seasonStats.mvps += 1; p.careerMVPs += 1; }
      p.careerGames += 1;
    }
  }
}

export function applySeriesMorale(state: GameState, teamId: string, won: boolean, games: GameResult[]): void {
  const team = getTeam(state, teamId);
  const participants = new Set<string>();
  for (const g of games) for (const id of Object.keys(g.playerStats)) participants.add(id);
  for (const p of getMainPlayers(state, teamId)) {
    if (participants.has(p.id)) {
      const ratings: number[] = [];
      for (const g of games) if (g.playerStats[p.id]) ratings.push(g.playerStats[p.id].rating);
      const avg = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 6;
      p.fatigue = clamp(p.fatigue + rint(3, 7), 0, 100);
      setForm(p, won ? (avg >= 7 ? rint(2, 5) : rint(0, 2)) : (avg < 5.5 ? -rint(3, 6) : -rint(1, 3)));
      setMorale(p, won ? rint(2, 6) : (p.personality.professionalism > 75 ? -rint(1, 3) : -rint(3, 7)));
      if (!won && avg < 5.3 && (p.personality.ego > 70 || p.personality.ambition > 72) && chance(0.25)) {
        setMorale(p, -3);
      }
    } else {
      p.fatigue = clamp(p.fatigue - 2, 0, 100);
    }
  }
  void team;
  if (teamId === state.userTeamId) {
    if (won) { state.flags.winsStreak += 1; state.flags.lossesStreak = 0; state.fans = Math.round(state.fans * (1.004 + Math.min(0.012, team.reputation / 5000))); }
    else { state.flags.lossesStreak += 1; state.flags.winsStreak = 0; state.fans = Math.round(state.fans * 0.9975); }
  }
}

/* ------------------------------------------------------------------ */
/* Otomatik seri (kullanıcı yok)                                       */
/* ------------------------------------------------------------------ */

export function simulateSeriesAuto(state: GameState, fixture: Fixture): void {
  if (fixture.played) return;
  let homeWins = 0, awayWins = 0;
  const needed = Math.ceil(fixture.format / 2);
  let guard = 0;
  while (homeWins < needed && awayWins < needed && guard++ < 7) {
    const game = simulateMap(state, fixture.homeId, fixture.awayId, {});
    fixture.games.push(game);
    if (game.winnerId === fixture.homeId) homeWins++; else awayWins++;
  }
  fixture.played = true;
  applyGameStats(state, fixture.games);
  applySeriesMorale(state, fixture.homeId, homeWins > awayWins, fixture.games);
  applySeriesMorale(state, fixture.awayId, awayWins > homeWins, fixture.games);
}

/* ------------------------------------------------------------------ */
/* Draft sistemi                                                       */
/* ------------------------------------------------------------------ */

function usedChamps(draft: DraftState): Set<string> {
  return new Set([...draft.bans.map((b) => b.champId), ...draft.picks.map((p) => p.champId)]);
}
function aiTeamId(draft: DraftState): string {
  return draft.userSide === 'home' ? draft.awayId : draft.homeId;
}
function userTeamId(draft: DraftState): string {
  return draft.userSide === 'home' ? draft.homeId : draft.awayId;
}
function teamIdForSide(draft: DraftState, side: 'user' | 'ai'): string {
  return side === 'user' ? userTeamId(draft) : aiTeamId(draft);
}
export function sideOfTeam(draft: DraftState, teamId: string): 'home' | 'away' {
  return draft.homeId === teamId ? 'home' : 'away';
}
function unfilledRoles(draft: DraftState, side: 'user' | 'ai'): Role[] {
  const filled = new Set(draft.picks.filter((p) => p.side === side).map((p) => p.role));
  return ROLES.filter((r) => !filled.has(r));
}
function playerForRole(state: GameState, teamId: string, role: Role): Player | undefined {
  return getStarters(state, teamId).find((s) => s.role === role)?.player ?? getMainPlayers(state, teamId).find((p) => p.role === role);
}
export function champFit(state: GameState, teamId: string, champ: Champion, role: Role): number {
  const player = playerForRole(state, teamId, role);
  const pool = player ? player.attrs.championPool / 100 : 0.6;
  const style = getTeam(state, teamId).style;
  const styleTags = STYLE_PICK_TAGS[style] ?? [];
  const overlap = champ.tags.filter((t) => styleTags.includes(t)).length;
  const offRole = champ.role !== role ? 0.7 : 1;
  return champ.rating * offRole * (0.86 + 0.22 * pool + Math.min(0.09, overlap * 0.045));
}
function aiChooseBan(state: GameState, draft: DraftState): string {
  const used = usedChamps(draft);
  const opponent = teamIdForSide(draft, 'user');
  const oppUnfilled = unfilledRoles(draft, 'user');
  let bestId = '';
  let bestScore = -1;
  for (const champ of CHAMPIONS) {
    if (used.has(champ.id)) continue;
    let score = champ.rating * 0.16;
    for (const role of ROLES) {
      const fit = champFit(state, opponent, champ, role);
      score = Math.max(score, fit * (oppUnfilled.includes(role) ? 1.13 : 0.96));
    }
    score += rnd(-2.2, 2.2);
    if (score > bestScore) { bestScore = score; bestId = champ.id; }
  }
  return bestId;
}
function aiChoosePick(state: GameState, draft: DraftState): { champId: string; role: Role } {
  const used = usedChamps(draft);
  const teamId = aiTeamId(draft);
  const roles = unfilledRoles(draft, 'ai');
  let bestId = '';
  let bestRole: Role = roles[0] ?? 'MID';
  let bestScore = -1;
  for (const champ of CHAMPIONS) {
    if (used.has(champ.id)) continue;
    for (const role of roles) {
      const score = champFit(state, teamId, champ, role) + rnd(-2.6, 2.6);
      if (score > bestScore) { bestScore = score; bestId = champ.id; bestRole = role; }
    }
  }
  return { champId: bestId, role: bestRole };
}
function runAiDraft(state: GameState, draft: DraftState): void {
  while (draft.step < draft.order.length && !draft.complete) {
    const action = draft.order[draft.step];
    if (action.side !== 'ai') break;
    if (action.type === 'ban') {
      const id = aiChooseBan(state, draft);
      if (id) draft.bans.push({ side: 'ai', champId: id });
    } else {
      const { champId, role } = aiChoosePick(state, draft);
      if (champId) draft.picks.push({ side: 'ai', champId, role });
    }
    draft.step += 1;
  }
  if (draft.step >= draft.order.length) draft.complete = true;
}
export function isUserDraftTurn(draft: DraftState): boolean {
  return !draft.complete && draft.order[draft.step]?.side === 'user';
}
export function userDraftAction(state: GameState, draft: DraftState, champId: string): { ok: boolean; message?: string } {
  return applyDraftAction(state, draft, champId);
}
function applyDraftAction(state: GameState, draft: DraftState, champId: string): { ok: boolean; message?: string } {
  if (draft.complete) return { ok: false, message: 'Draft tamamlandı.' };
  const action = draft.order[draft.step];
  if (!action || action.side !== 'user') return { ok: false, message: 'Sıra rakipte.' };
  if (usedChamps(draft).has(champId)) return { ok: false, message: 'Bu şampiyon zaten seçildi veya yasaklandı.' };
  const champ = CHAMPIONS.find((c) => c.id === champId);
  if (!champ) return { ok: false, message: 'Şampiyon bulunamadı.' };
  if (action.type === 'ban') {
    draft.bans.push({ side: 'user', champId });
  } else {
    const teamId = userTeamId(draft);
    const options = unfilledRoles(draft, 'user');
    let role: Role = champ.role;
    if (!options.includes(champ.role)) {
      let best = -1;
      for (const r of options) {
        const fit = champFit(state, teamId, champ, r) + rnd(-1.2, 1.2);
        if (fit > best) { best = fit; role = r; }
      }
    }
    draft.picks.push({ side: 'user', champId, role });
  }
  draft.step += 1;
  runAiDraft(state, draft);
  return { ok: true };
}
export function draftScores(state: GameState, draft: DraftState): { home: number; away: number; user: number; ai: number } {
  const scoreSide = (side: 'user' | 'ai') => {
    const teamId = teamIdForSide(draft, side);
    const picks = draft.picks.filter((p) => p.side === side);
    if (!picks.length) return 55;
    const total = picks.reduce((s, pk) => {
      const champ = CHAMPIONS.find((c) => c.id === pk.champId);
      return s + (champ ? champFit(state, teamId, champ, pk.role) : 60);
    }, 0);
    return total / picks.length;
  };
  const user = scoreSide('user');
  const ai = scoreSide('ai');
  return draft.userSide === 'home' ? { home: user, away: ai, user, ai } : { home: ai, away: user, user, ai };
}
export function computeDraftModifier(state: GameState, draft: DraftState): { home: number; away: number; notes: string[] } {
  const s = draftScores(state, draft);
  const analyst = analystDraftBonus(state);
  const raw = clamp((s.user - s.ai) * 0.0032 + analyst, -0.046, 0.046);
  const notes: string[] = [];
  notes.push(`Draft değeri — ${getTeam(state, userTeamId(draft)).short}: ${s.user.toFixed(1)} · ${getTeam(state, aiTeamId(draft)).short}: ${s.ai.toFixed(1)}`);
  if (raw >= 0) notes.push(`Draft üstünlüğü kadronuza +%${(raw * 100).toFixed(1)} güç katıyor.`);
  else notes.push(`Rakip draftı ${(-raw * 100).toFixed(1)} puan önde; maç içi taktik değişikliği kritik.`);
  if (analyst > 0.006) notes.push('Analist ekibinizin hazırladığı rakip raporu draftı güçlendirdi.');
  return draft.userSide === 'home' ? { home: raw, away: -raw, notes } : { home: -raw, away: raw, notes };
}

/* ------------------------------------------------------------------ */
/* Kullanıcı maç oturumu                                               */
/* ------------------------------------------------------------------ */

export function openMatchSession(state: GameState, fixtureId: string): { ok: boolean; message?: string } {
  const fixture = state.fixtures.find((f) => f.id === fixtureId);
  if (!fixture) return { ok: false, message: 'Maç bulunamadı.' };
  if (fixture.played) return { ok: false, message: 'Bu maç oynandı.' };
  if (fixture.homeId !== state.userTeamId && fixture.awayId !== state.userTeamId) return { ok: false, message: 'Bu maçta takımınız yer almıyor.' };
  if (state.pendingEvents.length) return { ok: false, message: 'Önce bekleyen kararı çözmelisiniz.' };
  fillLineup(state);
  const userSide: 'home' | 'away' = fixture.homeId === state.userTeamId ? 'home' : 'away';
  const draft = newDraftState(fixture.homeId, fixture.awayId, userSide);
  runAiDraft(state, draft);
  state.matchSession = {
    fixtureId: fixture.id, stage: 'draft', draft, draftModifier: { home: 0, away: 0, notes: [] }, games: [], wins: [0, 0],
    tacticOverride: null, summary: null,
  };
  state.pendingMatchId = fixture.id;
  return { ok: true };
}
export function submitDraft(state: GameState, session: MatchSession): { ok: boolean; message?: string } {
  if (!session.draft || !session.draft.complete) return { ok: false, message: 'Draft henüz tamamlanmadı.' };
  session.draftModifier = computeDraftModifier(state, session.draft);
  session.stage = 'playing';
  return { ok: true };
}
export function simulateSessionNextGame(state: GameState, session: MatchSession): { ok: boolean; message?: string } {
  if (session.stage !== 'playing') return { ok: false, message: 'Maç şu anda oynanamaz.' };
  const fixture = state.fixtures.find((f) => f.id === session.fixtureId);
  if (!fixture) return { ok: false, message: 'Maç bulunamadı.' };
  const needed = Math.ceil(fixture.format / 2);
  let champNames: { home: string[]; away: string[] } | undefined;
  if (session.draft) {
    const nameFor = (side: 'home' | 'away') => session.draft!.picks
      .filter((p) => (p.side === (session.draft!.userSide === side ? 'user' : 'ai')))
      .map((p) => CHAMPIONS.find((c) => c.id === p.champId)?.name ?? '');
    champNames = { home: nameFor('home'), away: nameFor('away') };
  }
  const game = simulateMap(state, fixture.homeId, fixture.awayId, {
    userStyle: session.tacticOverride, draftModifier: session.draftModifier, prepBonus: state.flags.prepBonus, champNames,
  });
  session.games.push(game);
  if (game.winnerId === fixture.homeId) session.wins[0] += 1; else session.wins[1] += 1;
  if (session.wins[0] >= needed || session.wins[1] >= needed) {
    finishUserSeries(state, fixture, session);
  }
  return { ok: true };
}
function prizeForStage(stage: Fixture['stage'], won: boolean, isFinalMatch: boolean): number {
  switch (stage) {
    case 'regular': return won ? 2500 : 0;
    case 'semi': return won ? 20000 : 10000;
    case 'final': return won ? 70000 : 35000;
    case 'worlds-qf': return won ? 40000 : 15000;
    case 'worlds-sf': return won ? 60000 : 30000;
    case 'worlds-final': return won ? 200000 : 90000;
    default: return 0;
  }
}
function finishUserSeries(state: GameState, fixture: Fixture, session: MatchSession): void {
  const user = getUserTeam(state);
  fixture.games = session.games;
  fixture.played = true;
  const userWon = fixtureWinnerId(fixture) === state.userTeamId;
  session.stage = 'result';
  if (state.pendingMatchId === fixture.id) state.pendingMatchId = null;
  applyGameStats(state, session.games);
  applySeriesMorale(state, fixture.homeId, session.wins[0] > session.wins[1], session.games);
  applySeriesMorale(state, fixture.awayId, session.wins[1] > session.wins[0], session.games);
  state.flags.prepBonus = 0;

  const prize = prizeForStage(fixture.stage, userWon, true);
  if (prize > 0) addLedger(state, `${fixture.label} ödülü`, prize, 'prize');

  const home = getTeam(state, fixture.homeId);
  const away = getTeam(state, fixture.awayId);
  const opponent = fixture.homeId === user.id ? away : home;

  // MVP: seri boyunca en çok harita MVP'si olan, eşitlikte en yüksek ortalama
  let mvpId = '';
  const mvpCount: Record<string, number> = {};
  const ratingSum: Record<string, number> = {};
  const gameCount: Record<string, number> = {};
  for (const g of session.games) {
    for (const [pid, st] of Object.entries(g.playerStats)) {
      ratingSum[pid] = (ratingSum[pid] ?? 0) + st.rating;
      gameCount[pid] = (gameCount[pid] ?? 0) + 1;
      if (st.mvp) mvpCount[pid] = (mvpCount[pid] ?? 0) + 1;
    }
  }
  const mvpCandidates = Object.keys(gameCount).filter((id) => state.players[id]);
  mvpCandidates.sort((a, b) => (mvpCount[b] ?? 0) - (mvpCount[a] ?? 0) || (ratingSum[b] / gameCount[b]) - (ratingSum[a] / gameCount[a]));
  mvpId = mvpCandidates[0] ?? '';
  const mvpName = mvpId ? `${state.players[mvpId].nickname} (${state.players[mvpId].name})` : '—';

  const userStyle = styleFor(state, user.id, session.tacticOverride);
  const oppStyle = opponent.style;
  const tacticDiff = tacticAdvantage(userStyle, oppStyle) * 100;
  const starters = getStarters(state, user.id);
  const avgFatigue = starters.length ? starters.reduce((s, x) => s + x.player.fatigue, 0) / starters.length : 0;
  const synergy = startingSynergy(state, user.id);
  const modForUser = state.userTeamId === session.draft?.homeId ? session.draftModifier.home : session.draftModifier.away;
  const analysis: string[] = [];
  analysis.push(`Draft: ${modForUser >= 0 ? '+' : ''}${(modForUser * 100).toFixed(1)}% güç etkisi. ${session.draftModifier.notes.join(' ')}`);
  analysis.push(`Taktik: ${tacticTr(userStyle)} (${tacticName(userStyle)}) vs ${tacticTr(oppStyle)} → ${tacticDiff >= 0 ? '+' : ''}${tacticDiff.toFixed(1)}% eşleşme avantajı.`);
  analysis.push(`Hazırlık: Takım uyumu ${synergy.toFixed(0)}/100, ortalama yorgunluk ${avgFatigue.toFixed(0)}/100, koç kalitesi ${coachQualityFor(state, user).toFixed(0)}.`);
  analysis.push(`Seri MVP'si: ${mvpName}. ${userWon ? 'Kritik anlarda daha soğukkanlı olan taraf oldunuz.' : 'Rakip, hedef kontrolünde ve takım savaşlarında üstünlük kurdu.'}`);
  if (session.games.length > 1) {
    const gameScores = session.games.map((g) => {
      const winner = getTeam(state, g.winnerId);
      return `${winner.short} ${Math.round(g.duration)}dk`;
    });
    analysis.push(`Haritalar: ${gameScores.join(' · ')}`);
  }

  const summary: MatchSummary = {
    winnerId: userWon ? user.id : opponent.id, loserId: userWon ? opponent.id : user.id,
    score: session.wins, mvpPlayerId: mvpId, mvpName, userWon, analysis, prize,
  };
  session.summary = summary;

  addNews(state, 'Maç', `${home.short} ${session.wins[0]}-${session.wins[1]} ${away.short}`, `${fixture.label}: ${getTeam(state, fixtureWinnerId(fixture) as string).name} seriyi kazandı. MVP: ${mvpName}.${prize ? ` Ödül geliri: ${money(prize)}.` : ''}`, userWon ? 'good' : 'bad');
  if (fixture.stage === 'final' || fixture.stage === 'worlds-final') {
    addHistory(state, 'trophy', `${fixture.label}: ${getTeam(state, fixtureWinnerId(fixture) as string).name}`, `${home.name} ${session.wins[0]}-${session.wins[1]} ${away.name}. ${userWon ? 'Kupa kulübümüzün müzesine girdi!' : 'Finalde mutlu son rakibin oldu.'}`, userWon ? 'epic' : 'neutral');
  }
  ensureBrackets(state);
}

/* ------------------------------------------------------------------ */
/* Gün ilerletme                                                       */
/* ------------------------------------------------------------------ */

export function fixturesOnDay(state: GameState, day: number, season = state.season): Fixture[] {
  return state.fixtures.filter((f) => f.season === season && f.day === day && !f.played)
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function advanceDay(state: GameState): void {
  state.day += 1;
  state.pendingMatchId = null;
  if (state.flags.bootcampDays > 0) state.flags.bootcampDays -= 1;
  ensureBrackets(state);
  const todays = fixturesOnDay(state, state.day);
  const userFixtureToday = todays.some((f) => f.homeId === state.userTeamId || f.awayId === state.userTeamId);
  runDailyTraining(state, userFixtureToday);
  advanceKnowledge(state);
  if (state.day % 7 === 0) {
    applyWeeklyFinances(state);
    weeklySquadMood(state);
    weeklyPlayerDevelopment(state);
    weeklyAIBusiness(state);
    refreshStaffMarket(state);
    ensureRelations(state);
  }
  for (const f of todays) {
    if (f.homeId === state.userTeamId || f.awayId === state.userTeamId) {
      if (!state.pendingMatchId) state.pendingMatchId = f.id;
    } else {
      simulateSeriesAuto(state, f);
    }
  }
  ensureBrackets(state);
  state.phase = phaseForDay(state.day);
}

export function seasonProgressLabel(state: GameState): string {
  if (state.phase === 'regular') return `Normal Sezon · Hafta ${Math.min(18, Math.max(1, Math.floor((state.day - 1) / 7) + 1))}`;
  if (state.phase === 'playoffs') return 'Playofflar';
  return 'Dünya Şampiyonası';
}

export function describeFixture(f: Fixture, state: GameState): string {
  return `${getTeam(state, f.homeId).short} vs ${getTeam(state, f.awayId).short} · ${f.label} · ${formatDate(f.day)}`;
}
