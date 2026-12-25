import type {
  Attributes, AttrKey, Attributes as Attrs, CAREER_GOAL, DIFFICULTY, EquipmentKey, FacilityKey,
  GameState, HistoryEvent, Intensity, Memory, NewsItem, Personality, PersonalityKey, Player, Role, Staff,
  StaffRole, Team, Tone, TacticStyle, TrainingPlan, DraftState, DraftAction, DraftPick, DraftBan,
} from '../types';
import {
  ATTR_KEYS, CAREER_GOALS, CHAMPIONS, COLOR_PRESETS, COACH_FIRST, COACH_LAST, DIFFICULTY_SETTINGS,
  DOMESTIC_TEAM_IDS, EQUIPMENT_KEYS, FACILITY_META, FIRST_NAMES, LAST_NAMES,
  NATIONALITIES, NICK_PREFIX, NICK_SUFFIX, REGULAR_START_DAY, ROLE_LABEL, ROLE_WEIGHTS,
  ROLES, ROUNDS, SEASON_ROLLOVER_DAY, SPONSOR_POOL, STAFF_ROLES, STAFF_ROLE_META,
  STYLE_MATRIX, TACTIC_STYLES, TEAM_SEEDS, TRAINING_PROGRAMS,
} from './data';
import { INTENSITY_META } from './data';

export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export const rint = (a: number, b: number) => Math.floor(rnd(a, b + 1));
export const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
export const chance = (p: number) => Math.random() < p;
export const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
export const round50 = (n: number) => Math.max(0, Math.round(n / 50) * 50);
export const round500 = (n: number) => Math.round(n / 500) * 500;
export const round1000 = (n: number) => Math.round(n / 1000) * 1000;
export const uid = (state: GameState, prefix: string) => `${prefix}${state.nextId++}`;
export const absDay = (state: { season: number; day: number }) => (state.season - 1) * SEASON_ROLLOVER_DAY + state.day;
export const SEASON_LENGTH = SEASON_ROLLOVER_DAY;
export const phaseForDay = (day: number): GameState['phase'] => (day >= 145 ? 'worlds' : day >= 133 ? 'playoffs' : 'regular');
export const STAFF_SLOT_LABEL: Record<StaffRole, string> = Object.fromEntries(STAFF_ROLES.map((r) => [r, STAFF_ROLE_META[r].name])) as Record<StaffRole, string>;
export const FACILITY_MAX_LEVEL = 3;

export function getTeam(state: GameState, id: string): Team {
  return state.teams.find((t) => t.id === id) as Team;
}
export function getUserTeam(state: GameState): Team {
  return getTeam(state, state.userTeamId);
}

/* ------------------------------------------------------------------ */
/* Oyuncu derecelendirme yardımcıları                                  */
/* ------------------------------------------------------------------ */

export function roleRating(attrs: Attributes, role: Role): number {
  const w = ROLE_WEIGHTS[role];
  let sum = 0;
  let total = 0;
  for (const key of ATTR_KEYS) {
    const weight = w[key] ?? 0;
    sum += attrs[key] * weight;
    total += weight;
  }
  return total ? sum / total : 0;
}
export function overall(p: Player): number {
  return roleRating(p.attrs, p.role);
}
export function attrValueByRole(attrs: Attrs, role: Role, key: AttrKey): number {
  return attrs[key];
}
export function blankAttrs(v = 50): Attributes {
  return Object.fromEntries(ATTR_KEYS.map((k) => [k, v])) as Attributes;
}
export function ratingTone(v: number): 'elite' | 'good' | 'mid' | 'low' {
  if (v >= 80) return 'elite';
  if (v >= 68) return 'good';
  if (v >= 56) return 'mid';
  return 'low';
}
export function formLabel(v: number): string {
  if (v >= 82) return 'Muhteşem';
  if (v >= 68) return 'İyi';
  if (v >= 50) return 'Normal';
  if (v >= 35) return 'Düşük';
  return 'Kötü';
}
export function moraleLabel(v: number): string {
  if (v >= 80) return 'Çok Mutlu';
  if (v >= 62) return 'Mutlu';
  if (v >= 45) return 'Kararsız';
  if (v >= 30) return 'Mutsuz';
  return 'Çok Mutsuz';
}

/* ------------------------------------------------------------------ */
/* Oyuncu üretimi                                                      */
/* ------------------------------------------------------------------ */

export interface PlayerGenOptions {
  id?: string;
  name?: string;
  nickname?: string;
  role: Role;
  age?: number;
  quality: number;
  potential?: number;
  teamId?: string | null;
  isAcademy?: boolean;
  academyOf?: string | null;
  knowledge?: number;
  salary?: number;
  contractUntil?: number;
  nationality?: string;
  previousTeams?: string[];
  trophies?: string[];
  freeAgent?: boolean;
}

export function overallFromAttrs(attrs: Attributes, role: Role): number {
  return roleRating(attrs, role);
}

export function potentialOf(quality: number, age: number): number {
  if (age <= 18) return clamp(Math.round(quality + rnd(12, 28)), quality + 4, 97);
  if (age <= 21) return clamp(Math.round(quality + rnd(7, 22)), quality + 3, 96);
  if (age <= 24) return clamp(Math.round(quality + rnd(3, 13)), quality + 1, 94);
  if (age <= 27) return clamp(Math.round(quality + rnd(0, 6)), quality, 90);
  return clamp(Math.round(quality + rnd(-3, 1)), Math.max(40, quality - 3), quality);
}

export function calcValueFrom(p: Pick<Player, 'attrs' | 'role' | 'age' | 'potential' | 'form' | 'popularity'>): number {
  const ovr = roleRating(p.attrs, p.role);
  const base = Math.pow(Math.max(1, ovr - 40), 2.15) * 105 + Math.max(0, p.potential - ovr) * 2100;
  const ageMult = p.age <= 21 ? 1.25 : p.age <= 24 ? 1.12 : p.age <= 28 ? 1.0 : p.age <= 31 ? 0.72 : 0.45;
  const formFactor = 1 + (p.form - 65) / 600 + p.popularity / 1200;
  return Math.max(10000, round1000(base * ageMult * formFactor));
}
export function calcValue(p: Player): number {
  return calcValueFrom(p);
}
export function calcSalary(p: Pick<Player, 'attrs' | 'role' | 'age' | 'potential' | 'form' | 'popularity' | 'salary'>): number {
  const value = calcValueFrom(p);
  return Math.max(350, round50((value / 108) * (p.age <= 19 ? 0.78 : p.age <= 21 ? 0.9 : 1)));
}

function chooseCareerGoal(role: Role, age: number, potential: number, quality: number, pers: Personality): CAREER_GOAL {
  const weights: Record<CAREER_GOAL, number> = {
    worlds: 18 + pers.ambition * 0.45,
    starter: 20 + pers.ego * 0.2 + pers.teamwork * 0.1,
    money: 10 + (100 - pers.loyalty) * 0.35,
    loyal: pers.loyalty * 0.55 + (age >= 25 ? 10 : 0),
    growth: (age <= 22 ? 34 : 8) + Math.max(0, potential - quality) * 1.2,
    legend: 8 + pers.ego * 0.32 + pers.ambition * 0.2,
  };
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  let roll = Math.random() * total;
  for (const key of Object.keys(weights) as CAREER_GOAL[]) {
    roll -= weights[key];
    if (roll <= 0) return key;
  }
  return 'starter';
}

export function createPlayer(state: GameState, opts: PlayerGenOptions): Player {
  const role = opts.role;
  const age = opts.age ?? rint(18, 28);
  const quality = clamp(opts.quality, 38, 96);
  const id = opts.id ?? uid(state, 'p');
  const attrs = blankAttrs();
  const roleBias: Record<AttrKey, Partial<Record<Role, number>>> = {
    mechanics: { ADC: 3, MID: 2, SUP: -5 }, macro: { JGL: 3, SUP: 3, ADC: -4 }, micro: { ADC: 3, TOP: 1, SUP: -4 },
    mapControl: { SUP: 5, JGL: 4, ADC: -4, MID: -2 }, teamfight: { TOP: 2, SUP: 2, ADC: 1, JGL: -1 },
    laning: { TOP: 3, MID: 2, JGL: -4, SUP: -2 }, decision: { SUP: 3, JGL: 3, ADC: -2 },
    championPool: { MID: 3, TOP: 1, SUP: 1 }, communication: { SUP: 6, JGL: 1, TOP: -4, ADC: -3 },
    clutch: { ADC: 3, MID: 2, TOP: 1, SUP: -1 },
  };
  for (const key of ATTR_KEYS) attrs[key] = clamp(quality + (roleBias[key][role] ?? 0) + rnd(-8.5, 8.5), 28, 96);
  const current = roleRating(attrs, role);
  const delta = quality - current;
  for (const key of ATTR_KEYS) attrs[key] = clamp(attrs[key] + delta, 25, 97);
  const actual = roleRating(attrs, role);
  const potential = opts.potential ?? potentialOf(actual, age);
  const pers = {} as Personality;
  pers.discipline = clamp(Math.round(rnd(35, 88) + (age >= 25 ? 4 : 0)), 15, 98);
  pers.motivation = Math.round(rnd(42, 90));
  pers.ambition = Math.round(rnd(35, 92));
  pers.ego = Math.round(rnd(22, 88));
  pers.loyalty = Math.round(rnd(28, 90));
  pers.professionalism = clamp(Math.round(rnd(35, 90) + (age >= 26 ? 6 : 0)), 15, 98);
  pers.leadership = Math.round(rnd(18, 82) + (age >= 25 ? 6 : 0));
  pers.teamwork = Math.round(rnd(30, 90));
  pers.stressTolerance = Math.round(rnd(30, 88));
  pers.adaptability = Math.round(rnd(30, 88));
  const nationality = opts.nationality ?? pick(NATIONALITIES);
  const name = opts.name ?? `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
  const nickname = opts.nickname ?? `${pick(NICK_PREFIX)}${pick(NICK_SUFFIX)}`;
  const form = Math.round(rnd(62, 80));
  const popularity = clamp(Math.round(actual - 38 + (opts.teamId ? 6 : 0) + rnd(-5, 8)), 3, 96);
  const previousTeams = opts.previousTeams ?? (age >= 21 && !opts.isAcademy
    ? Array.from({ length: age >= 25 ? 2 : 1 }, () => pick(TEAM_SEEDS).name).filter((v, i, a) => a.indexOf(v) === i)
    : []);
  const goal = chooseCareerGoal(role, age, potential, actual, pers);
  const p: Player = {
    id, name, nickname: nickname.slice(0, 14), role, age, nationality,
    teamId: opts.teamId ?? null, isAcademy: opts.isAcademy ?? false, academyOf: opts.academyOf ?? null,
    attrs, personality: pers, potential: clamp(Math.round(potential), Math.round(actual), 97),
    knowledge: clamp(opts.knowledge ?? rint(18, 42), 0, 100),
    form, morale: Math.round(rnd(64, 82)), fatigue: Math.round(rnd(8, 24)), trust: Math.round(rnd(52, 70)),
    salary: opts.salary ?? 0, contractUntil: opts.contractUntil ?? state.season + rint(1, 3),
    value: 0, popularity, experience: clamp(Math.round((age - 17) * 7 + rnd(-8, 12)), 0, 98),
    careerGoal: goal, previousTeams, trophies: opts.trophies ?? [], memories: [], injuryWeeks: 0,
    loanOwnerId: null, loanEndSeason: null, retired: false, seasonStats: { games: 0, kills: 0, deaths: 0, assists: 0, ratingSum: 0, mvps: 0 },
    careerGames: Math.max(0, Math.round((age - 18) * rnd(8, 26))), careerMVPs: age > 21 ? rint(0, 4) : 0,
  };
  p.value = calcValue(p);
  if (opts.salary === undefined) p.salary = p.isAcademy ? Math.max(250, round50(rnd(250, 480))) : calcSalary(p);
  if (opts.isAcademy && !p.previousTeams.includes('Akademi')) p.previousTeams.unshift('Akademi');
  return p;
}

export function addPlayerToState(state: GameState, p: Player) {
  state.players[p.id] = p;
}

export function addFreeAgentToState(state: GameState, p: Player) {
  p.teamId = null;
  p.isAcademy = false;
  p.academyOf = null;
  p.loanOwnerId = null;
  p.loanEndSeason = null;
  state.players[p.id] = p;
}

/* ------------------------------------------------------------------ */
/* Kayıt / haber / ilişki / hafıza yardımcıları                        */
/* ------------------------------------------------------------------ */

export function addNews(state: GameState, category: string, title: string, body: string, tone: Tone = 'neutral'): NewsItem {
  const item: NewsItem = { id: uid(state, 'n'), day: state.day, season: state.season, category, title, body, tone };
  state.news.unshift(item);
  if (state.news.length > 120) state.news.length = 120;
  return item;
}
export function addHistory(state: GameState, type: string, title: string, body: string, tone: Tone = 'neutral'): HistoryEvent {
  const item: HistoryEvent = { id: uid(state, 'h'), season: state.season, day: state.day, type, title, body, tone };
  state.history.unshift(item);
  return item;
}
export function addLedger(state: GameState, label: string, amount: number, category: string): void {
  state.budget += amount;
  state.ledger.unshift({ id: uid(state, 'l'), day: state.day, label, amount, category });
  if (state.ledger.length > 600) state.ledger.length = 600;
}
export function addMemory(state: GameState, p: Player, text: string, trustDelta: number, kind: string): Memory {
  const mem: Memory = { id: uid(state, 'm'), day: state.day, season: state.season, text, trustDelta, kind };
  p.memories.unshift(mem);
  if (p.memories.length > 20) p.memories.length = 20;
  p.trust = clamp(p.trust + trustDelta, 0, 100);
  return mem;
}
export const relKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
export function getRelation(state: GameState, a: string, b: string): number {
  return state.relations[relKey(a, b)] ?? 50;
}
export function changeRelation(state: GameState, a: string, b: string, delta: number): number {
  const key = relKey(a, b);
  const next = clamp((state.relations[key] ?? 50) + delta, 0, 100);
  state.relations[key] = next;
  return next;
}
export function relationLabel(v: number): string {
  if (v >= 80) return 'Çok İyi';
  if (v >= 62) return 'İyi';
  if (v >= 40) return 'Nötr';
  if (v >= 25) return 'Kötü';
  return 'Çok Kötü';
}
export function ensureRelations(state: GameState, playerId?: string): void {
  const team = getUserTeam(state);
  const ids = team.playerIds.filter((id) => state.players[id]);
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const key = relKey(ids[i], ids[j]);
      if (state.relations[key] === undefined) {
        if (playerId && (ids[i] === playerId || ids[j] === playerId)) {
          state.relations[key] = Math.round(rnd(42, 68));
        } else {
          state.relations[key] = Math.round(rnd(40, 74));
        }
      }
    }
  }
}
export function removeRelationsFor(state: GameState, playerId: string): void {
  for (const key of Object.keys(state.relations)) {
    if (key.split('|').includes(playerId)) delete state.relations[key];
  }
}
export function setForm(p: Player, delta: number) { p.form = clamp(p.form + delta, 0, 100); }
export function setMorale(p: Player, delta: number) { p.morale = clamp(p.morale + delta, 0, 100); }
export function setFatigue(p: Player, delta: number) { p.fatigue = clamp(p.fatigue + delta, 0, 100); }

export function worstMemory(p: Player, withinSeasons = 2): Memory | null {
  const mems = p.memories.filter((m) => m.trustDelta < 0 && m.season > p.memories[0]?.season - withinSeasons - 1);
  return mems.length ? mems[0] : null;
}

/* ------------------------------------------------------------------ */
/* Personel / tesis / ekipman güçleri                                  */
/* ------------------------------------------------------------------ */

export function getStaff(state: GameState, role: StaffRole): Staff | undefined {
  return state.staff.find((s) => s.role === role);
}
export function getStaffQuality(state: GameState, role: StaffRole): number {
  return getStaff(state, role)?.quality ?? 0;
}
export function scoutPower(state: GameState): number {
  return getStaffQuality(state, 'SCOUT') + getStaffQuality(state, 'ANALYST') * 0.5 + state.equipment.software * 5 + state.facilities.academy * 3;
}
export function analystDraftBonus(state: GameState): number {
  return 0.004 + getStaffQuality(state, 'ANALYST') * 0.00055 + state.facilities.coachRoom * 0.006 + state.equipment.software * 0.002;
}
export function equipmentAverage(state: GameState): number {
  return EQUIPMENT_KEYS.reduce((s, k) => s + state.equipment[k], 0) / EQUIPMENT_KEYS.length;
}
export function trainingEfficiency(state: GameState): number {
  const coach = coachQualityFor(state, getUserTeam(state));
  const room = 1 + state.facilities.trainingArea * 0.1 + state.facilities.gym * 0.03;
  const equip = 1 + equipmentAverage(state) * 0.055 + state.equipment.software * 0.02;
  const coachMult = 0.66 + coach / 210 + (getStaffQuality(state, 'ASSISTANT') / 900);
  return room * equip * coachMult;
}
export function coachQualityFor(state: GameState, team: Team): number {
  if (!team.isUser) return clamp(team.coachQuality + team.facilityLevel * 1.1, 30, 99);
  const hc = getStaff(state, 'HEAD_COACH');
  const asst = getStaff(state, 'ASSISTANT');
  if (!hc) return 38 + state.facilities.coachRoom * 2;
  const specialty = hc.specialty === 'Draft' || hc.specialty === 'Makro' || hc.specialty === 'Takım Savaşı' ? 2 : 0;
  return clamp(hc.quality + specialty + (asst?.quality ?? 0) * 0.22 + state.facilities.coachRoom * 2.2 + state.equipment.software * 1.2, 30, 99);
}
export function facilityUpgradeCost(key: FacilityKey, currentLevel: number): number {
  const mult = [1, 2.05, 3.4, 0];
  return Math.round((FACILITY_META[key].baseCost * mult[Math.min(3, currentLevel)]) / 1000) * 1000;
}
export function recruitmentQuality(state: GameState, base: number): number {
  return clamp(Math.round(base + getUserTeam(state).reputation * 0.18 + state.facilities.academy * 3 + state.facilities.office * 2), 35, 92);
}

/* ------------------------------------------------------------------ */
/* Kadro, ilk beş ve sıralama                                          */
/* ------------------------------------------------------------------ */

export function getMainPlayers(state: GameState, teamId: string): Player[] {
  const team = getTeam(state, teamId);
  return team.playerIds.map((id) => state.players[id]).filter(Boolean);
}
export function getAcademyPlayers(state: GameState): Player[] {
  const team = getUserTeam(state);
  return team.academyIds.map((id) => state.players[id]).filter(Boolean);
}
export function isInjured(p: Player): boolean { return p.injuryWeeks > 0; }

export function fillLineup(state: GameState): void {
  const team = getUserTeam(state);
  const roster = getMainPlayers(state, team.id);
  const ids = new Set(roster.map((p) => p.id));
  const used = new Set<string>();
  const next: Record<Role, string | null> = { TOP: null, JGL: null, MID: null, ADC: null, SUP: null };
  for (const role of ROLES) {
    const current = state.lineup[role];
    if (current && ids.has(current)) {
      const p = state.players[current];
      if (!isInjured(p) && !used.has(current)) { next[role] = current; used.add(current); }
    }
  }
  for (const role of ROLES) {
    if (next[role]) continue;
    const candidates = roster
      .filter((p) => p.role === role && !used.has(p.id) && !isInjured(p))
      .sort((a, b) => overall(b) - overall(a));
    const pickP = candidates[0] ?? roster.filter((p) => !used.has(p.id) && !isInjured(p)).sort((a, b) => overall(b) - overall(a))[0];
    if (pickP) { next[role] = pickP.id; used.add(pickP.id); }
  }
  state.lineup = next;
  if (team.playerIds.length && !team.academyIds) team.academyIds = [];
}
export function getStarters(state: GameState, teamId: string): { role: Role; player: Player; outOfRole: boolean }[] {
  if (teamId === state.userTeamId) {
    fillLineup(state);
    const team = getUserTeam(state);
    return ROLES.flatMap((role) => {
      const id = state.lineup[role];
      const p = id ? state.players[id] : undefined;
      return p ? [{ role, player: p, outOfRole: p.role !== role }] : [];
    });
  }
  const team = getTeam(state, teamId);
  const roster = getMainPlayers(state, teamId).filter((p) => !isInjured(p)).sort((a, b) => overall(b) - overall(a));
  const used = new Set<string>();
  const result: { role: Role; player: Player; outOfRole: boolean }[] = [];
  for (const role of ROLES) {
    const p = roster.find((x) => x.role === role && !used.has(x.id));
    if (p) { used.add(p.id); result.push({ role, player: p, outOfRole: false }); continue; }
    const any = roster.find((x) => !used.has(x.id));
    if (any) { used.add(any.id); result.push({ role, player: any, outOfRole: true }); }
  }
  return result;
}
export function isStarter(state: GameState, playerId: string): boolean {
  return Object.values(state.lineup).includes(playerId);
}
export function rosterRating(state: GameState, teamId: string, useTopFive = false): number {
  if (useTopFive) {
    const ps = getMainPlayers(state, teamId).sort((a, b) => overall(b) - overall(a)).slice(0, 5);
    if (!ps.length) return 40;
    return ps.reduce((s, p) => s + overall(p), 0) / ps.length;
  }
  const starters = getStarters(state, teamId);
  if (!starters.length) return 40;
  return starters.reduce((s, x) => s + roleRating(x.player.attrs, x.role) * (x.outOfRole ? 0.86 : 1), 0) / 5;
}

export interface StandingRow {
  teamId: string; wins: number; losses: number; gameWins: number; gameLosses: number; diff: number; played: number;
}
export function getStandings(state: GameState, teamIds: string[] = DOMESTIC_TEAM_IDS, season = state.season): StandingRow[] {
  const rows: Record<string, StandingRow> = {};
  for (const id of teamIds) rows[id] = { teamId: id, wins: 0, losses: 0, gameWins: 0, gameLosses: 0, diff: 0, played: 0 };
  for (const f of state.fixtures) {
    if (f.season !== season || f.stage !== 'regular' || !f.played) continue;
    if (!rows[f.homeId] || !rows[f.awayId]) continue;
    const games = f.games;
    const hw = games.filter((g) => g.winnerId === f.homeId).length;
    const aw = games.filter((g) => g.winnerId === f.awayId).length;
    rows[f.homeId].gameWins += hw; rows[f.homeId].gameLosses += aw;
    rows[f.awayId].gameWins += aw; rows[f.awayId].gameLosses += hw;
    if (hw > aw) { rows[f.homeId].wins++; rows[f.awayId].losses++; } else { rows[f.awayId].wins++; rows[f.homeId].losses++; }
    rows[f.homeId].played++; rows[f.awayId].played++;
  }
  return Object.values(rows).map((r) => ({ ...r, diff: r.gameWins - r.gameLosses })).sort((a, b) =>
    b.wins - a.wins || b.diff - a.diff || overall(getTopPlayer(state, a.teamId)) - overall(getTopPlayer(state, b.teamId)) || a.teamId.localeCompare(b.teamId));
}
function getTopPlayer(state: GameState, teamId: string): Player {
  const team = state.teams.find((t) => t.id === teamId);
  const ps = team ? getMainPlayers(state, teamId) : [];
  return ps.sort((a, b) => overall(b) - overall(a))[0] ?? ({ attrs: blankAttrs(50), role: 'MID' } as Player);
}
export function regularSeasonComplete(state: GameState, season = state.season): boolean {
  const fixtures = state.fixtures.filter((f) => f.season === season && f.stage === 'regular');
  return fixtures.length >= 90 && fixtures.every((f) => f.played);
}
export function getUserFixtures(state: GameState, season = state.season): import('../types').Fixture[] {
  return state.fixtures.filter((f) => f.season === season && (f.homeId === state.userTeamId || f.awayId === state.userTeamId))
    .sort((a, b) => a.day - b.day || a.id.localeCompare(b.id));
}
export function getNextUserFixture(state: GameState): import('../types').Fixture | null {
  const pending = state.pendingMatchId ? state.fixtures.find((f) => f.id === state.pendingMatchId) : null;
  if (pending && !pending.played) return pending;
  const list = getUserFixtures(state).filter((f) => !f.played && f.day >= state.day);
  return list[0] ?? null;
}
export function getLastUserFixtures(state: GameState, limit = 5): import('../types').Fixture[] {
  return getUserFixtures(state).filter((f) => f.played).sort((a, b) => b.day - a.day).slice(0, limit);
}
export function seriesScore(f: import('../types').Fixture): { home: number; away: number } {
  return { home: f.games.filter((g) => g.winnerId === f.homeId).length, away: f.games.filter((g) => g.winnerId === f.awayId).length };
}
export function fixtureWinnerId(f: import('../types').Fixture): string | null {
  if (!f.played) return null;
  const s = seriesScore(f);
  return s.home > s.away ? f.homeId : f.awayId;
}
export function getFinalFixture(state: GameState, season = state.season, stage: 'final' | 'worlds-final' = 'final') {
  return state.fixtures.find((f) => f.season === season && f.stage === stage);
}

/* ------------------------------------------------------------------ */
/* Sponsor, finans, bilgi ilerlemesi                                   */
/* ------------------------------------------------------------------ */

export function sponsorEffectiveWeekly(state: GameState, base: number): number {
  return Math.round(base * (1 + state.facilities.office * 0.04 + getStaffQuality(state, 'MANAGER') * 0.0018));
}
export function refreshSponsorOffers(state: GameState, force = false): void {
  const rep = getUserTeam(state).reputation;
  state.sponsorOffers = state.sponsorOffers.filter((o) => o.minReputation <= rep);
  const activeNames = new Set(state.sponsors.map((s) => s.name));
  const offeredNames = new Set(state.sponsorOffers.map((s) => s.name));
  const candidates = SPONSOR_POOL.filter((s) => s.minReputation <= rep && !activeNames.has(s.name) && !offeredNames.has(s.name));
  const target = 4;
  if (state.sponsorOffers.length < target || force) {
    while (state.sponsorOffers.length < target && candidates.length) {
      const raw = candidates.splice(Math.floor(Math.random() * candidates.length), 1)[0];
      const scale = DIFFICULTY_SETTINGS[state.difficulty].sponsorMult * (1 + (rep - raw.minReputation) / 260);
      state.sponsorOffers.push({
        ...raw, id: uid(state, 'so'), weekly: Math.round((raw.weekly * scale) / 50) * 50,
        signingBonus: Math.round((raw.signingBonus * DIFFICULTY_SETTINGS[state.difficulty].sponsorMult) / 500) * 500,
      });
    }
  }
}
export interface FinanceProjection {
  income: { label: string; amount: number }[];
  expense: { label: string; amount: number }[];
  totalIncome: number; totalExpense: number; net: number;
}
export function projectWeekly(state: GameState): FinanceProjection {
  const user = getUserTeam(state);
  const main = getMainPlayers(state, user.id);
  const academy = getAcademyPlayers(state);
  const sponsorIncome = state.sponsors.reduce((s, x) => s + x.weekly, 0);
  const merch = Math.round(state.fans * 0.055 + user.reputation * 6);
  const media = Math.round(state.facilities.mediaRoom * 220 + getStaffQuality(state, 'MEDIA') * 6);
  const league = Math.round(900 + user.reputation * 22);
  const income = [
    { label: 'Sponsor anlaşmaları', amount: sponsorIncome },
    { label: 'Lig yayın ve gelir payı', amount: league },
    { label: 'Taraftar ürünleri', amount: merch },
    { label: 'Medya ve içerik geliri', amount: media },
  ].filter((x) => x.amount > 0);
  const totalIncome = income.reduce((s, x) => s + x.amount, 0);
  const playerWages = main.reduce((s, p) => s + p.salary, 0);
  const academyWages = academy.reduce((s, p) => s + p.salary, 0);
  const staffWages = state.staff.reduce((s, x) => s + x.salary, 0);
  const facilityUpkeep = Math.round(Object.values(state.facilities).reduce((s, l) => s + l, 0) * 280);
  const equipmentUpkeep = Math.round(150 + EQUIPMENT_KEYS.reduce((s, k) => s + state.equipment[k] * 70, 0));
  const academyOps = state.facilities.academy * 250;
  const financeBonus = getStaffQuality(state, 'FINANCE') * 4;
  const expense = [
    { label: 'Oyuncu maaşları', amount: playerWages },
    { label: 'Akademi maaşları', amount: academyWages },
    { label: 'Personel maaşları', amount: staffWages },
    { label: 'Tesis bakımı', amount: Math.max(0, facilityUpkeep - financeBonus) },
    { label: 'Ekipman bakımı', amount: equipmentUpkeep },
    { label: 'Akademi işletimi', amount: academyOps },
  ].filter((x) => x.amount > 0);
  const totalExpense = expense.reduce((s, x) => s + x.amount, 0);
  return { income, expense, totalIncome, totalExpense, net: totalIncome - totalExpense };
}
export function applyWeeklyFinances(state: GameState): FinanceProjection {
  const proj = projectWeekly(state);
  const user = getUserTeam(state);
  for (const item of proj.income) {
    let amount = item.amount;
    if (item.label === 'Sponsor anlaşmaları' && getStaffQuality(state, 'MANAGER') > 0) amount = Math.round(amount * (1 + getStaffQuality(state, 'MANAGER') * 0.0012));
    addLedger(state, item.label, amount, 'income');
  }
  for (const item of proj.expense) addLedger(state, item.label, -item.amount, 'expense');
  // Taraftar kitlesi haftalık büyüme
  let fanGrowth = 0.002 + user.reputation * 0.00004;
  if (state.flags.winsStreak >= 2) fanGrowth += 0.012 + state.flags.winsStreak * 0.003;
  if (state.flags.lossesStreak >= 3) fanGrowth -= 0.006;
  fanGrowth += state.facilities.mediaRoom * 0.0015 + getStaffQuality(state, 'MEDIA') * 0.00004;
  state.fans = Math.max(1000, Math.round(state.fans * (1 + fanGrowth)));
  // Süresi dolan sponsorlar
  const before = state.sponsors.length;
  state.sponsors = state.sponsors.filter((s) => s.untilDay > absDay(state));
  if (state.sponsors.length < before) addNews(state, 'Finans', 'Sponsor sözleşmesi sona erdi', 'Süresi dolan sponsor anlaşması yenilenmedi. Yeni teklifleri inceleyin.', 'neutral');
  refreshSponsorOffers(state);
  if (state.budget < 0) {
    state.flags.boardWarnings++;
    if (state.flags.boardWarnings === 1 || state.flags.boardWarnings % 4 === 0) {
      addNews(state, 'Yönetim', 'Bütçe uyarısı', 'Kulüp bütçesi negatif. Yönetim harcamaları kısmayı ve gelir yaratmayı istiyor.', 'bad');
    }
  }
  return proj;
}

export function advanceKnowledge(state: GameState): void {
  const sp = scoutPower(state);
  for (const p of Object.values(state.players)) {
    if (p.teamId === state.userTeamId && !p.isAcademy) {
      if (p.knowledge < 100) p.knowledge = Math.min(100, p.knowledge + 1.3);
    } else if (p.isAcademy && p.academyOf === state.userTeamId) {
      if (p.knowledge < 100) p.knowledge = Math.min(100, p.knowledge + 1.0);
    } else if (p.teamId !== state.userTeamId && p.knowledge < 100) {
      p.knowledge = Math.min(100, p.knowledge + 0.22 + sp / 95);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Antrenman                                                           */
/* ------------------------------------------------------------------ */

function ageGrowthFactor(age: number): number {
  if (age <= 18) return 1.4;
  if (age <= 20) return 1.28;
  if (age <= 22) return 1.12;
  if (age <= 24) return 0.9;
  if (age <= 26) return 0.62;
  if (age <= 28) return 0.34;
  return 0.1;
}

export function recoveryBase(state: GameState): number {
  const f = state.facilities;
  const physio = getStaffQuality(state, 'PHYSIO');
  const val = 1.8 + f.playerRooms * 0.55 + f.lounge * 0.65 + f.kitchen * 0.45 + f.gym * 0.4 + physio * 0.007 + state.equipment.chair * 0.25;
  return val;
}

export function trainOnePlayer(state: GameState, p: Player, intensity: Intensity, programId: TrainingPlan['program'], extraMult = 1, isAcademy = false): { gainText: string | null; trained: boolean; note: string } {
  const program = TRAINING_PROGRAMS.find((x) => x.id === programId) ?? TRAINING_PROGRAMS[0];
  const inten = INTENSITY_META[intensity];
  const f = state.facilities;
  const recovery = recoveryBase(state) + f.gym * 0.2;
  if (p.injuryWeeks > 0) {
    p.fatigue = clamp(p.fatigue - 5, 0, 100);
    return { gainText: null, trained: false, note: 'Sakatlık nedeniyle dinleniyor' };
  }
  // Günlük tesis etkileri
  setMorale(p, (f.entertainment * 0.28 + f.dining * 0.2 + f.kitchen * 0.1 + f.psychology * 0.15) * (1 + getStaffQuality(state, 'PSYCHOLOGIST') * 0.004));
  if (intensity === 'rest') {
    p.fatigue = clamp(p.fatigue - 12 * (1 + recovery * 0.045) - f.playerRooms * 0.8, 0, 100);
    setMorale(p, 2 + f.lounge * 0.3);
    return { gainText: null, trained: false, note: 'Dinlenme günü' };
  }
  setFatigue(p, inten.fatigue * program.fatigue - recovery);
  if (p.fatigue > 82) {
    setMorale(p, -1.2);
    if (intensity === 'high' && chance(0.01 + (p.fatigue - 82) * 0.002 + (program.id === 'scrim' ? 0.008 : 0))) {
      p.injuryWeeks = rint(1, 2);
      p.fatigue = clamp(p.fatigue - 10, 0, 100);
      addNews(state, 'Sağlık', `${p.nickname} sakatlandı`, `Aşırı yüklenme sonucu ${p.nickname} ${p.injuryWeeks} hafta sahalardan uzak kalacak.`, 'bad');
      return { gainText: null, trained: false, note: 'Sakatlandı' };
    }
  }
  const ovr = overall(p);
  if (ovr >= p.potential - 0.05) {
    return { gainText: null, trained: true, note: 'Potansiyel sınırına yakın; sadece form korunuyor' };
  }
  const coach = coachQualityFor(state, getUserTeam(state));
  const eff = trainingEfficiency(state) * extraMult
    * (0.72 + p.personality.motivation / 320 + p.personality.discipline / 420)
    * ageGrowthFactor(p.age)
    * (isStarter(state, p.id) ? 1.13 : isAcademy ? 0.92 : 0.86)
    * (state.flags.bootcampDays > 0 ? 1.22 : 1)
    * (1 + (coach - 55) / 300)
    * (isAcademy ? 1 + f.academy * 0.12 : 1);
  const isScrim = program.id === 'scrim';
  const programFactor = (isScrim ? 0.9 : 1) * (isAcademy && program.id === 'scrim' ? 0.6 : 1);
  const total = 0.115 * inten.gain * programFactor * eff;
  const beforeOverall = overall(p);
  const gains: { key: AttrKey; from: number; to: number }[] = [];
  for (const key of program.attrs) {
    const before = p.attrs[key];
    p.attrs[key] = clamp(p.attrs[key] + (total / program.attrs.length), 20, 97);
    if (Math.floor(p.attrs[key]) > Math.floor(before)) gains.push({ key, from: Math.floor(before), to: Math.floor(p.attrs[key]) });
  }
  // Potansiyel tavanı: mevcut genel güç potansiyeli aşmasın
  if (beforeOverall < p.potential && overall(p) > p.potential) {
    const over = overall(p) - p.potential;
    for (const key of program.attrs) p.attrs[key] = clamp(p.attrs[key] - over, 20, 97);
  }
  let gainText: string | null = null;
  if (gains.length) gainText = gains.map((g) => `${labelForAttr(g.key)} ${g.from}→${g.to}`).join(', ');
  else if (total > 0.05 && chance(0.03)) gainText = `${program.name} çalışması tamamlandı`;
  return { gainText, trained: true, note: `+${(inten.gain * program.fatigue).toFixed(1)} yorgunluk` };
}
function labelForAttr(key: AttrKey): string {
  const map: Record<AttrKey, string> = { mechanics: 'Mekanik', macro: 'Makro', micro: 'Mikro', mapControl: 'Harita', teamfight: 'Takım Savaşı', laning: 'Koridor', decision: 'Karar', championPool: 'Şampiyon Havuzu', communication: 'İletişim', clutch: 'Baskı' };
  return map[key];
}

export function runDailyTraining(state: GameState, isMatchDay: boolean): void {
  const user = getUserTeam(state);
  const lines: string[] = [];
  const playerGains: { playerId: string; text: string }[] = [];
  const program = TRAINING_PROGRAMS.find((p) => p.id === state.training.program) ?? TRAINING_PROGRAMS[0];
  if (isMatchDay) {
    for (const id of user.playerIds) {
      const p = state.players[id];
      if (!p) continue;
      p.fatigue = clamp(p.fatigue - 4 - recoveryBase(state) * 0.3, 0, 100);
    }
    lines.push('Maç günü: taktik hazırlık yapıldı, ağır antrenman uygulanmadı.');
    state.lastTrainingReport = { day: state.day, lines, gains: [] };
    return;
  }
  lines.push(`${program.name} · Program yoğunluğu: ${INTENSITY_META[state.training.intensity].label}`);
  for (const id of [...user.playerIds, ...user.academyIds]) {
    const p = state.players[id];
    if (!p) continue;
    const isAcademy = p.isAcademy;
    const intensity = isAcademy ? state.training.intensity : (state.training.playerIntensity[p.id] ?? state.training.intensity);
    const academyProg = isAcademy && (program.id === 'draft' || program.id === 'scrim') ? 'macro' : program.id;
    const res = trainOnePlayer(state, p, intensity, academyProg, 1, isAcademy);
    if (res.gainText) playerGains.push({ playerId: p.id, text: res.gainText });
  }
  if (playerGains.length) lines.push(`${playerGains.length} oyuncuda gelişim kaydedildi.`);
  else lines.push('Bugün belirgin bir özellik artışı yok; gelişim birikmeye devam ediyor.');
  const avgFatigue = user.playerIds.length ? Math.round(user.playerIds.reduce((s, id) => s + (state.players[id]?.fatigue ?? 0), 0) / user.playerIds.length) : 0;
  lines.push(`Takım ortalama yorgunluğu: ${avgFatigue}/100`);
  state.lastTrainingReport = { day: state.day, lines, gains: playerGains };
}

/** Haftalık AI gelişimi, yaşlanma etkileri, sakatlık iyileşmesi, değer güncellemesi */
export function weeklyPlayerDevelopment(state: GameState): void {
  for (const p of Object.values(state.players)) {
    // sakatlık iyileşme
    if (p.injuryWeeks > 0) p.injuryWeeks = Math.max(0, p.injuryWeeks - 1);
    const ovr = overall(p);
    if (p.teamId && !p.isAcademy && p.teamId !== state.userTeamId) {
      // AI oyuncu gelişimi / gerilemesi
      if (p.age <= 23 && ovr < p.potential && chance(0.42)) {
        const keys = [...ATTR_KEYS].sort(() => Math.random() - 0.5).slice(0, 2);
        for (const k of keys) p.attrs[k] = clamp(p.attrs[k] + rnd(0.15, 0.4), 20, 97);
        if (overall(p) > p.potential) {
          const over = overall(p) - p.potential;
          for (const k of keys) p.attrs[k] = clamp(p.attrs[k] - over, 20, 97);
        }
      }
      p.fatigue = clamp(p.fatigue - 4, 0, 100);
      p.form = clamp(p.form + rnd(-2, 2.2) + (60 - p.form) * 0.05, 25, 98);
    }
    // Yaş gerilemesi (28+)
    if (p.age >= 28) {
      const declineChance = p.age <= 29 ? 0.12 : p.age <= 31 ? 0.22 : 0.4;
      if (chance(declineChance)) {
        const keys = [...ATTR_KEYS].sort((a, b) => p.attrs[b] - p.attrs[a]).slice(0, p.age >= 31 ? 3 : 1);
        for (const k of keys) p.attrs[k] = clamp(p.attrs[k] - rnd(0.08, p.age >= 31 ? 0.35 : 0.2), 20, 97);
      }
    }
    p.value = calcValue(p);
    p.popularity = clamp(p.popularity + (p.form - 58) / 180 + (overall(p) >= 76 ? 0.05 : 0), 3, 99);
  }
}

/* ------------------------------------------------------------------ */
/* Haftalık moral / yorgunluk dengesi                                  */
/* ------------------------------------------------------------------ */

export function weeklySquadMood(state: GameState): void {
  const user = getUserTeam(state);
  for (const p of getMainPlayers(state, user.id)) {
    const starter = isStarter(state, p.id);
    if (!starter) {
      let delta = 0;
      if (p.personality.ambition > 70) delta -= 1.6;
      if (p.personality.ego > 72) delta -= 1.3;
      if (p.careerGoal === 'starter') delta -= 1.5;
      if (p.personality.teamwork > 70) delta += 0.5;
      if (state.flags.winsStreak >= 2) delta += 0.8;
      setMorale(p, delta);
    }
    if (p.fatigue > 78) setMorale(p, -2);
    if (!starter && p.morale < 42 && (p.personality.ego > 65 || p.personality.ambition > 68) && chance(0.22)) {
      addMemory(state, p, 'Önemli bir dönemde yedek kaldı ve bu durum moralini bozdu.', -3, 'bench');
    }
    // güven hafifçe ortalamaya yaklaşır
    p.trust = clamp(p.trust + (50 - p.trust) * 0.015, 0, 100);
  }
  for (const p of getAcademyPlayers(state)) {
    p.fatigue = clamp(p.fatigue - 5, 0, 100);
  }
}

export function trainingProgram(id: TrainingPlan['program']) {
  return TRAINING_PROGRAMS.find((p) => p.id === id) ?? TRAINING_PROGRAMS[0];
}

export function tacticName(id: TacticStyle): string {
  return TACTIC_STYLES.find((s) => s.id === id)?.name ?? id;
}
export function tacticTr(id: TacticStyle): string {
  return TACTIC_STYLES.find((s) => s.id === id)?.tr ?? id;
}
export function tacticAdvantage(a: TacticStyle, b: TacticStyle): number {
  return STYLE_MATRIX[a]?.[b] ?? 0;
}

/* Draft sırası */
export function draftOrder(): DraftAction[] {
  const order: DraftAction[] = [];
  const banSides: ('user' | 'ai')[] = ['user', 'ai', 'user', 'ai', 'user', 'ai', 'user', 'ai', 'user', 'ai'];
  banSides.forEach((side) => order.push({ side, type: 'ban' }));
  const pickSides: ('user' | 'ai')[] = ['user', 'ai', 'ai', 'user', 'user', 'ai', 'ai', 'user', 'user', 'ai'];
  pickSides.forEach((side) => order.push({ side, type: 'pick' }));
  return order;
}
export function newDraftState(homeId: string, awayId: string, userSide: 'home' | 'away'): DraftState {
  return { order: draftOrder(), step: 0, bans: [], picks: [], userSide, homeId, awayId, complete: false };
}

export const CAREER_GOAL_LABEL = CAREER_GOALS;
export { CAREER_GOALS, COLOR_PRESETS, DIFFICULTY_SETTINGS, REGULAR_START_DAY, ROUNDS, ROLES, ROLE_LABEL };
