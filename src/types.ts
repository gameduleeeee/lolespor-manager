export type Role = 'TOP' | 'JGL' | 'MID' | 'ADC' | 'SUP';
export type AttrKey =
  | 'mechanics' | 'macro' | 'micro' | 'mapControl' | 'teamfight'
  | 'laning' | 'decision' | 'championPool' | 'communication' | 'clutch';
export type PersonalityKey =
  | 'discipline' | 'motivation' | 'ambition' | 'ego' | 'loyalty'
  | 'professionalism' | 'leadership' | 'teamwork' | 'stressTolerance' | 'adaptability';
export type Attributes = Record<AttrKey, number>;
export type Personality = Record<PersonalityKey, number>;
export type DIFFICULTY = 'easy' | 'normal' | 'hard' | 'realistic';
export type CAREER_GOAL = 'worlds' | 'starter' | 'money' | 'loyal' | 'growth' | 'legend';
export type TacticStyle =
  | 'aggressive' | 'scaling' | 'teamfight' | 'splitpush'
  | 'objective' | 'pick' | 'rotation' | 'balanced';
export type TrainingProgram =
  | 'mechanics' | 'macro' | 'teamfight' | 'champion' | 'laning' | 'draft' | 'scrim' | 'mental';
export type Intensity = 'rest' | 'low' | 'medium' | 'high';
export type StaffRole =
  | 'HEAD_COACH' | 'ASSISTANT' | 'ANALYST' | 'SCOUT' | 'PSYCHOLOGIST'
  | 'PHYSIO' | 'MANAGER' | 'FINANCE' | 'MEDIA';
export type FacilityKey =
  | 'playerRooms' | 'trainingArea' | 'scrimRoom' | 'coachRoom' | 'office' | 'kitchen'
  | 'dining' | 'lounge' | 'gym' | 'entertainment' | 'mediaRoom' | 'psychology' | 'academy';
export type EquipmentKey =
  | 'pc' | 'monitor' | 'keyboard' | 'mouse' | 'headset' | 'chair' | 'internet' | 'software';
export type FixtureStage = 'regular' | 'semi' | 'final' | 'worlds-qf' | 'worlds-sf' | 'worlds-final';
export type Tone = 'good' | 'bad' | 'neutral' | 'epic';

export interface Memory {
  id: string;
  day: number;
  season: number;
  text: string;
  trustDelta: number;
  kind: string;
}

export interface SeasonStats {
  games: number;
  kills: number;
  deaths: number;
  assists: number;
  ratingSum: number;
  mvps: number;
}

export interface Player {
  id: string;
  name: string;
  nickname: string;
  role: Role;
  age: number;
  nationality: string;
  teamId: string | null;
  isAcademy: boolean;
  academyOf: string | null;
  attrs: Attributes;
  personality: Personality;
  potential: number;
  knowledge: number;
  form: number;
  morale: number;
  fatigue: number;
  trust: number;
  salary: number;
  contractUntil: number;
  value: number;
  popularity: number;
  experience: number;
  careerGoal: CAREER_GOAL;
  previousTeams: string[];
  trophies: string[];
  memories: Memory[];
  injuryWeeks: number;
  loanOwnerId: string | null;
  loanEndSeason: number | null;
  retired: boolean;
  seasonStats: SeasonStats;
  careerGames: number;
  careerMVPs: number;
}

export interface Team {
  id: string;
  name: string;
  short: string;
  region: string;
  isUser: boolean;
  colors: { primary: string; secondary: string };
  logo: number;
  kit: number;
  reputation: number;
  transferBudget: number;
  playerIds: string[];
  academyIds: string[];
  style: TacticStyle;
  coachName: string;
  coachQuality: number;
  coachSalary: number;
  facilityLevel: number;
  equipmentLevel: number;
  titles: number;
  worldTitles: number;
}

export interface PlayerGameStat {
  kills: number;
  deaths: number;
  assists: number;
  rating: number;
  mvp: boolean;
}

export interface TimelineEvent {
  minute: number;
  type: 'blood' | 'dragon' | 'baron' | 'tower' | 'ace' | 'end';
  side: 'home' | 'away';
  text: string;
}

export interface GameResult {
  homeId: string;
  awayId: string;
  winnerId: string;
  kills: [number, number];
  gold: [number, number];
  towers: [number, number];
  dragons: [number, number];
  barons: [number, number];
  duration: number;
  playerStats: Record<string, PlayerGameStat>;
  timeline: TimelineEvent[];
  mvpPlayerId: string;
}

export interface Fixture {
  id: string;
  season: number;
  round: number;
  day: number;
  homeId: string;
  awayId: string;
  format: 1 | 3 | 5;
  stage: FixtureStage;
  played: boolean;
  games: GameResult[];
  label: string;
}

export interface Champion {
  id: string;
  name: string;
  role: Role;
  rating: number;
  tags: string[];
}

export interface DraftAction {
  side: 'user' | 'ai';
  type: 'ban' | 'pick';
}

export interface DraftBan {
  side: 'user' | 'ai';
  champId: string;
}

export interface DraftPick {
  side: 'user' | 'ai';
  champId: string;
  role: Role;
}

export interface DraftState {
  order: DraftAction[];
  step: number;
  bans: DraftBan[];
  picks: DraftPick[];
  userSide: 'home' | 'away';
  homeId: string;
  awayId: string;
  complete: boolean;
}

export interface MatchSummary {
  winnerId: string;
  loserId: string;
  score: [number, number];
  mvpPlayerId: string;
  mvpName: string;
  userWon: boolean;
  analysis: string[];
  prize: number;
}

export interface MatchSession {
  fixtureId: string;
  stage: 'draft' | 'playing' | 'result';
  draft: DraftState | null;
  draftModifier: { home: number; away: number; notes: string[] };
  games: GameResult[];
  wins: [number, number];
  tacticOverride: TacticStyle | null;
  summary: MatchSummary | null;
}

export interface Staff {
  id: string;
  name: string;
  role: StaffRole;
  quality: number;
  salary: number;
  specialty: string;
  age: number;
}

export interface SponsorDeal {
  id: string;
  name: string;
  type: string;
  weekly: number;
  untilDay: number;
  description: string;
  signingBonus: number;
}

export interface SponsorOffer {
  id: string;
  name: string;
  type: string;
  weekly: number;
  seasons: number;
  description: string;
  minReputation: number;
  signingBonus: number;
}

export interface LedgerEntry {
  id: string;
  day: number;
  label: string;
  amount: number;
  category: string;
}

export interface NewsItem {
  id: string;
  day: number;
  season: number;
  category: string;
  title: string;
  body: string;
  tone: Tone;
}

export interface HistoryEvent {
  id: string;
  season: number;
  day: number;
  type: string;
  title: string;
  body: string;
  tone: Tone;
}

export interface EventInstance {
  id: string;
  templateId: string;
  playerId?: string;
  otherPlayerId?: string;
  rivalTeamId?: string;
  createdDay: number;
  meta?: Record<string, string | number>;
}

export interface ScheduledEvent {
  id: string;
  templateId: string;
  triggerDay: number;
  playerId?: string;
  otherPlayerId?: string;
  rivalTeamId?: string;
  meta?: Record<string, string | number>;
}

export interface EventResult {
  title: string;
  text: string;
  effects: string[];
  tone: Tone;
  eventTitle: string;
}

export interface IncomingOffer {
  id: string;
  playerId: string;
  fromTeamId: string;
  fee: number;
  type: 'buy' | 'loan';
  expiresDay: number;
}

export interface TrainingPlan {
  program: TrainingProgram;
  intensity: Intensity;
  playerIntensity: Record<string, Intensity>;
}

export interface Award {
  key: string;
  label: string;
  playerId?: string;
  playerName: string;
  teamId?: string;
  teamName: string;
  value: string;
  note: string;
}

export interface SeasonSummary {
  season: number;
  leagueChampionId: string;
  worldChampionId: string;
  userPosition: number;
  userResult: string;
  awards: Award[];
  allPro: { role: Role; playerId: string; playerName: string; teamName: string; rating: number }[];
  budgetEnd: number;
  note: string;
}

export interface SeasonReport {
  summary: SeasonSummary;
  retired: string[];
  departures: string[];
}

export interface GameState {
  version: number;
  createdAt: number;
  day: number;
  season: number;
  phase: 'regular' | 'playoffs' | 'worlds';
  difficulty: DIFFICULTY;
  managerName: string;
  userTeamId: string;
  teams: Team[];
  players: Record<string, Player>;
  fixtures: Fixture[];
  lineup: Record<Role, string | null>;
  training: TrainingPlan;
  staff: Staff[];
  staffMarket: Staff[];
  facilities: Record<FacilityKey, number>;
  equipment: Record<EquipmentKey, number>;
  sponsors: SponsorDeal[];
  sponsorOffers: SponsorOffer[];
  budget: number;
  fans: number;
  ledger: LedgerEntry[];
  news: NewsItem[];
  relations: Record<string, number>;
  pendingEvents: EventInstance[];
  scheduledEvents: ScheduledEvent[];
  seenEvents: Record<string, number>;
  cooldowns: Record<string, number>;
  incomingOffers: IncomingOffer[];
  archivePlayerIds: string[];
  history: HistoryEvent[];
  seasonSummaries: SeasonSummary[];
  seasonReport: SeasonReport | null;
  nextId: number;
  flags: {
    prepBonus: number;
    bootcampDays: number;
    winsStreak: number;
    lossesStreak: number;
    boardWarnings: number;
  };
  shortlist: string[];
  lastTrainingReport: { day: number; lines: string[]; gains: { playerId: string; text: string }[] };
  matchSession: MatchSession | null;
  pendingMatchId: string | null;
  eventResult: EventResult | null;
  eventsSinceMajor: number;
}
