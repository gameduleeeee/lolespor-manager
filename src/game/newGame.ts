import type { DIFFICULTY, EquipmentKey, FacilityKey, GameState, Player, Role, StaffRole, TacticStyle, Team } from '../types';
import {
  DIFFICULTY_SETTINGS, DOMESTIC_TEAM_IDS, EQUIPMENT_KEYS, ROLES, SPONSOR_POOL, STAFF_ROLES, TEAM_SEEDS,
  WORLD_TEAM_SEEDS, WORLD_TEAM_IDS, formatDate,
} from './data';
import {
  SEASON_LENGTH, absDay, addHistory, addLedger, addNews, addPlayerToState, clamp, createPlayer, ensureRelations,
  fillLineup, pick, refreshSponsorOffers, rint, rnd, round50, round500, uid, getUserTeam, addFreeAgentToState,
} from './core';
import { createSeasonSchedule, makeStaff, refreshStaffMarket, syncUserCoach } from './world';

export interface NewGameConfig {
  teamName: string;
  teamShort: string;
  managerName: string;
  difficulty: DIFFICULTY;
  colors: { primary: string; secondary: string };
  logo: number;
  kit: number;
}

const INITIAL_FACILITIES: Record<FacilityKey, number> = {
  playerRooms: 1, trainingArea: 1, scrimRoom: 1, coachRoom: 1, office: 0, kitchen: 1, dining: 1, lounge: 1,
  gym: 0, entertainment: 0, mediaRoom: 0, psychology: 0, academy: 1,
};
const INITIAL_EQUIPMENT: Record<EquipmentKey, number> = {
  pc: 1, monitor: 1, keyboard: 0, mouse: 0, headset: 0, chair: 1, internet: 1, software: 0,
};

function baseTeam(seed: {
  id: string; name: string; short: string; region: string; colors: { primary: string; secondary: string }; logo: number;
  reputation: number; style: TacticStyle;
}, isUser = false): Team {
  return {
    id: seed.id, name: seed.name, short: seed.short, region: seed.region, isUser, colors: seed.colors, logo: seed.logo,
    kit: 0, reputation: seed.reputation, transferBudget: 0, playerIds: [], academyIds: [], style: seed.style,
    coachName: '', coachQuality: 55, coachSalary: 0, facilityLevel: 1, equipmentLevel: 1, titles: 0, worldTitles: 0,
  };
}

export function newGame(config: NewGameConfig): GameState {
  const diff = DIFFICULTY_SETTINGS[config.difficulty];
  const now = Date.now();
  const state: GameState = {
    version: 1, createdAt: now, day: 1, season: 1, phase: 'regular', difficulty: config.difficulty,
    managerName: config.managerName.trim() || 'Menajer', userTeamId: 'user', teams: [], players: {}, fixtures: [],
    lineup: { TOP: null, JGL: null, MID: null, ADC: null, SUP: null },
    training: { program: 'mechanics', intensity: 'medium', playerIntensity: {} },
    staff: [], staffMarket: [], facilities: { ...INITIAL_FACILITIES }, equipment: { ...INITIAL_EQUIPMENT },
    sponsors: [], sponsorOffers: [], budget: 0, fans: 0, ledger: [], news: [], relations: {}, pendingEvents: [],
    scheduledEvents: [], seenEvents: {}, cooldowns: {}, incomingOffers: [], archivePlayerIds: [], history: [],
    seasonSummaries: [], seasonReport: null, nextId: 1, flags: { prepBonus: 0, bootcampDays: 0, winsStreak: 0, lossesStreak: 0, boardWarnings: 0 },
    shortlist: [], lastTrainingReport: { day: 0, lines: [], gains: [] }, matchSession: null, pendingMatchId: null,
    eventResult: null, eventsSinceMajor: 0,
  };

  const userSeed = {
    id: 'user', name: config.teamName.trim() || 'Yeni Takım', short: (config.teamShort.trim() || 'YNT').toUpperCase().slice(0, 4),
    region: 'TR', colors: config.colors, logo: config.logo, reputation: diff.reputation, style: 'balanced' as TacticStyle,
  };
  const user = baseTeam(userSeed, true);
  user.kit = config.kit;
  user.facilityLevel = 1;
  user.equipmentLevel = 0;
  state.teams.push(user);

  // --- AI takımları ---
  for (const seed of [...TEAM_SEEDS, ...WORLD_TEAM_SEEDS]) {
    const team = baseTeam(seed);
    team.coachName = `${pick(['Ahmet', 'Murat', 'Cem', 'Bora', 'Tolga', 'Bruno', 'Marco', 'Kim', 'Park', 'Daniel', 'Lucas', 'Jonas'])} ${pick(['Yücel', 'Korkmaz', 'Erdem', 'Taş', 'Silva', 'Rossi', 'Lee', 'Choi', 'Berg', 'Moreau', 'Novak', 'Keller'])}`;
    team.coachQuality = clamp(Math.round(team.reputation * 0.78 + 14 + rnd(-3, 4)), 44, 94);
    team.coachSalary = round50(800 + team.coachQuality * 18);
    team.facilityLevel = clamp(Math.floor(team.reputation / 22) + rint(-1, 1), 1, 5);
    team.equipmentLevel = clamp(Math.floor(team.reputation / 25) + rint(0, 1), 1, 4);
    team.transferBudget = round500(team.reputation * team.reputation * 125 + rnd(80000, 200000));
    const target = team.reputation * 0.84 + 12.5;
    const subRole = pick(ROLES);
    ROLES.forEach((role, idx) => {
      const isStar = idx === 2 || (team.reputation >= 74 && rint(0, 3) === 0);
      const quality = clamp(target + (isStar ? rnd(1, 5) : rnd(-4, 3)), 44, 93);
      const age = isStar ? rint(21, 28) : rint(19, 29);
      const p = createPlayer(state, { role, age, quality, teamId: team.id, knowledge: rint(14, 34), contractUntil: state.season + rint(1, 3) });
      addPlayerToState(state, p); team.playerIds.push(p.id);
    });
    for (let i = 0; i < 1; i++) {
      const quality = clamp(target - rnd(5, 9), 42, 84);
      const p = createPlayer(state, { role: subRole, age: rint(18, 23), quality, teamId: team.id, knowledge: rint(16, 34), contractUntil: state.season + rint(2, 3) });
      addPlayerToState(state, p); team.playerIds.push(p.id);
    }
    state.teams.push(team);
  }
  state.fans = Math.round(6000 + diff.reputation * 280 + diff.rosterBonus * 400);

  // --- Kullanıcı kadrosu ---
  const base = 60 + diff.rosterBonus; // kolay 65 · normal 61 · zor 57 · gerçekçi 54
  const starterRoles: Role[] = ['TOP', 'JGL', 'MID', 'ADC', 'SUP'];
  const starterQuality: Record<Role, number> = { TOP: base - 1, JGL: base, MID: base + 1.5, ADC: base + 0.5, SUP: base - 2.5 };
  for (const role of starterRoles) {
    const age = role === 'SUP' || role === 'JGL' ? rint(22, 28) : rint(19, 26);
    const p = createPlayer(state, {
      role, age, quality: starterQuality[role] + rnd(-2, 2.2), teamId: user.id, knowledge: rint(84, 94),
      contractUntil: state.season + rint(1, 3),
    });
    addPlayerToState(state, p); user.playerIds.push(p.id);
  }
  // Yedekler: biri hazır rotasyon oyuncusu, biri ham yetenek
  {
    const p = createPlayer(state, {
      role: 'MID', age: rint(20, 24), quality: base - rnd(3.5, 6), teamId: user.id, knowledge: rint(80, 92),
      contractUntil: state.season + rint(1, 3),
    });
    addPlayerToState(state, p); user.playerIds.push(p.id);
  }
  {
    const role: Role = pick(['JGL', 'ADC', 'SUP']);
    const quality = base - rnd(5, 8);
    const p = createPlayer(state, {
      role, age: rint(17, 19), quality, potential: clamp(Math.round(quality + rnd(14, 24)), quality + 10, 93), teamId: user.id,
      knowledge: rint(78, 90), contractUntil: state.season + rint(2, 3),
    });
    addPlayerToState(state, p); user.playerIds.push(p.id);
  }
  // Akademi: 2 genç yetenek
  const academyRoles: Role[] = ['JGL', 'ADC'];
  academyRoles.forEach((role) => {
    const age = rint(16, 18);
    const quality = clamp(47 + diff.rosterBonus * 0.6 + rnd(-2, 3), 42, 58);
    const p = createPlayer(state, {
      role, age, quality, potential: clamp(Math.round(rnd(73, 82) + rnd(0, 7)), quality + 10, 94), isAcademy: true,
      academyOf: user.id, knowledge: rint(70, 82), salary: Math.max(250, round50(rnd(250, 400))), contractUntil: state.season + 3,
    });
    addPlayerToState(state, p); user.academyIds.push(p.id);
  });

  // --- Personel ---
  const staffSeeds: { role: StaffRole; quality: number }[] = [
    { role: 'HEAD_COACH', quality: 56 + diff.rosterBonus },
    { role: 'ANALYST', quality: 46 + Math.round(diff.rosterBonus / 2) },
    { role: 'SCOUT', quality: 45 + Math.round(diff.rosterBonus / 2) },
  ];
  for (const s of staffSeeds) state.staff.push(makeStaff(state, s.role, s.quality));
  syncUserCoach(state);

  // --- Sponsorlar ---
  state.sponsors = SPONSOR_POOL.slice(0, 2).map((s) => ({
    id: uid(state, 'sp'), name: s.name, type: s.type, weekly: Math.round((s.weekly * diff.sponsorMult) / 50) * 50,
    untilDay: SEASON_LENGTH, description: s.description, signingBonus: 0,
  }));
  refreshSponsorOffers(state, true);

  // --- Bütçe ---
  addLedger(state, 'Kuruluş sermayesi', diff.budget, 'income');

  // --- Takvim, pazar, ilişkiler ---
  createSeasonSchedule(state);
  refreshStaffMarket(state);
  ensureRelations(state);
  // İlk soyunma odası dinamiği: bir çift arasında başlangıç gerginliği
  const main = user.playerIds;
  if (main.length >= 2) state.relations[`${[main[0], main[3]].sort().join('|')}`] = rint(34, 46);
  fillLineup(state);

  // Serbest oyuncu havuzu
  const faCount = 24;
  for (let i = 0; i < faCount; i++) {
    const role = pick(ROLES);
    const young = i < 9;
    const age = young ? rint(17, 21) : rint(22, 32);
    const quality = young ? rint(50, 65) : rint(55, 73) + (i < 3 ? 4 : 0);
    const p = createPlayer(state, {
      role, age, quality, knowledge: rint(14, 42), contractUntil: state.season,
      potential: young ? clamp(Math.round(quality + rnd(8, 22)), quality + 5, 94) : undefined,
    });
    p.salary = round50(p.salary * 1.05);
    addFreeAgentToState(state, p);
  }
  state.nextId += 1;

  addHistory(state, 'founding', `${user.name} kuruldu`, `${state.managerName} yönetiminde küçük bir gaming house'da yeni bir espor organizasyonu doğdu. Hedef: zirve.`, 'epic');
  addNews(state, 'Kulüp', `${user.name} resmen kuruldu!`, `${formatDate(state.day)} — ${state.managerName} liderliğinde yeni bir espor organizasyonu doğdu. Mütevazı bir gaming house, genç bir kadro ve büyük hayallerle yola çıkıyoruz.`, 'epic');
  addNews(state, 'Sezon', 'LEO 2027 sezonu başlıyor', 'Ligde 10 takım mücadele edecek. Normal sezon 18 hafta sürecek; ilk dört takım playofflara, finalistler Dünya Şampiyonası\'na gidecek.', 'neutral');
  void DOMESTIC_TEAM_IDS; void WORLD_TEAM_IDS; void EQUIPMENT_KEYS; void STAFF_ROLES; void absDay; void getUserTeam;
  return state;
}

export function emptyPlayerDummy(): Player | null { return null; }
