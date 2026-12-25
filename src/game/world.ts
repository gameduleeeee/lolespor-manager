import type {
  Award, EquipmentKey, FacilityKey, Fixture, GameState, IncomingOffer, Player, Role, SeasonSummary,
  Staff, StaffRole, Team, TacticStyle,
} from '../types';
import {
  CHAMPIONS, DIFFICULTY_SETTINGS, DOMESTIC_TEAM_IDS, EQUIPMENT_KEYS, EQUIPMENT_META, FACILITY_META, FINAL_DAY,
  FIRST_NAMES, LAST_NAMES, COACH_FIRST, COACH_LAST, REGULAR_START_DAY, ROLES, ROLE_LABEL, ROUNDS,
  SEMI_DAY, SEASON_ROLLOVER_DAY, SPECIALTIES, SPONSOR_POOL, STAFF_ROLES, STAFF_ROLE_META, TEAM_SEEDS,
  WORLD_TEAM_IDS, WORLDS_FINAL_DAY, WORLDS_QF_DAY, WORLDS_SF_DAY, isTransferWindow, money,
} from './data';
import {
  absDay, addFreeAgentToState, addHistory, addLedger, addMemory, addNews, addPlayerToState, calcSalary, calcValue,
  chance, clamp, coachQualityFor, createPlayer, ensureRelations, facilityUpgradeCost, fillLineup, fixtureWinnerId,
  getAcademyPlayers, getMainPlayers, getRelation, getStaff, getStaffQuality, getStandings, getStarters, getTeam,
  getUserTeam, isInjured, isStarter, overall, pick, potentialOf, refreshSponsorOffers, regularSeasonComplete,
  relKey, removeRelationsFor, rint, roleRating, rosterRating, rnd, round1000, round50, round500, scoutPower,
  seriesScore, setFatigue, setMorale, uid, SEASON_LENGTH, getFinalFixture,
} from './core';

/* ------------------------------------------------------------------ */
/* Sezon takvimi ve bracket yapısı                                     */
/* ------------------------------------------------------------------ */

export function createSeasonSchedule(state: GameState): void {
  const season = state.season;
  if (state.fixtures.some((f) => f.season === season && f.stage === 'regular')) return;
  const ids = [...DOMESTIC_TEAM_IDS];
  const n = ids.length;
  const rotation = ids.slice(1);
  for (let r = 0; r < 9; r++) {
    const arr = [ids[0], ...rotation];
    for (let i = 0; i < n / 2; i++) {
      let home = arr[i];
      let away = arr[n - 1 - i];
      if (i % 2 === 1) [home, away] = [away, home];
      for (const half of [0, 1]) {
        const round = r + half * 9;
        const h = half === 0 ? home : away;
        const a = half === 0 ? away : home;
        state.fixtures.push({
          id: `s${season}-r${round}-${i}`, season, round, day: REGULAR_START_DAY + round * 7,
          homeId: h, awayId: a, format: 1, stage: 'regular', played: false, games: [], label: `Hafta ${round + 1}`,
        });
      }
    }
    rotation.unshift(rotation.pop() as string);
  }
}

export function worldRankingScore(state: GameState, team: Team): number {
  const roster = rosterRating(state, team.id, true);
  return team.reputation * 0.62 + roster * 0.3 + team.titles * 1.1 + team.worldTitles * 4.2 + (team.isUser ? getRelationFanBoost(state) : 0);
}
function getRelationFanBoost(state: GameState): number {
  return Math.min(4, Math.sqrt(state.fans / 12000));
}
export function getWorldRankings(state: GameState): { team: Team; score: number; rank: number }[] {
  return [...state.teams].map((team) => ({ team, score: worldRankingScore(state, team) }))
    .sort((a, b) => b.score - a.score).map((row, i) => ({ ...row, rank: i + 1 }));
}

export function ensureBrackets(state: GameState): void {
  const season = state.season;
  if (!regularSeasonComplete(state, season)) return;
  const seasonFixtures = () => state.fixtures.filter((f) => f.season === season);
  const semis = seasonFixtures().filter((f) => f.stage === 'semi');
  if (semis.length < 2) {
    const table = getStandings(state, DOMESTIC_TEAM_IDS, season);
    if (table.length < 4) return;
    const top = table.slice(0, 4).map((r) => r.teamId);
    const pairs: [string, string][] = [[top[0], top[3]], [top[1], top[2]]];
    pairs.forEach(([a, b], i) => {
      state.fixtures.push({
        id: `s${season}-semi-${i}`, season, round: 100 + i, day: SEMI_DAY, homeId: a, awayId: b,
        format: 3, stage: 'semi', played: false, games: [], label: 'Yarı Final',
      });
    });
    return;
  }
  if (!semis.every((f) => f.played)) return;
  let final = getFinalFixture(state, season, 'final');
  if (!final) {
    const w0 = fixtureWinnerId(semis[0]) as string;
    const w1 = fixtureWinnerId(semis[1]) as string;
    final = {
      id: `s${season}-final`, season, round: 110, day: FINAL_DAY, homeId: w0, awayId: w1, format: 5, stage: 'final',
      played: false, games: [], label: 'Lig Finali',
    };
    state.fixtures.push(final);
    return;
  }
  if (!final.played) return;
  const qfs = seasonFixtures().filter((f) => f.stage === 'worlds-qf');
  if (qfs.length < 4) {
    const finalists = [final.homeId, final.awayId];
    const worlds = [...state.teams].filter((t) => WORLD_TEAM_IDS.includes(t.id))
      .sort((a, b) => worldRankingScore(state, b) - worldRankingScore(state, a)).slice(0, 6).map((t) => t.id);
    const participants = [...new Set([...finalists, ...worlds])]
      .sort((a, b) => worldRankingScore(state, getTeam(state, b)) - worldRankingScore(state, getTeam(state, a)));
    const pairs: [string, string][] = [[participants[0], participants[7]], [participants[3], participants[4]], [participants[2], participants[5]], [participants[1], participants[6]]];
    pairs.forEach(([h, a], i) => {
      state.fixtures.push({
        id: `s${season}-wqf-${i}`, season, round: 120 + i, day: WORLDS_QF_DAY, homeId: h, awayId: a,
        format: 3, stage: 'worlds-qf', played: false, games: [], label: 'Dünya Şampiyonası — Çeyrek Final',
      });
    });
    return;
  }
  if (!qfs.every((f) => f.played)) return;
  const sfs = seasonFixtures().filter((f) => f.stage === 'worlds-sf');
  if (sfs.length < 2) {
    const winners = qfs.map((f) => fixtureWinnerId(f) as string);
    const pairs: [string, string][] = [[winners[0], winners[1]], [winners[2], winners[3]]];
    pairs.forEach(([h, a], i) => {
      state.fixtures.push({
        id: `s${season}-wsf-${i}`, season, round: 130 + i, day: WORLDS_SF_DAY, homeId: h, awayId: a,
        format: 3, stage: 'worlds-sf', played: false, games: [], label: 'Dünya Şampiyonası — Yarı Final',
      });
    });
    return;
  }
  if (!sfs.every((f) => f.played)) return;
  const wf = getFinalFixture(state, season, 'worlds-final');
  if (!wf) {
    const w0 = fixtureWinnerId(sfs[0]) as string;
    const w1 = fixtureWinnerId(sfs[1]) as string;
    state.fixtures.push({
      id: `s${season}-wfinal`, season, round: 140, day: WORLDS_FINAL_DAY, homeId: w0, awayId: w1,
      format: 5, stage: 'worlds-final', played: false, games: [], label: 'Dünya Şampiyonası — Final',
    });
  }
}

/* ------------------------------------------------------------------ */
/* Sponsor, personel, tesis, ekipman                                   */
/* ------------------------------------------------------------------ */

export function acceptSponsorOffer(state: GameState, offerId: string): { ok: boolean; message: string } {
  const offer = state.sponsorOffers.find((o) => o.id === offerId);
  if (!offer) return { ok: false, message: 'Teklif artık mevcut değil.' };
  if (state.sponsors.length >= 4) return { ok: false, message: 'En fazla 4 aktif sponsor anlaşması yapabilirsiniz.' };
  const weekly = Math.round((offer.weekly * (1 + state.facilities.office * 0.04 + getStaffQuality(state, 'MANAGER') * 0.0018)) / 50) * 50;
  state.sponsors.push({
    id: uid(state, 'sp'), name: offer.name, type: offer.type, weekly, untilDay: absDay(state) + offer.seasons * SEASON_LENGTH,
    description: offer.description, signingBonus: offer.signingBonus,
  });
  state.sponsorOffers = state.sponsorOffers.filter((o) => o.id !== offerId);
  if (offer.signingBonus > 0) addLedger(state, `İmza bonusu: ${offer.name}`, offer.signingBonus, 'income');
  addNews(state, 'Sponsorluk', `${offer.name} ile anlaşma imzalandı`, `${offer.type} kapsamında haftalık ${money(weekly)} gelir sağlanacak.`, 'good');
  addHistory(state, 'sponsor', `${offer.name} sponsor oldu`, `${offer.seasons} sezonluk ${offer.type} anlaşması; haftalık ${money(weekly)}.`, 'good');
  refreshSponsorOffers(state);
  return { ok: true, message: `${offer.name} ile sözleşme imzalandı.` };
}
export function declineSponsorOffer(state: GameState, offerId: string): void {
  state.sponsorOffers = state.sponsorOffers.filter((o) => o.id !== offerId);
}

function specialtyFor(role: StaffRole): string {
  const map: Partial<Record<StaffRole, string[]>> = {
    HEAD_COACH: ['Draft', 'Makro', 'Takım Savaşı', 'Mental Koçluk', 'Hedef Kontrolü'],
    ASSISTANT: ['Mekanik', 'Koridor Ustası', 'Makro', 'Genç Gelişimi'],
    ANALYST: ['Draft', 'Hedef Kontrolü', 'Makro', 'Scoutluk'],
    SCOUT: ['Scoutluk', 'Genç Gelişimi', 'Mekanik'],
    PSYCHOLOGIST: ['Mental Koçluk', 'İletişim'],
    PHYSIO: ['Genç Gelişimi', 'Mental Koçluk'],
    MANAGER: ['İletişim', 'Scoutluk'],
    FINANCE: ['Makro', 'Scoutluk'],
    MEDIA: ['İletişim', 'Scoutluk'],
  };
  return pick(map[role] ?? SPECIALTIES);
}
export function makeStaff(state: GameState, role: StaffRole, quality?: number): Staff {
  const q = clamp(Math.round(quality ?? rnd(42, 64) + getUserTeam(state).reputation * 0.16), 32, 90);
  const meta = STAFF_ROLE_META[role];
  return {
    id: uid(state, 'st'), name: `${pick(COACH_FIRST)} ${pick(COACH_LAST)}`, role, quality: q,
    salary: Math.max(400, round50(meta.baseSalary * (0.5 + q / 105))), specialty: specialtyFor(role), age: rint(28, 56),
  };
}
export function refreshStaffMarket(state: GameState, rebuild = false): void {
  if (rebuild) state.staffMarket = [];
  for (const role of STAFF_ROLES) {
    let count = state.staffMarket.filter((s) => s.role === role).length;
    while (count < 2) {
      const base = rnd(40, 62) + getUserTeam(state).reputation * 0.17;
      state.staffMarket.push(makeStaff(state, role, base));
      count++;
    }
  }
}
export function syncUserCoach(state: GameState): void {
  const team = getUserTeam(state);
  const hc = getStaff(state, 'HEAD_COACH');
  team.coachName = hc?.name ?? 'Boş';
  team.coachQuality = coachQualityFor(state, team);
  team.coachSalary = hc?.salary ?? 0;
}
export function hireStaff(state: GameState, candidateId: string): { ok: boolean; message: string } {
  const cand = state.staffMarket.find((s) => s.id === candidateId);
  if (!cand) return { ok: false, message: 'Aday bulunamadı.' };
  const current = getStaff(state, cand.role);
  const severance = current ? current.salary * 4 : 0;
  if (state.budget < severance) return { ok: false, message: `Kıdem tazminatı için bütçe yetersiz (${money(severance)} gerekli).` };
  if (current) {
    addLedger(state, `Personel tazminatı: ${current.name}`, -severance, 'expense');
    state.staff = state.staff.filter((s) => s.id !== current.id);
  }
  state.staff.push(cand);
  state.staffMarket = state.staffMarket.filter((s) => s.id !== candidateId);
  syncUserCoach(state);
  addNews(state, 'Personel', `${cand.name} işe alındı`, `${STAFF_ROLE_META[cand.role].name} pozisyonuna getirildi. Kalite: ${cand.quality}.`, 'good');
  refreshStaffMarket(state);
  return { ok: true, message: `${cand.name} ekibe katıldı.` };
}
export function fireStaff(state: GameState, staffId: string): { ok: boolean; message: string } {
  const s = state.staff.find((x) => x.id === staffId);
  if (!s) return { ok: false, message: 'Personel bulunamadı.' };
  const severance = s.salary * 4;
  if (state.budget < severance) return { ok: false, message: `Tazminat için bütçe yetersiz (${money(severance)} gerekli).` };
  addLedger(state, `Personel tazminatı: ${s.name}`, -severance, 'expense');
  state.staff = state.staff.filter((x) => x.id !== staffId);
  syncUserCoach(state);
  addNews(state, 'Personel', `${s.name} ile yollar ayrıldı`, `${STAFF_ROLE_META[s.role].name} pozisyonu boşaldı.`, 'neutral');
  return { ok: true, message: `${s.name} ile yollar ayrıldı.` };
}
export function upgradeFacility(state: GameState, key: FacilityKey): { ok: boolean; message: string } {
  const level = state.facilities[key];
  if (level >= 3) return { ok: false, message: 'Bu tesis maksimum seviyeye ulaştı.' };
  const cost = facilityUpgradeCost(key, level);
  if (state.budget < cost) return { ok: false, message: `Bütçe yetersiz. Gerekli: ${money(cost)}.` };
  addLedger(state, `Tesis yükseltmesi: ${FACILITY_META[key].name}`, -cost, 'investment');
  state.facilities[key] = level + 1;
  addNews(state, 'Tesis', `${FACILITY_META[key].name} yükseltildi`, `Yeni seviye: ${level + 1}. ${FACILITY_META[key].effect(level + 1)}.`, 'good');
  return { ok: true, message: `${FACILITY_META[key].name} Seviye ${level + 1} oldu.` };
}
export function upgradeEquipment(state: GameState, key: EquipmentKey): { ok: boolean; message: string } {
  const tier = state.equipment[key];
  const meta = EQUIPMENT_META[key];
  if (tier >= 4) return { ok: false, message: 'Bu ekipman maksimum seviyede.' };
  const cost = meta.costs[tier];
  if (state.budget < cost) return { ok: false, message: `Bütçe yetersiz. Gerekli: ${money(cost)}.` };
  addLedger(state, `Ekipman: ${meta.name} Sv.${tier + 1}`, -cost, 'investment');
  state.equipment[key] = tier + 1;
  for (const id of getUserTeam(state).playerIds) setMorale(state.players[id], 1.5);
  addNews(state, 'Ekipman', `${meta.name} yükseltildi`, `Yeni seviye: ${tier + 1}. ${meta.effect(tier + 1)}.`, 'good');
  return { ok: true, message: `${meta.name} Seviye ${tier + 1} oldu.` };
}

/* ------------------------------------------------------------------ */
/* Sözleşme yönetimi                                                   */
/* ------------------------------------------------------------------ */

export function contractDemand(state: GameState, p: Player, years: number): number {
  const ovr = overall(p);
  const recentMems = p.memories.filter((m) => m.season >= state.season - 1);
  const memoryFactor = recentMems.reduce((s, m) => s + (m.trustDelta < 0 ? 0.012 : -0.006), 0);
  const yearFactor = years <= 1 ? 0.97 : years === 2 ? 1.04 : 1.12;
  let factor = 1 + (ovr - 60) / 300 + p.personality.ambition / 500 - p.personality.loyalty / 600
    + Math.max(0, p.potential - ovr) * 0.004 + (p.trust - 50) / 500 + (p.form - 65) / 500
    + memoryFactor + (p.careerGoal === 'money' ? 0.1 : 0) + (p.careerGoal === 'loyal' ? -0.06 : 0);
  if (getUserTeam(state).reputation >= 60) factor -= 0.04;
  if (state.flags.winsStreak >= 3) factor += 0.03;
  factor = clamp(factor, 0.8, 1.95);
  return Math.max(400, round50(calcSalary(p) * factor * yearFactor));
}
export function renewContract(state: GameState, playerId: string, years: number, generosity: number): { ok: boolean; message: string } {
  const p = state.players[playerId];
  const user = getUserTeam(state);
  if (!p) return { ok: false, message: 'Oyuncu bulunamadı.' };
  const owns = user.playerIds.includes(playerId) || user.academyIds.includes(playerId);
  if (!owns || p.loanOwnerId) return { ok: false, message: 'Bu oyuncunun sözleşmesi kulübünüze ait değil.' };
  const demand = contractDemand(state, p, years);
  const offer = round50(demand * (1 + generosity));
  const required = p.trust < 24 ? round50(demand * 1.2) : demand;
  if (offer < required) {
    const worst = p.memories.find((m) => m.trustDelta < 0);
    const reason = worst ? ` Geçmişteki "${worst.text.slice(0, 60)}..." olayını hâlâ hatırlıyor.` : '';
    p.trust = clamp(p.trust - 1.5, 0, 100);
    return { ok: false, message: `${p.nickname} teklifi reddetti. Beklediği haftalık ücret ${money(required)}.${reason}` };
  }
  p.salary = offer;
  p.contractUntil = state.season + years;
  addMemory(state, p, `Sözleşmesini ${years} yıl uzattık; haftalık ${money(offer)} ödenecek.`, 6, 'contract');
  setMorale(p, 5);
  addNews(state, 'Sözleşme', `${p.nickname} sözleşmesini uzattı`, `${p.name}, kulübüyle ${years} yıllık yeni anlaşmaya vardı. Haftalık ${money(offer)}.`, 'good');
  addHistory(state, 'contract', `${p.nickname} ile sözleşme uzatıldı`, `${years} yıllık anlaşma; haftalık ${money(offer)}.`, 'neutral');
  return { ok: true, message: `${p.nickname} ${years} yıllık sözleşmeyi imzaladı.` };
}
export function releaseUserPlayer(state: GameState, playerId: string): { ok: boolean; message: string } {
  const p = state.players[playerId];
  const user = getUserTeam(state);
  if (!p || !user.playerIds.includes(playerId)) return { ok: false, message: 'Oyuncu kadronuzda değil.' };
  if (user.playerIds.length <= 5) return { ok: false, message: 'Ana kadroda en az 5 oyuncu bulunmalıdır. Önce yeni oyuncu transfer edin.' };
  if (p.loanOwnerId) return { ok: false, message: 'Kiralık oyuncunun sözleşmesi feshedilemez; sezon sonunda kulübüne döner.' };
  const severance = round500(p.salary * 4);
  if (state.budget < severance) return { ok: false, message: `Fesih tazminatı için bütçe yetersiz (${money(severance)} gerekli).` };
  addLedger(state, `Sözleşme feshi: ${p.name}`, -severance, 'expense');
  addMemory(state, p, 'Sözleşmesi kulüp tarafından feshedildi.', -12, 'release');
  user.playerIds = user.playerIds.filter((id) => id !== playerId);
  p.teamId = null; p.isAcademy = false; p.academyOf = null; p.contractUntil = state.season;
  p.previousTeams.unshift(user.name);
  if (!state.archivePlayerIds.includes(playerId)) state.archivePlayerIds.push(playerId);
  for (const id of user.playerIds) {
    const other = state.players[id];
    if (other && other.personality.loyalty > 68 && getRelation(state, other.id, playerId) > 65) {
      addMemory(state, other, `${p.nickname} ile yollarımız ayrıldı; bunu doğru bulmuyorum.`, -2, 'release_friend');
    }
  }
  removeRelationsFor(state, playerId);
  fillLineup(state);
  addHistory(state, 'departure', `${p.nickname} ile yollar ayrıldı`, `Sözleşme feshedildi. Tazminat: ${money(severance)}.`, 'neutral');
  addNews(state, 'Transfer', `${p.nickname} serbest kaldı`, `${p.name} ile sözleşme karşılıklı feshedildi.`, 'neutral');
  return { ok: true, message: `${p.nickname} ile yollar ayrıldı.` };
}

/* ------------------------------------------------------------------ */
/* Akademi                                                             */
/* ------------------------------------------------------------------ */

function academyCapacity(state: GameState): number {
  return 3 + state.facilities.academy * 2;
}
export function scoutAcademyProspect(state: GameState): { ok: boolean; message: string } {
  const user = getUserTeam(state);
  if (user.academyIds.length >= academyCapacity(state)) return { ok: false, message: `Akademi kontenjanı dolu (${academyCapacity(state)}). Tesisi yükseltin.` };
  const cost = 1800 + state.facilities.academy * 600;
  if (state.budget < cost) return { ok: false, message: `Scout masrafı için bütçe yetersiz (${money(cost)}).` };
  addLedger(state, 'Akademi scout çalışması', -cost, 'investment');
  const role = pick(ROLES);
  const age = rint(16, 19);
  const quality = clamp(rint(46, 56) + state.facilities.academy * 2, 40, 66);
  const potential = clamp(Math.round(rint(69, 80) + scoutPower(state) * 0.09 + state.facilities.academy * 3), quality + 8, 96);
  const p = createPlayer(state, {
    role, age, quality, potential, isAcademy: true, academyOf: user.id, knowledge: 72,
    salary: Math.max(250, round50(rnd(250, 450))), contractUntil: state.season + 3,
  });
  addPlayerToState(state, p);
  user.academyIds.push(p.id);
  addNews(state, 'Akademi', `Akademiye yeni yetenek: ${p.nickname}`, `${age} yaşındaki ${ROLE_LABEL[role]} oyuncusu ${p.name}, akademiye katıldı. Scout raporu potansiyeline güveniyor.`, 'good');
  return { ok: true, message: `${p.nickname} akademiye katıldı. (${ROLE_LABEL[p.role]}, ${age} yaş)` };
}
export function promoteAcademyPlayer(state: GameState, playerId: string): { ok: boolean; message: string } {
  const p = state.players[playerId];
  const user = getUserTeam(state);
  if (!p || !user.academyIds.includes(playerId)) return { ok: false, message: 'Akademi oyuncusu bulunamadı.' };
  user.academyIds = user.academyIds.filter((id) => id !== playerId);
  p.isAcademy = false; p.academyOf = null; p.teamId = user.id;
  p.salary = Math.max(500, calcSalary(p)); p.contractUntil = state.season + 2; p.knowledge = Math.max(95, p.knowledge);
  p.previousTeams = p.previousTeams.filter((t) => t !== 'Akademi');
  p.previousTeams.unshift('Akademi');
  user.playerIds.push(playerId);
  ensureRelations(state, playerId);
  fillLineup(state);
  addMemory(state, p, 'Akademiden A takımına yükseltildim; bu fırsatı veren yönetime minnettarım.', 8, 'promotion');
  setMorale(p, 12);
  addNews(state, 'Akademi', `${p.nickname} A takımına yükseldi`, `Akademideki performansıyla dikkat çeken ${p.name} artık ana kadroda.`, 'good');
  addHistory(state, 'academy', `${p.nickname} A takımına yükseldi`, `Akademiden gelen ${ROLE_LABEL[p.role]} oyuncusu A takım sözleşmesi imzaladı.`, 'good');
  return { ok: true, message: `${p.nickname} A takımına yükseltildi.` };
}
export function releaseAcademyPlayer(state: GameState, playerId: string): { ok: boolean; message: string } {
  const p = state.players[playerId];
  const user = getUserTeam(state);
  if (!p || !user.academyIds.includes(playerId)) return { ok: false, message: 'Akademi oyuncusu bulunamadı.' };
  user.academyIds = user.academyIds.filter((id) => id !== playerId);
  p.isAcademy = false; p.academyOf = null; p.teamId = null; p.previousTeams.unshift(user.name);
  addNews(state, 'Akademi', `${p.nickname} akademiden ayrıldı`, `Akademi sözleşmesi feshedildi; oyuncu serbest kaldı.`, 'neutral');
  return { ok: true, message: `${p.nickname} akademiden ayrıldı.` };
}
function createAcademyIntake(state: GameState): void {
  const user = getUserTeam(state);
  const incoming = clamp(1 + (state.facilities.academy >= 2 ? 1 : 0), 1, 3);
  for (let i = 0; i < incoming; i++) {
    if (user.academyIds.length >= academyCapacity(state) + 2) break;
    const role = pick(ROLES);
    const age = rint(16, 18);
    const quality = clamp(rint(45, 55) + state.facilities.academy * 2, 40, 64);
    const potential = clamp(Math.round(rint(66, 80) + state.facilities.academy * 3), quality + 7, 95);
    const p = createPlayer(state, { role, age, quality, potential, isAcademy: true, academyOf: user.id, knowledge: 68, salary: 350, contractUntil: state.season + 3 });
    addPlayerToState(state, p);
    user.academyIds.push(p.id);
  }
  addNews(state, 'Akademi', 'Yeni akademi seçmeleri tamamlandı', `Altyapıya ${incoming} yeni genç oyuncu katıldı. Gelişimlerini antrenman ve maçlarla takip edin.`, 'good');
}

/* ------------------------------------------------------------------ */
/* Kiralama, sözleşme ve transfer                                     */
/* ------------------------------------------------------------------ */

export function transferWageDemand(state: GameState, p: Player, years: number, isLoan: boolean): number {
  const user = getUserTeam(state);
  const ovr = overall(p);
  const recentNegative = p.memories.filter((m) => m.trustDelta < 0 && m.season >= state.season - 1).length;
  let factor = 1.06 + (p.personality.ambition - 50) / 520 - (p.personality.loyalty - 50) / 900
    + Math.max(0, p.potential - ovr) * 0.004 + (p.form - 65) / 600;
  if (p.careerGoal === 'money') factor += 0.16;
  if (p.careerGoal === 'worlds' && user.reputation < 62) factor += 0.14;
  if (p.careerGoal === 'loyal' && p.teamId) factor += 0.08;
  if (user.reputation >= 62) factor -= 0.06;
  else if (user.reputation < 26) factor += 0.13;
  if (recentNegative > 0) factor += 0.02;
  const yearFactor = isLoan ? 1 : years <= 1 ? 0.95 : years === 2 ? 1.02 : 1.1;
  factor = clamp(factor, 0.85, 2.2);
  return Math.max(400, round50(calcSalary(p) * factor * yearFactor));
}
export function transferSellThreshold(state: GameState, p: Player, type: 'buy' | 'swap' | 'loan'): number {
  const seller = p.teamId ? getTeam(state, p.teamId) : null;
  const roster = seller ? getMainPlayers(state, seller.id) : [];
  const starter = seller ? getStarters(state, seller.id).some((s) => s.player.id === p.id) : false;
  if (type === 'loan') {
    const topTwo = roster.sort((a, b) => overall(b) - overall(a)).slice(0, 2).some((x) => x.id === p.id);
    if (roster.length <= 5 || topTwo) return -1;
    return Math.max(1500, round500(p.value * (0.07 + (overall(p) >= 76 ? 0.04 : 0))));
  }
  const yearsLeft = Math.max(0, p.contractUntil - state.season);
  let factor = 1.04 + yearsLeft * 0.1 + (starter ? 0.16 : 0.03) + (overall(p) >= 72 ? 0.16 : overall(p) >= 65 ? 0.06 : 0) - (p.age >= 29 ? 0.08 : 0);
  if (roster.length <= 6) factor += 0.2;
  if (roster.length <= 5) factor += 0.35;
  // Kadro ihtiyacı: aynı pozisyonda zayıf alternatif yoksa satmak istemez
  const sameRole = roster.filter((x) => x.role === p.role).length;
  if (sameRole <= 1) factor += 0.12;
  return round500(p.value * factor);
}
export interface TransferOffer {
  playerId: string;
  type: 'buy' | 'swap' | 'loan';
  fee: number;
  wage: number;
  years: number;
  swapPlayerId?: string | null;
}
export interface TransferResponse {
  ok: boolean;
  message: string;
  stage?: 'club' | 'player' | 'budget' | 'window';
}
export function evaluateTransferOffer(state: GameState, offer: TransferOffer): TransferResponse {
  const p = state.players[offer.playerId];
  const user = getUserTeam(state);
  if (!isTransferWindow(state.day)) return { ok: false, stage: 'window', message: 'Transfer penceresi kapalı. Pencereler: gün 1-10 ve 56-70.' };
  if (!p || p.retired) return { ok: false, stage: 'club', message: 'Oyuncu bulunamadı.' };
  if (p.isAcademy || p.teamId === user.id) return { ok: false, stage: 'club', message: 'Bu oyuncu için teklif veremezsiniz.' };
  if (p.loanOwnerId === user.id) return { ok: false, stage: 'club', message: 'Kendi kiralık oyuncunuzu satın alamazsınız.' };
  const fee = Math.max(0, Math.round(offer.fee));
  if (fee > state.budget) return { ok: false, stage: 'budget', message: `Bütçe yetersiz. Teklif edilen bonservis: ${money(fee)}, bütçe: ${money(state.budget)}.` };
  const free = p.teamId === null;
  const swapP = offer.swapPlayerId ? state.players[offer.swapPlayerId] : null;
  if (offer.type === 'swap') {
    if (!swapP || !user.playerIds.includes(swapP.id)) return { ok: false, stage: 'club', message: 'Takas için kadronuzdan geçerli bir oyuncu seçin.' };
    if (swapP.loanOwnerId) return { ok: false, stage: 'club', message: 'Kiralık bir oyuncuyu takasta kullanamazsınız.' };
    if (user.playerIds.length <= 5) return { ok: false, stage: 'club', message: 'Takas sonrası 5 oyuncunun altına düşersiniz.' };
  }
  // Kulüp kararı
  if (!free && p.teamId) {
    const seller = getTeam(state, p.teamId);
    if (offer.type === 'loan') {
      const loanFee = transferSellThreshold(state, p, 'loan');
      if (loanFee < 0) return { ok: false, stage: 'club', message: `${seller.name}, ${p.nickname} için kiralama teklifini reddetti. Kulüp oyuncusunu kadroda tutmak istiyor.` };
      if (fee < loanFee) return { ok: false, stage: 'club', message: `${seller.name} kiralama bedelini düşük buldu. Beklenen bedel: ${money(loanFee)}.` };
      if (seller.playerIds.length <= 5) return { ok: false, stage: 'club', message: `${seller.name} kadrosunu daraltmak istemiyor.` };
    } else {
      const threshold = transferSellThreshold(state, p, offer.type === 'swap' ? 'swap' : 'buy');
      let credit = fee;
      if (offer.type === 'swap' && swapP) {
        const swapThreshold = transferSellThreshold(state, { ...swapP, teamId: user.id } as Player, 'buy');
        credit += Math.round(swapThreshold * 0.9);
      }
      if (credit < threshold) {
        return { ok: false, stage: 'club', message: `${seller.name} teklifi reddetti. Beklenen toplam değer: ${money(threshold)}. ${p.nickname} için ${overall(p) >= 72 ? 'yıldız oyuncusunu bırakmak istemiyor.' : 'daha iyi bir teklif bekliyor.'}` };
      }
    }
  }
  // Oyuncu kararı
  const required = transferWageDemand(state, p, offer.years, offer.type === 'loan');
  if (offer.wage < required * 0.97) {
    return { ok: false, stage: 'player', message: `${p.nickname} kişisel şartları reddetti. Beklediği haftalık ücret: ${money(required)}.` };
  }
  // Transferi uygula
  const sellerName = free ? 'Serbest oyuncu' : getTeam(state, p.teamId as string).name;
  const sellerId = p.teamId;
  if (offer.type === 'swap' && swapP) {
    if (sellerId) {
      const seller = getTeam(state, sellerId);
      seller.playerIds = seller.playerIds.filter((id) => id !== p.id);
      seller.playerIds.push(swapP.id);
      swapP.teamId = seller.id;
      swapP.loanOwnerId = null; swapP.loanEndSeason = null;
      swapP.contractUntil = state.season + 3;
      swapP.salary = Math.max(swapP.salary, calcSalary(swapP));
      swapP.previousTeams.unshift(user.name);
      swapP.knowledge = Math.max(swapP.knowledge, 45);
      addMemory(state, swapP, `Takasla ${seller.name} kulübüne transfer oldum.`, -4, 'transfer');
      seller.transferBudget += fee;
    }
    user.playerIds = user.playerIds.filter((id) => id !== swapP!.id);
    removeRelationsFor(state, swapP.id);
    if (!state.archivePlayerIds.includes(swapP.id)) state.archivePlayerIds.push(swapP.id);
    addHistory(state, 'transfer', `${swapP.nickname} takasla ayrıldı`, `${sellerName} kulübüne takas edildi.`, 'neutral');
  }
  if (sellerId) {
    const seller = getTeam(state, sellerId);
    seller.playerIds = seller.playerIds.filter((id) => id !== p.id);
    seller.transferBudget += fee;
  }
  if (fee > 0) addLedger(state, `Transfer bonservisi: ${p.name} (${sellerName})`, -fee, 'transfer');
  p.teamId = user.id;
  p.isAcademy = false; p.academyOf = null;
  if (offer.type === 'loan') {
    p.loanOwnerId = sellerId; p.loanEndSeason = state.season;
  } else {
    p.loanOwnerId = null; p.loanEndSeason = null;
    p.contractUntil = state.season + offer.years;
  }
  p.salary = round50(offer.wage);
  p.knowledge = Math.max(p.knowledge, 82);
  p.previousTeams = p.previousTeams.filter((t) => t !== sellerName);
  p.previousTeams.unshift(sellerName === 'Serbest oyuncu' ? 'Serbest oyuncu' : sellerName);
  setMorale(p, 6);
  addMemory(state, p, `Kulübümüze transfer oldum. Yeni hedefim: ${p.careerGoal === 'worlds' ? 'dünya şampiyonluğu' : p.careerGoal === 'starter' ? 'ilk beşte oynamak' : 'başarılı olmak'}.`, 2, 'transfer_in');
  user.playerIds.push(p.id);
  ensureRelations(state, p.id);
  fillLineup(state);
  if (sellerId) aiFillRoster(state, sellerId);
  addNews(state, 'Transfer', `${user.name}, ${p.nickname} transferini tamamladı`, `${p.name} (${ROLE_LABEL[p.role]}, ${p.age}) ${sellerName} kulübünden ${offer.type === 'loan' ? 'kiralandı' : 'transfer edildi'}. Bedel: ${money(fee)} · Haftalık: ${money(p.salary)}.`, 'good');
  addHistory(state, 'transfer', `${p.nickname} kadroya katıldı`, `${sellerName} kulübünden ${offer.type === 'loan' ? 'kiralık' : `${offer.years} yıllık`} anlaşma. Bedel ${money(fee)}, haftalık ${money(p.salary)}.`, 'good');
  return { ok: true, message: `${p.nickname} kadronuza katıldı! ${offer.type === 'loan' ? 'Sezon sonunda kulübüne dönecek.' : ''}` };
}

export function freeAgentDemand(state: GameState, p: Player, years: number): number {
  return transferWageDemand(state, p, years, false);
}
export function swapThresholdFor(state: GameState, p: Player): number {
  return transferSellThreshold(state, { ...p, teamId: state.userTeamId } as Player, 'buy');
}

export function completeUserSale(state: GameState, playerId: string, toTeamId: string, fee: number, type: 'buy' | 'loan', reason = 'transfer'): { ok: boolean; message: string } {
  const p = state.players[playerId];
  const user = getUserTeam(state);
  const buyer = getTeam(state, toTeamId);
  if (!p || !user.playerIds.includes(playerId)) return { ok: false, message: 'Oyuncu kadronuzda değil.' };
  if (p.loanOwnerId) return { ok: false, message: 'Kiralık gelen oyuncu satılamaz veya kiralanamaz.' };
  user.playerIds = user.playerIds.filter((id) => id !== playerId);
  p.teamId = buyer.id;
  if (type === 'loan') {
    p.loanOwnerId = user.id;
    p.loanEndSeason = state.season;
  } else {
    p.loanOwnerId = null; p.loanEndSeason = null;
    p.contractUntil = state.season + rint(2, 3);
    p.salary = Math.max(round50(p.salary * 1.1), calcSalary(p));
  }
  p.previousTeams = p.previousTeams.filter((t) => t !== user.name);
  p.previousTeams.unshift(user.name);
  addMemory(state, p, `${reason === 'teklif' ? 'Yönetim gelen transfer teklifini kabul etti' : 'Kulüpten ayrıldım'}; ${buyer.name} kulübüne ${type === 'loan' ? 'kiralandım' : 'transfer oldum'}.`, -6, 'transfer_out');
  buyer.playerIds.push(playerId);
  buyer.transferBudget -= fee;
  if (fee > 0) addLedger(state, `Transfer geliri: ${p.name} (${buyer.name})`, fee, 'transfer');
  if (!state.archivePlayerIds.includes(playerId)) state.archivePlayerIds.push(playerId);
  removeRelationsFor(state, playerId);
  fillLineup(state);
  ensureRelations(state);
  addNews(state, 'Transfer', `${buyer.name}, ${p.nickname} için anlaşmaya vardı`, `${p.name} ${type === 'loan' ? 'bir sezonluğuna kiralandı' : 'transfer oldu'}. Kulübümüze ödenecek bedel: ${money(fee)}.`, fee > 0 ? 'good' : 'neutral');
  addHistory(state, 'transfer', `${p.nickname} kulüpten ayrıldı`, `${buyer.name} kulübüne ${type === 'loan' ? 'kiralandı' : `${money(fee)} karşılığında satıldı`}.`, 'neutral');
  ensureUserRoster(state);
  return { ok: true, message: `${p.nickname} ${buyer.name} kulübüne ${type === 'loan' ? 'kiralandı' : 'satıldı'}.` };
}

export function generateIncomingOffers(state: GameState): void {
  if (!isTransferWindow(state.day)) return;
  const user = getUserTeam(state);
  const existing = new Set(state.incomingOffers.map((o) => o.playerId));
  const roster = getMainPlayers(state, user.id).filter((p) => !p.loanOwnerId && overall(p) >= 58 && !existing.has(p.id));
  if (!roster.length) return;
  for (const p of roster) {
    const baseChance = overall(p) >= 76 ? 0.12 : overall(p) >= 68 ? 0.065 : 0.025;
    if (!chance(baseChance) || state.incomingOffers.length >= 3) continue;
    const buyers = state.teams.filter((t) => !t.isUser && t.transferBudget > p.value * 0.75 && !t.playerIds.includes(p.id));
    if (!buyers.length) continue;
    const buyer = pick(buyers);
    const type: 'buy' | 'loan' = p.age <= 22 && overall(p) < 68 && chance(0.3) ? 'loan' : 'buy';
    const fee = type === 'loan' ? Math.max(1500, round500(p.value * 0.08)) : round500(p.value * rnd(0.85, 1.45) * (0.9 + p.form / 350));
    if (buyer.transferBudget < fee) continue;
    const offer: IncomingOffer = { id: uid(state, 'io'), playerId: p.id, fromTeamId: buyer.id, fee, type, expiresDay: state.day + 3 };
    state.incomingOffers.push(offer);
    addNews(state, 'Transfer', `${buyer.name}, ${p.nickname} için resmi teklif yaptı`, `${type === 'loan' ? 'Kiralama' : 'Kalıcı transfer'} teklifi: ${money(fee)}. Teklif ${offer.expiresDay}. güne kadar geçerli.`, 'neutral');
  }
}
export function expireIncomingOffers(state: GameState): void {
  const before = state.incomingOffers.length;
  state.incomingOffers = state.incomingOffers.filter((o) => o.expiresDay >= state.day);
  if (before !== state.incomingOffers.length) addNews(state, 'Transfer', 'Transfer teklifinin süresi doldu', 'Yanıtlanmayan bir teklif geri çekildi.', 'neutral');
}
export function respondIncomingOffer(state: GameState, offerId: string, action: 'accept' | 'reject' | 'counter'): { ok: boolean; message: string } {
  const offer = state.incomingOffers.find((o) => o.id === offerId);
  if (!offer) return { ok: false, message: 'Teklif bulunamadı.' };
  const p = state.players[offer.playerId];
  const buyer = getTeam(state, offer.fromTeamId);
  if (!p) return { ok: false, message: 'Oyuncu bulunamadı.' };
  if (action === 'accept') {
    state.incomingOffers = state.incomingOffers.filter((o) => o.id !== offerId);
    return completeUserSale(state, offer.playerId, offer.fromTeamId, offer.fee, offer.type, 'teklif');
  }
  if (action === 'reject') {
    state.incomingOffers = state.incomingOffers.filter((o) => o.id !== offerId);
    const loyaltyBonus = p.personality.loyalty > 65 ? 3 : 1;
    addMemory(state, p, `${buyer.name} transfer teklifini yönetim reddetti; takımda kalmamı istediler.`, loyaltyBonus, 'bid_rejected');
    addNews(state, 'Transfer', `${buyer.name} teklifi reddedildi`, `${p.nickname} takımda kalacak. Oyuncunun yönetime güveni ${loyaltyBonus > 1 ? 'arttı' : 'kısmen korundu'}.`, 'neutral');
    return { ok: true, message: `${p.nickname} için teklif reddedildi.` };
  }
  // counter
  const newFee = round500(offer.fee * 1.3);
  if (buyer.transferBudget < newFee) {
    state.incomingOffers = state.incomingOffers.filter((o) => o.id !== offerId);
    addNews(state, 'Transfer', `${buyer.name} teklifini geri çekti`, `${p.nickname} için artırılan bedel bütçelerini aştı.`, 'neutral');
    return { ok: true, message: `${buyer.name} karşı teklifi karşılayamadı ve görüşmelerden çekildi.` };
  }
  const appetite = clamp(0.55 + buyer.reputation / 250 - (p.age >= 29 ? 0.08 : 0), 0.3, 0.9);
  if (chance(appetite)) {
    state.incomingOffers = state.incomingOffers.filter((o) => o.id !== offerId);
    return completeUserSale(state, offer.playerId, offer.fromTeamId, newFee, offer.type, 'teklif');
  }
  buyer.transferBudget += 0;
  state.incomingOffers = state.incomingOffers.filter((o) => o.id !== offerId);
  addMemory(state, p, `${buyer.name} ile görüşmeler tıkandı; yönetim daha yüksek bedel istedi.`, p.personality.ambition > 70 ? -2 : 0, 'bid_counter');
  addNews(state, 'Transfer', `${buyer.name} masadan kalktı`, `${p.nickname} için karşı teklif ${money(newFee)} olarak belirlendi; alıcı kulüp anlaşmadan vazgeçti.`, 'neutral');
  return { ok: true, message: `${buyer.name} karşı teklifi reddetti ve görüşmeler sona erdi.` };
}

/* ------------------------------------------------------------------ */
/* AI kadro yönetimi                                                   */
/* ------------------------------------------------------------------ */

function findFreeAgents(state: GameState): Player[] {
  return Object.values(state.players).filter((p) => !p.teamId && !p.isAcademy && !p.retired && !p.loanOwnerId);
}
export function aiFillRoster(state: GameState, teamId: string): void {
  const team = getTeam(state, teamId);
  if (team.isUser) return;
  const missingRoles = () => ROLES.filter((role) => !getMainPlayers(state, teamId).some((p) => p.role === role));
  let guard = 0;
  while ((team.playerIds.length < 6 || missingRoles().length > 0) && guard++ < 8) {
    const role = missingRoles()[0] ?? pick(ROLES);
    const candidates = findFreeAgents(state).filter((p) => p.role === role).sort((a, b) => overall(b) - overall(a));
    let p = candidates.find((c) => overall(c) <= team.reputation + 12) ?? candidates[0];
    if (!p) {
      const quality = clamp(Math.round(team.reputation * 0.82 + 9 + rnd(-4, 4)), 44, 86);
      p = createPlayer(state, { role, age: rint(19, 26), quality, teamId, contractUntil: state.season + rint(2, 3), knowledge: rint(18, 35) });
      p.salary = calcSalary(p);
      addPlayerToState(state, p);
    } else {
      p.teamId = team.id; p.loanOwnerId = null; p.loanEndSeason = null;
      p.contractUntil = state.season + rint(2, 3);
      p.salary = Math.round((calcSalary(p) * 1.05) / 50) * 50;
    }
    team.playerIds.push(p.id);
  }
}
export function ensureUserRoster(state: GameState): void {
  const user = getUserTeam(state);
  const missingRoles = () => ROLES.filter((role) => !getMainPlayers(state, user.id).some((p) => p.role === role));
  let guard = 0;
  const added: string[] = [];
  while ((user.playerIds.length < 5 || missingRoles().length > 0) && guard++ < 6) {
    const role = missingRoles()[0] ?? pick(ROLES);
    const candidates = findFreeAgents(state).filter((p) => p.role === role && p.age <= 31).sort((a, b) => overall(b) - overall(a));
    let p = candidates[0];
    if (!p) {
      const quality = clamp(Math.round(55 + rnd(-3, 4) + (getUserTeam(state).reputation - 30) * 0.1), 48, 70);
      p = createPlayer(state, { role, age: rint(20, 27), quality, teamId: user.id, contractUntil: state.season + 2, knowledge: 90 });
      p.isAcademy = false;
      addPlayerToState(state, p);
    } else {
      p.teamId = user.id; p.loanOwnerId = null; p.loanEndSeason = null;
      p.contractUntil = state.season + 2; p.salary = calcSalary(p); p.knowledge = Math.max(85, p.knowledge);
    }
    user.playerIds.push(p.id);
    added.push(p.nickname);
    ensureRelations(state, p.id);
  }
  fillLineup(state);
  if (added.length) {
    addNews(state, 'Transfer', 'Acil kadro takviyesi', `Eksik pozisyonlar için serbest oyunculardan ${added.join(', ')} kadroya eklendi.`, 'neutral');
  }
}

export function weeklyAIBusiness(state: GameState): void {
  const user = getUserTeam(state);
  const aiTeams = state.teams.filter((t) => !t.isUser);
  const windowOpen = isTransferWindow(state.day);
  // Haftalık gelir
  for (const t of aiTeams) t.transferBudget += Math.round(t.reputation * (windowOpen ? 520 : 300) + 9000);
  // AI-AI transferleri
  const transferAttempts = windowOpen ? 3 : 1;
  for (let a = 0; a < transferAttempts; a++) {
    if (!chance(windowOpen ? 0.6 : 0.25)) continue;
    const buyers = aiTeams.filter((t) => t.playerIds.length >= 5 && t.transferBudget > 180000);
    if (!buyers.length) continue;
    const buyer = pick(buyers);
    const buyerRoster = getMainPlayers(state, buyer.id);
    const targets = aiTeams.filter((s) => s.id !== buyer.id && s.playerIds.length >= 7)
      .flatMap((s) => getMainPlayers(state, s.id).map((p) => ({ p, s })))
      .filter(({ p }) => !p.loanOwnerId && p.age <= 30 && overall(p) >= Math.max(55, rosterRating(state, buyer.id, true) - 6))
      .filter(({ p, s }) => {
        const same = s.playerIds.filter((id) => state.players[id]?.role === p.role).length;
        return same >= 2;
      });
    if (!targets.length) continue;
    targets.sort((x, y) => overall(y.p) - overall(x.p));
    const chosen = pick(targets.slice(0, 6));
    const fee = round500(chosen.p.value * rnd(0.95, 1.32));
    if (buyer.transferBudget < fee) continue;
    // Alıcı kadrosunda aynı pozisyonda daha iyi oyuncu varsa alma
    const samePos = buyerRoster.filter((p) => p.role === chosen.p.role).sort((x, y) => overall(y) - overall(x))[0];
    if (samePos && overall(samePos) >= overall(chosen.p) + 2) continue;
    getTeam(state, chosen.s.id).playerIds = chosen.s.playerIds.filter((id) => id !== chosen.p.id);
    chosen.s.transferBudget += fee;
    buyer.transferBudget -= fee;
    chosen.p.teamId = buyer.id;
    chosen.p.contractUntil = state.season + rint(2, 3);
    chosen.p.salary = Math.max(round50(chosen.p.salary * 1.12), calcSalary(chosen.p));
    chosen.p.previousTeams.unshift(chosen.s.name);
    chosen.p.knowledge = Math.min(chosen.p.knowledge, 35);
    buyer.playerIds.push(chosen.p.id);
    addNews(state, 'Transfer', `${buyer.name} kadrosunu güçlendirdi`, `${chosen.s.name} kulübünden ${chosen.p.nickname} (${ROLE_LABEL[chosen.p.role]}, ${Math.round(overall(chosen.p))}) ${money(fee)} karşılığında transfer edildi.`, 'neutral');
    aiFillRoster(state, chosen.s.id);
  }
  // Serbest oyuncu transferleri
  for (const t of aiTeams) {
    if (t.playerIds.length < 6) { aiFillRoster(state, t.id); continue; }
    if (!chance(0.05) || t.playerIds.length >= 8) continue;
    const needRoles = ROLES.filter((role) => getMainPlayers(state, t.id).filter((p) => p.role === role).length < 2);
    const pool = findFreeAgents(state).filter((p) => (needRoles.length ? needRoles.includes(p.role) : true) && p.age <= 27 && overall(p) <= t.reputation + 8);
    if (!pool.length) continue;
    pool.sort((a, b) => overall(b) + b.potential * 0.2 - (overall(a) + a.potential * 0.2));
    const p = pick(pool.slice(0, 4));
    p.teamId = t.id; p.loanOwnerId = null; p.loanEndSeason = null;
    p.contractUntil = state.season + rint(2, 3); p.salary = Math.round((calcSalary(p) * 1.05) / 50) * 50;
    t.playerIds.push(p.id);
    addNews(state, 'Transfer', `${t.name}, ${p.nickname} ile anlaştı`, `Serbest kalan ${p.name} (${ROLE_LABEL[p.role]}, ${p.age}) ${t.name} kadrosuna katıldı.`, 'neutral');
  }
  // AI koç değişiklikleri
  const table = getStandings(state);
  for (const t of aiTeams) {
    const pos = table.findIndex((r) => r.teamId === t.id) + 1;
    if (windowOpen && state.day > 20 && chance(pos >= 8 ? 0.025 : 0.004)) {
      const newName = `${pick(COACH_FIRST)} ${pick(COACH_LAST)}`;
      const newQuality = clamp(t.coachQuality + rnd(-4, 7), 42, 92);
      addNews(state, 'Rakip', `${t.name} teknik ekipte değişime gitti`, `Kötü gidişat nedeniyle ${t.coachName} ile yollar ayrıldı. Yerine ${newName} getirildi.`, 'neutral');
      t.coachName = newName; t.coachQuality = newQuality;
    }
  }
  // AI tesis yatırımı
  for (const t of aiTeams) {
    if (t.facilityLevel < 5 && t.transferBudget > 500000 + t.facilityLevel * 300000 && chance(0.08)) {
      t.facilityLevel++; t.transferBudget -= 400000;
    }
  }
  // Kullanıcıya gelen teklifler
  generateIncomingOffers(state);
  expireIncomingOffers(state);
  // Genç oyuncuların piyasaya katılması (sezon içi küçük akış)
  if (chance(0.16)) {
    const p = createPlayer(state, { role: pick(ROLES), age: rint(17, 20), quality: rint(48, 58), knowledge: rint(12, 24) });
    p.salary = calcSalary(p);
    addFreeAgentToState(state, p);
  }
  void user;
}

/* ------------------------------------------------------------------ */
/* Sezon sonu, ödüller ve devir                                        */
/* ------------------------------------------------------------------ */

function avgRating(p: Player): number {
  return p.seasonStats.games > 0 ? p.seasonStats.ratingSum / p.seasonStats.games : 0;
}
export function computeAwards(state: GameState, championId: string, worldChampionId: string): Award[] {
  const all = Object.values(state.players).filter((p) => !p.isAcademy && p.teamId && p.seasonStats.games > 0);
  const teamName = (id?: string | null) => (id ? getTeam(state, id)?.name ?? '-' : '-');
  const weight = (p: Player) => avgRating(p) * (0.7 + 0.3 * Math.min(1, p.seasonStats.games / 12)) + p.seasonStats.mvps * 0.04;
  const awards: Award[] = [];
  const mvp = [...all].sort((a, b) => weight(b) - weight(a))[0];
  if (mvp) awards.push({ key: 'mvp', label: 'Sezonun MVPsi', playerId: mvp.id, playerName: `${mvp.nickname} (${mvp.name})`, teamId: mvp.teamId ?? undefined, teamName: teamName(mvp.teamId), value: avgRating(mvp).toFixed(2), note: `${mvp.seasonStats.games} maç · ${mvp.seasonStats.kills}/${mvp.seasonStats.deaths}/${mvp.seasonStats.assists}` });
  const young = [...all].filter((p) => p.age <= 20 && p.seasonStats.games >= 3).sort((a, b) => weight(b) - weight(a))[0];
  if (young) awards.push({ key: 'young', label: 'En İyi Genç Oyuncu', playerId: young.id, playerName: `${young.nickname} (${young.name})`, teamId: young.teamId ?? undefined, teamName: teamName(young.teamId), value: avgRating(young).toFixed(2), note: `${young.age} yaşında · Potansiyel ${young.potential}` });
  const champTeam = getTeam(state, championId);
  awards.push({ key: 'coach', label: 'En İyi Koç', playerName: champTeam.coachName, teamId: champTeam.id, teamName: champTeam.name, value: String(Math.round(coachQualityFor(state, champTeam))), note: 'Lig şampiyonu teknik direktörü' });
  awards.push({ key: 'team', label: 'En İyi Takım', playerName: champTeam.name, teamId: champTeam.id, teamName: champTeam.name, value: `${champTeam.titles}. şampiyonluk`, note: 'Lig şampiyonu' });
  const domestic = state.teams.filter((t) => DOMESTIC_TEAM_IDS.includes(t.id));
  const table = getStandings(state, DOMESTIC_TEAM_IDS, state.season);
  const outsideTop4 = domestic.filter((t) => !table.slice(0, 4).some((r) => r.teamId === t.id)).sort((a, b) => b.reputation - a.reputation)[0];
  if (outsideTop4) {
    const rank = table.findIndex((r) => r.teamId === outsideTop4.id) + 1;
    awards.push({ key: 'flop', label: 'Sezonun Hayal Kırıklığı', playerName: outsideTop4.name, teamId: outsideTop4.id, teamName: outsideTop4.name, value: `${rank}. sıra`, note: `İtibar ${outsideTop4.reputation} · Playoff dışı kaldı` });
  }
  const wc = getTeam(state, worldChampionId);
  awards.push({ key: 'world', label: 'Dünya Şampiyonu', playerName: wc.name, teamId: wc.id, teamName: wc.name, value: 'Worlds 2027', note: 'Uluslararası arenanın zirvesi' });
  return awards;
}

export function rolloverSeason(state: GameState): void {
  const oldSeason = state.season;
  const user = getUserTeam(state);
  const table = getStandings(state, DOMESTIC_TEAM_IDS, oldSeason);
  const userPosition = table.findIndex((r) => r.teamId === user.id) + 1;
  const final = getFinalFixture(state, oldSeason, 'final');
  const worldFinal = getFinalFixture(state, oldSeason, 'worlds-final');
  const championId = final ? (fixtureWinnerId(final) ?? table[0].teamId) : table[0].teamId;
  const worldChampionId = worldFinal ? (fixtureWinnerId(worldFinal) ?? getTeam(state, championId).id) : championId;
  const champion = getTeam(state, championId);
  const worldChampion = getTeam(state, worldChampionId);

  // Ödül gelirleri (normal sezon sıralaması)
  const regularPrizes = [75000, 35000, 20000, 10000];
  if (userPosition >= 1 && userPosition <= 4) addLedger(state, `Normal sezon ${userPosition}. sıra ödülü`, regularPrizes[userPosition - 1], 'prize');

  // Kupalar ve itibar
  champion.titles += 1;
  worldChampion.worldTitles += 1;
  champion.reputation = clamp(champion.reputation + 3, 10, 98);
  worldChampion.reputation = clamp(worldChampion.reputation + 5, 10, 98);
  const champDomestic = DOMESTIC_TEAM_IDS.includes(champion.id);
  if (champDomestic) {
    for (let i = 0; i < table.length; i++) {
      const t = getTeam(state, table[i].teamId);
      if (t.id === champion.id) continue;
      if (i < 2) t.reputation = clamp(t.reputation + 2, 10, 98);
      else if (i >= 8) t.reputation = clamp(t.reputation - 2, 10, 98);
      else if (i >= 6) t.reputation = clamp(t.reputation - 1, 10, 98);
    }
  } else {
    for (const t of state.teams.filter((x) => DOMESTIC_TEAM_IDS.includes(x.id))) {
      if (t.id === user.id) continue;
      const i = table.findIndex((r) => r.teamId === t.id);
      if (i >= 8) t.reputation = clamp(t.reputation - 2, 10, 98);
    }
  }

  const awards = computeAwards(state, championId, worldChampionId);
  const allPro = ROLES.map((role) => {
    const best = Object.values(state.players).filter((p) => p.role === role && p.teamId && !p.isAcademy && p.seasonStats.games >= 4)
      .sort((a, b) => avgRating(b) * b.seasonStats.games - avgRating(a) * a.seasonStats.games)[0];
    return best ? { role, playerId: best.id, playerName: `${best.nickname} (${best.name})`, teamName: getTeam(state, best.teamId as string).name, rating: avgRating(best) } : null;
  }).filter(Boolean) as SeasonSummary['allPro'];

  let userResult: string;
  if (worldChampionId === user.id) userResult = 'DÜNYA ŞAMPİYONU';
  else if (championId === user.id) userResult = 'Lig Şampiyonu';
  else if (final && final.awayId === user.id || final && final.homeId === user.id) userResult = 'Lig İkincisi';
  else if (userPosition <= 4) userResult = 'Playoff Yarı Finali';
  else userResult = `Normal sezon ${userPosition}. sıra`;

  const summary: SeasonSummary = {
    season: oldSeason, leagueChampionId: championId, worldChampionId, userPosition, userResult, awards, allPro,
    budgetEnd: state.budget, note: `Normal sezon: ${userPosition}. sıra · Bütçe: ${money(state.budget)}`,
  };
  state.seasonSummaries.push(summary);

  addHistory(state, 'trophy', `${champion.name} lig şampiyonu oldu`, `Sezon ${oldSeason} finalinde kupayı kaldırdı.`, champion.isUser ? 'epic' : 'neutral');
  addHistory(state, 'trophy', `${worldChampion.name} dünya şampiyonu oldu`, `Sezon ${oldSeason} Worlds finali tamamlandı.`, worldChampion.isUser ? 'epic' : 'neutral');
  addHistory(state, 'season', `Sezon ${oldSeason} özeti`, `Kulübümüz: ${userResult}. Normal sezon ${userPosition}. sıra. Sezon sonu bütçesi ${money(state.budget)}.`, userResult === 'DÜNYA ŞAMPİYONU' || userResult === 'Lig Şampiyonu' ? 'epic' : 'neutral');
  for (const a of awards) addHistory(state, 'award', `${a.label}: ${a.playerName}`, `${a.teamName} · ${a.value} · ${a.note}`, a.playerId && user.playerIds.includes(a.playerId) ? 'epic' : 'neutral');

  // Sözleşmeler, kiralamalar, emeklilikler
  const departures: string[] = [];
  const retired: string[] = [];
  // 1) Kiralamaların dönüşü
  for (const p of Object.values(state.players)) {
    if (!p.loanOwnerId || p.retired) continue;
    if (p.loanEndSeason !== null && p.loanEndSeason <= oldSeason) {
      const ownerId = p.loanOwnerId;
      if (p.teamId) {
        const cur = state.teams.find((t) => t.id === p.teamId);
        if (cur) cur.playerIds = cur.playerIds.filter((id) => id !== p.id);
      }
      if (ownerId === user.id) {
        addNews(state, 'Transfer', `${p.nickname} kiralıktan döndü`, `${p.name} yeniden kadromuza katıldı.`, 'good');
        user.playerIds.push(p.id);
      } else {
        const owner = getTeam(state, ownerId);
        owner.playerIds.push(p.id);
        departures.push(`${p.nickname} (kiralık dönüşü → ${owner.name})`);
      }
      p.teamId = ownerId; p.loanOwnerId = null; p.loanEndSeason = null;
    }
  }
  // 2) AI sözleşmeleri
  for (const t of state.teams.filter((x) => !x.isUser)) {
    for (const id of [...t.playerIds]) {
      const p = state.players[id];
      if (!p) continue;
      if (p.loanOwnerId === user.id) continue; // kullanıcının kiralık oyuncusu
      if (p.contractUntil > oldSeason) continue;
      const keep = chance(overall(p) >= 58 ? 0.8 : 0.5) && t.transferBudget > 0;
      if (keep) {
        p.contractUntil = oldSeason + rint(1, 3);
        p.salary = Math.max(round50(p.salary * rnd(1.03, 1.14)), calcSalary(p));
      } else {
        t.playerIds = t.playerIds.filter((x) => x !== id);
        p.teamId = null; p.contractUntil = oldSeason;
        addFreeAgentToState(state, p);
      }
    }
  }
  // 3) Kullanıcı sözleşmeleri
  for (const id of [...user.playerIds, ...user.academyIds]) {
    const p = state.players[id];
    if (!p) continue;
    if (p.loanOwnerId === user.id) continue;
    const owns = !p.loanOwnerId;
    if (owns && p.contractUntil <= oldSeason) {
      user.playerIds = user.playerIds.filter((x) => x !== id);
      user.academyIds = user.academyIds.filter((x) => x !== id);
      p.teamId = null; p.isAcademy = false; p.academyOf = null;
      departures.push(`${p.nickname} (sözleşme sonu)`);
      addNews(state, 'Sözleşme', `${p.nickname} ile sözleşme yenilenmedi`, `${p.name} serbest oyuncu oldu.`, 'bad');
      addHistory(state, 'departure', `${p.nickname} kulüpten ayrıldı`, `Sözleşmesi uzatılmadı; serbest kaldı.`, 'neutral');
      addFreeAgentToState(state, p);
    }
  }
  // 4) Emeklilikler
  for (const p of Object.values(state.players)) {
    if (p.retired) continue;
    const retireChance = p.age >= 36 ? 0.95 : p.age === 35 ? 0.75 : p.age === 34 ? 0.55 : p.age === 33 ? 0.3 : 0;
    if (p.age >= 33 && chance(retireChance)) {
      const wasUser = p.teamId === user.id;
      for (const t of state.teams) {
        t.playerIds = t.playerIds.filter((id) => id !== p.id);
        t.academyIds = t.academyIds.filter((id) => id !== p.id);
      }
      p.teamId = null; p.isAcademy = false; p.academyOf = null; p.loanOwnerId = null; p.loanEndSeason = null; p.retired = true;
      retired.push(`${p.nickname} (${p.name}, ${p.age} yaş)`);
      if (wasUser) {
        if (!state.archivePlayerIds.includes(p.id)) state.archivePlayerIds.push(p.id);
        addHistory(state, 'legend', `Efsane veda: ${p.nickname}`, `${p.name}, ${p.age} yaşında kariyerini noktaladı. Kulübümüzde ${p.careerGames} maç, ${p.careerMVPs} MVP.`, 'epic');
        addNews(state, 'Kariyer', `${p.nickname} emekli oldu`, `Kulübümüzün deneyimli oyuncusu ${p.name} kariyerini sonlandırdı.`, 'neutral');
      }
    }
  }
  // 5) Yaşlanma ve sezon sıfırlama
  for (const p of Object.values(state.players)) {
    if (p.retired) continue;
    p.age += 1;
    p.form = clamp(Math.round(rnd(60, 76)), 40, 90);
    p.fatigue = clamp(rint(10, 24), 0, 60);
    p.morale = clamp(Math.round(62 + rnd(-8, 12)), 35, 90);
    p.injuryWeeks = 0;
    p.seasonStats = { games: 0, kills: 0, deaths: 0, assists: 0, ratingSum: 0, mvps: 0 };
    p.memories = p.memories.filter((m) => m.season >= oldSeason - 2);
    p.value = calcValue(p);
  }
  // 6) Yeni oyuncular
  for (let i = 0; i < 10; i++) {
    const age = rint(17, 21);
    const quality = rint(46, 62);
    const p = createPlayer(state, { role: pick(ROLES), age, quality, potential: clamp(potentialOf(quality, age) + rint(-4, 6), quality + 3, 96), knowledge: rint(12, 24) });
    p.salary = calcSalary(p);
    addFreeAgentToState(state, p);
  }
  // 7) Yeni sezon kurulumu
  state.season = oldSeason + 1;
  state.day = 1;
  state.phase = 'regular';
  state.flags = { prepBonus: 0, bootcampDays: 0, winsStreak: 0, lossesStreak: 0, boardWarnings: state.budget < 0 ? 1 : 0 };
  state.matchSession = null;
  state.pendingMatchId = null;
  state.pendingEvents = [];
  state.scheduledEvents = [];
  state.incomingOffers = [];
  state.cooldowns = {};
  state.sponsors = state.sponsors.filter((s) => s.untilDay > absDay(state));
  for (const t of state.teams) {
    if (!t.isUser) {
      t.transferBudget = Math.max(t.transferBudget, Math.round(t.reputation * t.reputation * 115 + 80000));
      if (t.facilityLevel < 5 && chance(0.22)) t.facilityLevel++;
      if (t.id !== championId && t.id !== worldChampionId && chance(0.35)) t.coachQuality = clamp(t.coachQuality + rint(-3, 4), 40, 93);
      t.coachSalary = Math.round(900 + t.coachQuality * 18);
    }
  }
  user.reputation = clamp(user.reputation + (userResult === 'DÜNYA ŞAMPİYONU' ? 8 : userResult === 'Lig Şampiyonu' ? 5 : userPosition <= 4 ? 2 : userPosition <= 6 ? 0 : -1), 10, 98);
  state.sponsorOffers = [];
  refreshSponsorOffers(state, true);
  refreshStaffMarket(state, true);
  syncUserCoach(state);
  createSeasonSchedule(state);
  createAcademyIntake(state);
  for (const t of state.teams) if (!t.isUser) aiFillRoster(state, t.id);
  ensureUserRoster(state);
  fillLineup(state);
  state.seasonReport = { summary, retired, departures };
  addNews(state, 'Sezon', `Sezon ${state.season} başlıyor`, 'Yeni transfer dönemi açıldı. Kadronuzu güçlendirin, antrenman planınızı yapın ve yeni sezona hazırlanın.', 'epic');
  void DIFFICULTY_SETTINGS;
}
