import type {
  AttrKey, DIFFICULTY, EquipmentKey, FacilityKey, PersonalityKey, Role, StaffRole,
  TacticStyle, TrainingProgram, Champion, CAREER_GOAL, Intensity, Champion as Champ, SponsorOffer,
} from '../types';

export const GAME_TITLE = 'RIFT DYNASTY';
export const GAME_SUBTITLE = 'ESPORTS MANAGER';
export const SEASON_START_YEAR = 2027;
export const START_DATE_UTC = Date.UTC(2027, 0, 4);
export const LEAGUE_NAME = 'LEO — Lunar Esports Orbit';
export const LEAGUE_REGION = 'Avrupa & MENA';
export const REGULAR_START_DAY = 7;
export const ROUNDS = 18;
export const REGULAR_LAST_DAY = REGULAR_START_DAY + (ROUNDS - 1) * 7;
export const SEMI_DAY = 133;
export const FINAL_DAY = 138;
export const WORLDS_QF_DAY = 145;
export const WORLDS_SF_DAY = 150;
export const WORLDS_FINAL_DAY = 155;
export const SEASON_ROLLOVER_DAY = 162;
export const TRANSFER_WINDOWS = [
  { start: 1, end: 10, name: 'Sezon Öncesi Penceresi' },
  { start: 56, end: 70, name: 'Sezon Ortası Penceresi' },
];

export const MONTHS_TR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export const DAYS_TR = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

export function dayToDate(day: number): Date {
  return new Date(START_DATE_UTC + (day - 1) * 86400000);
}
export function formatDate(day: number): string {
  const d = dayToDate(day);
  return `${d.getUTCDate()} ${MONTHS_TR[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
export function formatShortDate(day: number): string {
  const d = dayToDate(day);
  return `${d.getUTCDate()} ${MONTHS_TR[d.getUTCMonth()].slice(0, 3)}`;
}
export function formatDayName(day: number): string {
  return DAYS_TR[dayToDate(day).getUTCDay()];
}
export function isTransferWindow(day: number): boolean {
  return TRANSFER_WINDOWS.some((w) => day >= w.start && day <= w.end);
}
export function money(n: number, compact = false): string {
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(Math.round(n));
  if (compact && abs >= 1000000) return `${sign}$${(abs / 1000000).toFixed(abs >= 10000000 ? 1 : 2)}M`;
  if (compact && abs >= 1000) return `${sign}$${(abs / 1000).toFixed(abs >= 100000 ? 0 : 1)}K`;
  return `${sign}$${abs.toLocaleString('en-US')}`;
}

export const ROLES: Role[] = ['TOP', 'JGL', 'MID', 'ADC', 'SUP'];
export const ROLE_LABEL: Record<Role, string> = { TOP: 'Üst Koridor', JGL: 'Orman', MID: 'Orta Koridor', ADC: 'Nişancı', SUP: 'Destek' };
export const ROLE_SHORT: Record<Role, string> = { TOP: 'TOP', JGL: 'JGL', MID: 'MID', ADC: 'ADC', SUP: 'SUP' };
export const ROLE_DESC: Record<Role, string> = {
  TOP: 'Yan koridorda alan kazanır, split push ve ön saf savaşını yönetir.',
  JGL: 'Haritayı okur, erken baskı ve hedef kontrolü kurar.',
  MID: 'Oyunun temposunu belirler, roam ve takım savaşının merkezidir.',
  ADC: 'Geç oyunda hasarın ana kaynağıdır; konumlanma ve mekanik ister.',
  SUP: 'Görüş, iletişim ve nişancıyı koruma sorumluluğunu taşır.',
};

export const ATTR_KEYS: AttrKey[] = ['mechanics', 'macro', 'micro', 'mapControl', 'teamfight', 'laning', 'decision', 'championPool', 'communication', 'clutch'];
export const ATTR_LABEL: Record<AttrKey, string> = {
  mechanics: 'Mekanik', macro: 'Makro Oyun', micro: 'Mikro Oyun', mapControl: 'Harita Kontrolü',
  teamfight: 'Takım Savaşı', laning: 'Koridor Aşaması', decision: 'Karar Verme',
  championPool: 'Şampiyon Havuzu', communication: 'İletişim', clutch: 'Baskı Altında Performans',
};
export const ATTR_SHORT: Record<AttrKey, string> = {
  mechanics: 'MEK', macro: 'MAK', micro: 'MİK', mapControl: 'HAR', teamfight: 'SAV',
  laning: 'KOR', decision: 'KAR', championPool: 'HAV', communication: 'İLE', clutch: 'BAS',
};
export const ATTR_DESC: Record<AttrKey, string> = {
  mechanics: 'Bireysel yetenek ve şampiyon kontrolü.', macro: 'Harita genelinde oyun planı ve tempoyu okuma.',
  micro: 'Küçük çaplı çatışmalarda konumlanma ve hasar değişimi.', mapControl: 'Görüş ve hedef bölgesi kontrolü.',
  teamfight: '5v5 savaşlarda uyum ve hedef seçimi.', laning: 'Koridor aşamasında baskı, farm ve takas.',
  decision: 'Riskli anlarda doğru kararı bulma.', championPool: 'Farklı şampiyon ve kompozisyonları oynayabilme.',
  communication: 'Çağrı yapma, dinleme ve bilgi paylaşma.', clutch: 'Yüksek baskı altında performansı koruma.',
};

export const PERSONALITY_KEYS: PersonalityKey[] = ['discipline', 'motivation', 'ambition', 'ego', 'loyalty', 'professionalism', 'leadership', 'teamwork', 'stressTolerance', 'adaptability'];
export const PERSONALITY_LABEL: Record<PersonalityKey, string> = {
  discipline: 'Disiplin', motivation: 'Motivasyon', ambition: 'Hırs', ego: 'Ego', loyalty: 'Sadakat', professionalism: 'Profesyonellik',
  leadership: 'Liderlik', teamwork: 'Takım Çalışması', stressTolerance: 'Stres Toleransı', adaptability: 'Adaptasyon',
};
export const PERSONALITY_SHORT: Record<PersonalityKey, string> = {
  discipline: 'DİS', motivation: 'MOT', ambition: 'HIR', ego: 'EGO', loyalty: 'SAD', professionalism: 'PRO',
  leadership: 'LİD', teamwork: 'TAK', stressTolerance: 'STR', adaptability: 'ADA',
};

export const ROLE_WEIGHTS: Record<Role, Partial<Record<AttrKey, number>>> = {
  TOP: { laning: 0.2, mechanics: 0.17, macro: 0.13, teamfight: 0.15, mapControl: 0.08, decision: 0.11, clutch: 0.08, championPool: 0.04, micro: 0.04 },
  JGL: { macro: 0.2, mapControl: 0.16, decision: 0.15, mechanics: 0.13, teamfight: 0.1, laning: 0.06, clutch: 0.08, communication: 0.06, championPool: 0.06 },
  MID: { mechanics: 0.17, laning: 0.14, micro: 0.14, macro: 0.13, teamfight: 0.11, decision: 0.1, clutch: 0.08, mapControl: 0.05, championPool: 0.05, communication: 0.03 },
  ADC: { mechanics: 0.2, micro: 0.18, laning: 0.14, teamfight: 0.13, decision: 0.1, clutch: 0.1, macro: 0.07, mapControl: 0.04, championPool: 0.04 },
  SUP: { mapControl: 0.18, communication: 0.18, decision: 0.15, teamfight: 0.13, laning: 0.1, macro: 0.1, clutch: 0.07, mechanics: 0.05, championPool: 0.04 },
};

export const DIFFICULTY_SETTINGS: Record<DIFFICULTY, {
  label: string; desc: string; budget: number; reputation: number; rosterBonus: number; aiMult: number;
  sponsorMult: number; boardPatience: number; accent: string;
}> = {
  easy: { label: 'Kolay', desc: 'Rahat bütçe, güçlü başlangıç kadrosu ve sabırlı bir yönetim. Öğrenmek için ideal.', budget: 620000, reputation: 38, rosterBonus: 5, aiMult: 0.93, sponsorMult: 1.2, boardPatience: 4, accent: '#34d399' },
  normal: { label: 'Normal', desc: 'Dengeli bütçe ve orta seviye kadro. Hataların bedeli vardır ama telafi edilebilir.', budget: 420000, reputation: 30, rosterBonus: 1, aiMult: 1.0, sponsorMult: 1.0, boardPatience: 3, accent: '#38bdf8' },
  hard: { label: 'Zor', desc: 'Dar bütçe, mütevazı kadro ve sabırsız yönetim. Her transfer risklidir.', budget: 260000, reputation: 23, rosterBonus: -3, aiMult: 1.045, sponsorMult: 0.9, boardPatience: 2, accent: '#a78bfa' },
  realistic: { label: 'Gerçekçi', desc: 'Küçük bir organizasyonun gerçek koşulları: düşük bütçe, zayıf kadro, acımasız piyasa.', budget: 150000, reputation: 17, rosterBonus: -6, aiMult: 1.075, sponsorMult: 0.82, boardPatience: 1, accent: '#fb7185' },
};

export const CAREER_GOALS: Record<CAREER_GOAL, string> = {
  worlds: 'Dünya şampiyonu olmak', starter: 'Her maçta ilk beşte başlamak', money: 'Kariyerinin en yüksek gelirini elde etmek',
  loyal: 'Bir takımda efsane olmak', growth: 'Her sezon gelişimini sürdürmek', legend: 'Tarihe geçen bir yıldız olmak',
};

export const TACTIC_STYLES: {
  id: TacticStyle; name: string; tr: string; desc: string; tags: string[]; counters: string; weakTo: string;
}[] = [
  { id: 'aggressive', name: 'Aggressive Early Game', tr: 'Erken Baskı', desc: 'İlk dakikalardan itibaren orman baskısı ve erken kulelerle rakibi boğar.', tags: ['early', 'tempo', 'pick'], counters: 'Geç oyuna yaslanan takımlar', weakTo: 'Takım savaşı odaklı kompozisyonlar' },
  { id: 'scaling', name: 'Defensive Scaling', tr: 'Savunmacı Ölçekleme', desc: 'Erken kayıpları sınırlar, görüş kurar ve geç oyun gücüyle oyunu çevirir.', tags: ['scaling', 'teamfight', 'objective'], counters: 'Takım savaşı ve geç oyun planları', weakTo: 'Erken baskı ve hızlı döngüler' },
  { id: 'teamfight', name: 'Teamfight Oriented', tr: 'Takım Savaşı Odaklı', desc: 'Baron ve ejder çevresinde 5v5 savaşlara zorlar, kompozisyon uyumuna güvenir.', tags: ['teamfight', 'scaling', 'objective'], counters: 'Seçim (pick) kompozisyonları', weakTo: 'Bölünmüş baskı (split push)' },
  { id: 'splitpush', name: 'Split Push', tr: 'Bölünmüş Baskı', desc: 'Yan koridorda baskı kurar, rakip takımı böler ve kule avantajı biriktirir.', tags: ['splitpush', 'scaling', 'tempo'], counters: 'Takım savaşına hazırlanan ekipler', weakTo: 'Hızlı döngü ve erken baskı' },
  { id: 'objective', name: 'Objective Control', tr: 'Hedef Kontrolü', desc: 'Ejder, Baron ve kule çevresinde görüş kurar; kaynakları rakibe bırakmaz.', tags: ['objective', 'tempo', 'scaling'], counters: 'Ölçeklenen takımlar', weakTo: 'Bölünmüş baskı ve ani seçimler' },
  { id: 'pick', name: 'Pick Composition', tr: 'Seçim Kompozisyonu', desc: 'Görüş tuzağıyla tek hedef yakalar, sayı avantajını hedefe çevirir.', tags: ['pick', 'early', 'tempo'], counters: 'Ölçeklenen ve yavaş dönen takımlar', weakTo: 'Takım savaşı kompozisyonları' },
  { id: 'rotation', name: 'Fast Rotation', tr: 'Hızlı Döngü', desc: 'Koridorları hızla değiştirir, dalga yönetimiyle tempo ve altın farkı yaratır.', tags: ['tempo', 'objective', 'splitpush'], counters: 'Ağır hareket eden takımlar', weakTo: 'Seçim kompozisyonları' },
  { id: 'balanced', name: 'Balanced Playstyle', tr: 'Dengeli Oyun', desc: 'Rakibin zayıflığına göre esneyen, risksiz ve istikrarlı bir oyun planı.', tags: ['objective', 'teamfight', 'tempo'], counters: 'Tek yönlü takımlar', weakTo: 'Ustalaşmış rakipler' },
];

// [user style][opponent style] taktik avantajı (yaklaşık -0.04 .. +0.04)
export const STYLE_MATRIX: Record<TacticStyle, Record<TacticStyle, number>> = {
  aggressive: { aggressive: 0, scaling: 0.04, teamfight: -0.03, splitpush: 0.02, objective: -0.01, pick: 0.01, rotation: 0.01, balanced: 0.015 },
  scaling: { aggressive: -0.04, scaling: 0, teamfight: 0.03, splitpush: 0.01, objective: -0.02, pick: -0.01, rotation: -0.015, balanced: 0 },
  teamfight: { aggressive: 0.03, scaling: -0.03, teamfight: 0, splitpush: -0.03, objective: 0.01, pick: 0.04, rotation: 0.01, balanced: 0.01 },
  splitpush: { aggressive: -0.02, scaling: 0.01, teamfight: 0.03, splitpush: 0, objective: 0.02, pick: -0.01, rotation: -0.03, balanced: 0 },
  objective: { aggressive: 0.01, scaling: 0.02, teamfight: -0.01, splitpush: -0.02, objective: 0, pick: 0.02, rotation: 0.01, balanced: 0 },
  pick: { aggressive: -0.01, scaling: 0.01, teamfight: -0.04, splitpush: 0.01, objective: -0.02, pick: 0, rotation: 0.03, balanced: 0.01 },
  rotation: { aggressive: -0.01, scaling: 0.015, teamfight: 0.01, splitpush: 0.03, objective: -0.01, pick: -0.03, rotation: 0, balanced: 0.005 },
  balanced: { aggressive: -0.015, scaling: 0, teamfight: -0.01, splitpush: 0, objective: 0, pick: -0.01, rotation: -0.005, balanced: 0 },
};

export const CHAMPIONS: Champion[] = [
  { id: 'aatrox', name: 'Aatrox', role: 'TOP', rating: 80, tags: ['teamfight', 'early', 'splitpush'] },
  { id: 'darius', name: 'Darius', role: 'TOP', rating: 77, tags: ['early', 'splitpush', 'teamfight'] },
  { id: 'gnar', name: 'Gnar', role: 'TOP', rating: 81, tags: ['teamfight', 'splitpush', 'objective'] },
  { id: 'jax', name: 'Jax', role: 'TOP', rating: 82, tags: ['splitpush', 'scaling', 'early'] },
  { id: 'ksante', name: "K'Sante", role: 'TOP', rating: 79, tags: ['teamfight', 'scaling', 'objective'] },
  { id: 'renekton', name: 'Renekton', role: 'TOP', rating: 80, tags: ['early', 'tempo', 'splitpush'] },
  { id: 'ornn', name: 'Ornn', role: 'TOP', rating: 80, tags: ['teamfight', 'scaling', 'objective'] },
  { id: 'fiora', name: 'Fiora', role: 'TOP', rating: 79, tags: ['splitpush', 'scaling', 'pick'] },
  { id: 'lee', name: 'Lee Sin', role: 'JGL', rating: 83, tags: ['early', 'tempo', 'pick'] },
  { id: 'vi', name: 'Vi', role: 'JGL', rating: 80, tags: ['early', 'pick', 'teamfight'] },
  { id: 'sejuani', name: 'Sejuani', role: 'JGL', rating: 80, tags: ['teamfight', 'objective', 'scaling'] },
  { id: 'jarvan', name: 'Jarvan IV', role: 'JGL', rating: 79, tags: ['early', 'teamfight', 'tempo'] },
  { id: 'viego', name: 'Viego', role: 'JGL', rating: 82, tags: ['teamfight', 'scaling', 'pick'] },
  { id: 'wukong', name: 'Wukong', role: 'JGL', rating: 80, tags: ['teamfight', 'early', 'objective'] },
  { id: 'nocturne', name: 'Nocturne', role: 'JGL', rating: 79, tags: ['pick', 'tempo', 'early'] },
  { id: 'lillia', name: 'Lillia', role: 'JGL', rating: 80, tags: ['scaling', 'teamfight', 'objective'] },
  { id: 'ahri', name: 'Ahri', role: 'MID', rating: 82, tags: ['pick', 'tempo', 'teamfight'] },
  { id: 'azir', name: 'Azir', role: 'MID', rating: 84, tags: ['scaling', 'teamfight', 'objective'] },
  { id: 'orianna', name: 'Orianna', role: 'MID', rating: 83, tags: ['teamfight', 'objective', 'scaling'] },
  { id: 'syndra', name: 'Syndra', role: 'MID', rating: 82, tags: ['early', 'pick', 'teamfight'] },
  { id: 'sylas', name: 'Sylas', role: 'MID', rating: 82, tags: ['pick', 'teamfight', 'tempo'] },
  { id: 'akali', name: 'Akali', role: 'MID', rating: 81, tags: ['pick', 'splitpush', 'tempo'] },
  { id: 'ryze', name: 'Ryze', role: 'MID', rating: 78, tags: ['scaling', 'splitpush', 'rotation' as never] },
  { id: 'yone', name: 'Yone', role: 'MID', rating: 81, tags: ['teamfight', 'scaling', 'splitpush'] },
  { id: 'jinx', name: 'Jinx', role: 'ADC', rating: 83, tags: ['scaling', 'teamfight', 'objective'] },
  { id: 'kaisa', name: "Kai'Sa", role: 'ADC', rating: 84, tags: ['scaling', 'teamfight', 'pick'] },
  { id: 'aphelios', name: 'Aphelios', role: 'ADC', rating: 82, tags: ['teamfight', 'scaling', 'objective'] },
  { id: 'varus', name: 'Varus', role: 'ADC', rating: 81, tags: ['objective', 'pick', 'teamfight'] },
  { id: 'ezreal', name: 'Ezreal', role: 'ADC', rating: 81, tags: ['scaling', 'tempo', 'objective'] },
  { id: 'xayah', name: 'Xayah', role: 'ADC', rating: 82, tags: ['teamfight', 'scaling', 'early'] },
  { id: 'ashe', name: 'Ashe', role: 'ADC', rating: 79, tags: ['pick', 'objective', 'early'] },
  { id: 'zeri', name: 'Zeri', role: 'ADC', rating: 81, tags: ['scaling', 'tempo', 'teamfight'] },
  { id: 'nautilus', name: 'Nautilus', role: 'SUP', rating: 82, tags: ['pick', 'early', 'teamfight'] },
  { id: 'lulu', name: 'Lulu', role: 'SUP', rating: 80, tags: ['scaling', 'teamfight', 'objective'] },
  { id: 'rakan', name: 'Rakan', role: 'SUP', rating: 83, tags: ['teamfight', 'tempo', 'pick'] },
  { id: 'leona', name: 'Leona', role: 'SUP', rating: 81, tags: ['early', 'pick', 'teamfight'] },
  { id: 'thresh', name: 'Thresh', role: 'SUP', rating: 83, tags: ['pick', 'tempo', 'teamfight'] },
  { id: 'renata', name: 'Renata Glasc', role: 'SUP', rating: 80, tags: ['teamfight', 'scaling', 'objective'] },
  { id: 'braum', name: 'Braum', role: 'SUP', rating: 79, tags: ['scaling', 'teamfight', 'objective'] },
  { id: 'karma', name: 'Karma', role: 'SUP', rating: 80, tags: ['early', 'tempo', 'objective'] },
];
// 'rotation' etiketi şampiyon eşleşmesinde tempo olarak kullanılır.

export const TRAINING_PROGRAMS: {
  id: TrainingProgram; name: string; desc: string; attrs: AttrKey[]; fatigue: number; color: string;
}[] = [
  { id: 'mechanics', name: 'Mekanik Çalışma', desc: 'Bireysel şampiyon kontrolü ve refleks gelişimi.', attrs: ['mechanics', 'micro'], fatigue: 1.0, color: '#38bdf8' },
  { id: 'macro', name: 'Makro Oyun', desc: 'Harita okuma, dalga yönetimi ve hedef planlaması.', attrs: ['macro', 'decision', 'mapControl'], fatigue: 0.9, color: '#a78bfa' },
  { id: 'teamfight', name: 'Takım Savaşları', desc: '5v5 kompozisyon uyumu ve hedef seçimi.', attrs: ['teamfight', 'communication', 'clutch'], fatigue: 1.1, color: '#fb7185' },
  { id: 'champion', name: 'Şampiyon Uzmanlığı', desc: 'Şampiyon havuzunu genişletir ve ustalığı artırır.', attrs: ['championPool', 'mechanics'], fatigue: 0.9, color: '#fbbf24' },
  { id: 'laning', name: 'Koridor Antrenmanı', desc: 'Farm, takas ve 1v1/2v2 koridor baskısı.', attrs: ['laning', 'micro'], fatigue: 1.0, color: '#34d399' },
  { id: 'draft', name: 'Draft Çalışması', desc: 'Ban/pick senaryoları ve rakip kompozisyon analizi.', attrs: ['championPool', 'decision', 'communication'], fatigue: 0.6, color: '#c084fc' },
  { id: 'scrim', name: 'Scrim', desc: 'Gerçek maç temposunda antrenman; takım uyumunu artırır.', attrs: ['macro', 'teamfight', 'mapControl', 'laning'], fatigue: 1.8, color: '#f97316' },
  { id: 'mental', name: 'Mental Hazırlık', desc: 'Stres yönetimi, odak ve baskı altında soğukkanlılık.', attrs: ['clutch', 'communication'], fatigue: 0.4, color: '#22d3ee' },
];

export const INTENSITY_META: Record<Intensity, { label: string; desc: string; gain: number; fatigue: number }> = {
  rest: { label: 'Dinlenme', desc: 'Gelişim yok; yorgunluk ciddi azalır, moral toparlanır.', gain: 0, fatigue: -12 },
  low: { label: 'Hafif', desc: 'Düşük gelişim, düşük yorgunluk.', gain: 0.62, fatigue: 1 },
  medium: { label: 'Normal', desc: 'Dengeli gelişim ve yorgunluk.', gain: 1, fatigue: 5 },
  high: { label: 'Yoğun', desc: 'Hızlı gelişim; yorgunluk ve sakatlanma riski artar.', gain: 1.38, fatigue: 10 },
};

export const FACILITY_META: Record<FacilityKey, { name: string; desc: string; effect: (lvl: number) => string; baseCost: number; icon: string }> = {
  playerRooms: { name: 'Oyuncu Odaları', desc: 'Konforlu odalar dinlenmeyi ve uyku kalitesini artırır.', effect: (l) => `Günlük yorgunluk azalması +%${l * 8}`, baseCost: 16000, icon: 'bed' },
  trainingArea: { name: 'Profesyonel Antrenman Alanı', desc: 'Yüksek yenileme hızlı bilgisayarlar ve düşük gecikmeli ağ.', effect: (l) => `Antrenman verimliliği +%${l * 10}`, baseCost: 24000, icon: 'monitor' },
  scrimRoom: { name: 'Scrim Odası', desc: 'Sessiz, izole scrim alanı; draft ve maç hazırlığını güçlendirir.', effect: (l) => `Scrim verimi +%${l * 9} · draft hazırlığı +${l * 2}`, baseCost: 20000, icon: 'swords' },
  coachRoom: { name: 'Koç Odası', desc: 'Analiz ekranları ve taktik tahtası; koçların etkisini artırır.', effect: (l) => `Koç etkisi +%${l * 7} · draft zekâsı +${l * 2}`, baseCost: 15000, icon: 'clipboard' },
  office: { name: 'Yönetici Ofisi', desc: 'Profesyonel yönetim alanı; sponsor görüşmelerini iyileştirir.', effect: (l) => `Sponsor geliri +%${l * 8} · ek sponsor teklifi şansı`, baseCost: 18000, icon: 'briefcase' },
  kitchen: { name: 'Mutfak', desc: 'Dengeli beslenme enerjiyi ve toparlanmayı destekler.', effect: (l) => `Yorgunluk azalması +%${l * 7} · moral +${l * 0.3}/gün`, baseCost: 9000, icon: 'utensils' },
  dining: { name: 'Yemek Salonu', desc: 'Birlikte yemek yemek takım bağlarını güçlendirir.', effect: (l) => `Moral +${l * 0.5}/gün · takım ilişkileri +%${l * 5}`, baseCost: 11000, icon: 'coffee' },
  lounge: { name: 'Dinlenme Odası', desc: 'Rahat koltuklar ve sessiz alan; zihinsel toparlanma sağlar.', effect: (l) => `Yorgunluk azalması +${l * 2}/gün · stres azalır`, baseCost: 10000, icon: 'sofa' },
  gym: { name: 'Spor Salonu', desc: 'Düzenli egzersiz kondisyonu ve stres yönetimini geliştirir.', effect: (l) => `Kondisyon +%${l * 6} · yorgunluk azalması +${l}`, baseCost: 14000, icon: 'dumbbell' },
  entertainment: { name: 'Eğlence Odası', desc: 'Oyun konsolları ve ortak aktiviteler moral ile arkadaşlığı artırır.', effect: (l) => `Moral +${l * 0.7}/gün · ilişkiler +%${l * 7}`, baseCost: 12000, icon: 'gamepad' },
  mediaRoom: { name: 'Medya Odası', desc: 'İçerik üretimi ve yayıncılık organizasyonun popülerliğini büyütür.', effect: (l) => `Popülerlik +${l * 0.5}/hafta · ek gelir`, baseCost: 17000, icon: 'video' },
  psychology: { name: 'Psikolojik Destek Odası', desc: 'Sakin, özel bir alan; psikolog seansları için uygun ortam.', effect: (l) => `Psikolog etkisi +%${l * 12} · moral toparlanması +${l * 0.4}/gün`, baseCost: 16000, icon: 'brain' },
  academy: { name: 'Akademi Tesisi', desc: 'Genç oyuncuların geliştiği altyapı alanı ve koçluk ekibi.', effect: (l) => `Akademi gelişimi +%${l * 12} · genç keşif kalitesi +${l * 4}`, baseCost: 22000, icon: 'graduation' },
};

export const EQUIPMENT_META: Record<EquipmentKey, { name: string; desc: string; icon: string; costs: number[]; effect: (t: number) => string }> = {
  pc: { name: 'Gaming PC', desc: 'Yüksek kare hızı düşük gecikme sağlar.', icon: 'cpu', costs: [3000, 6500, 12000, 21000], effect: (t) => `Antrenman +%${t * 3} · memnuniyet +${t * 2}` },
  monitor: { name: 'Monitör', desc: 'Yüksek yenileme hızı tepki süresini kısaltır.', icon: 'monitor', costs: [1200, 2800, 5200, 9500], effect: (t) => `Mekanik gelişimi +%${t * 2.5}` },
  keyboard: { name: 'Klavye', desc: 'Hassas ve güvenilir tuş basımı.', icon: 'keyboard', costs: [400, 900, 1800, 3400], effect: (t) => `Mikro gelişimi +%${t * 2}` },
  mouse: { name: 'Mouse', desc: 'Hafif, düşük gecikmeli fare.', icon: 'mouse', costs: [350, 800, 1600, 3000], effect: (t) => `Mekanik gelişimi +%${t * 2}` },
  headset: { name: 'Kulaklık', desc: 'Net iletişim ve konfor.', icon: 'headphones', costs: [500, 1200, 2400, 4500], effect: (t) => `İletişim +%${t * 2} · memnuniyet +${t * 1.5}` },
  chair: { name: 'Oyuncu Koltuğu', desc: 'Uzun seanslarda duruş ve konfor.', icon: 'armchair', costs: [800, 1800, 3500, 6500], effect: (t) => `Yorgunluk direnci +%${t * 3} · memnuniyet +${t * 2}` },
  internet: { name: 'İnternet Altyapısı', desc: 'Fiber bağlantı ve yedek hat.', icon: 'wifi', costs: [2500, 5000, 9000, 15000], effect: (t) => `Scrim verimi +%${t * 4} · maç hazırlığı +${t}` },
  software: { name: 'Antrenman Yazılımları', desc: 'Analiz, VOD ve mekanik çalışma araçları.', icon: 'bar-chart', costs: [2000, 4500, 8500, 14000], effect: (t) => `Tüm antrenmanlar +%${t * 2.5} · analiz +${t * 3}` },
};
export const EQUIPMENT_KEYS: EquipmentKey[] = ['pc', 'monitor', 'keyboard', 'mouse', 'headset', 'chair', 'internet', 'software'];
export const MAX_EQUIP_TIER = 4;

export const STAFF_ROLE_META: Record<StaffRole, { name: string; desc: string; effect: string; baseSalary: number; icon: string }> = {
  HEAD_COACH: { name: 'Baş Antrenör', desc: 'Antrenmanı ve maç planını yönetir.', effect: 'Antrenman verimi ve maç gücü', baseSalary: 1500, icon: 'clipboard' },
  ASSISTANT: { name: 'Yardımcı Antrenör', desc: 'Bireysel oyuncu gelişimini destekler.', effect: 'Tüm oyuncu gelişimi', baseSalary: 900, icon: 'users' },
  ANALYST: { name: 'Analist', desc: 'Rakip draftını ve maç verilerini çözer.', effect: 'Draft zekâsı ve oyuncu gözlemi', baseSalary: 850, icon: 'bar-chart' },
  SCOUT: { name: 'Scout', desc: 'Gizli yetenekleri ve genç oyuncuları bulur.', effect: 'Oyuncu keşfi, potansiyel görünürlüğü', baseSalary: 800, icon: 'search' },
  PSYCHOLOGIST: { name: 'Spor Psikoloğu', desc: 'Baskı, öfke ve tükenmişlikle çalışır.', effect: 'Moral, stres ve güven toparlanması', baseSalary: 900, icon: 'brain' },
  PHYSIO: { name: 'Fizyoterapist', desc: 'Sakatlık riskini azaltır, toparlanmayı hızlandırır.', effect: 'Yorgunluk azalması, sakatlık süresi', baseSalary: 800, icon: 'heart-pulse' },
  MANAGER: { name: 'Menajer', desc: 'Transfer ve sponsor görüşmelerini yürütür.', effect: 'Transfer ve sponsor gelirleri', baseSalary: 1100, icon: 'briefcase' },
  FINANCE: { name: 'Finans Sorumlusu', desc: 'Bütçeyi ve yatırımları optimize eder.', effect: 'Gider azaltma ve ek gelir', baseSalary: 850, icon: 'coins' },
  MEDIA: { name: 'Medya Sorumlusu', desc: 'Sosyal medya ve basın ilişkilerini yönetir.', effect: 'Popülerlik ve sponsor ilgisi', baseSalary: 750, icon: 'megaphone' },
};
export const STAFF_ROLES: StaffRole[] = ['HEAD_COACH', 'ASSISTANT', 'ANALYST', 'SCOUT', 'PSYCHOLOGIST', 'PHYSIO', 'MANAGER', 'FINANCE', 'MEDIA'];

export const SPONSOR_TYPES = ['Ana Sponsor', 'Forma Sponsoru', 'Teknoloji Sponsoru', 'Ekipman Sponsoru', 'Etkinlik Sponsoru'];
export const SPONSOR_POOL: Omit<SponsorOffer, 'id'>[] = [
  { name: 'NovaByte Peripherals', type: 'Ekipman Sponsoru', weekly: 900, seasons: 1, description: 'Çevre birimleri karşılığında forma kolunda logo.', minReputation: 0, signingBonus: 0 },
  { name: 'Kafeon Energy', type: 'Forma Sponsoru', weekly: 1100, seasons: 1, description: 'Enerji içeceği markası göğüs sponsorluğu.', minReputation: 0, signingBonus: 0 },
  { name: 'RiftNet Fiber', type: 'Teknoloji Sponsoru', weekly: 2400, seasons: 2, description: 'Fiber internet altyapısı ve nakit destek.', minReputation: 28, signingBonus: 8000 },
  { name: 'Hexcore Systems', type: 'Teknoloji Sponsoru', weekly: 3600, seasons: 2, description: 'Donanım ve yazılım sponsorluğu.', minReputation: 38, signingBonus: 15000 },
  { name: 'Volt Cola', type: 'Ana Sponsor', weekly: 5200, seasons: 2, description: 'Takımın ana formasında yer alır.', minReputation: 46, signingBonus: 25000 },
  { name: 'Aegis Bank', type: 'Ana Sponsor', weekly: 7800, seasons: 3, description: 'Finans sektöründen prestijli ana sponsorluk.', minReputation: 56, signingBonus: 45000 },
  { name: 'Orbit Airlines', type: 'Etkinlik Sponsoru', weekly: 4300, seasons: 2, description: 'Seyahat desteği ve etkinlik sponsorluğu.', minReputation: 50, signingBonus: 12000 },
  { name: 'Zenith Motors', type: 'Ana Sponsor', weekly: 11500, seasons: 3, description: 'Uluslararası otomotiv deviyle ana sponsorluk.', minReputation: 66, signingBonus: 80000 },
  { name: 'LumenTel', type: 'Teknoloji Sponsoru', weekly: 2900, seasons: 1, description: 'Mobil operatör iş birliği.', minReputation: 15, signingBonus: 5000 },
  { name: 'Titan Gear', type: 'Ekipman Sponsoru', weekly: 2200, seasons: 2, description: 'Oyuncu ekipmanları ve forma tedariki.', minReputation: 20, signingBonus: 3000 },
  { name: 'Pixel Café', type: 'Forma Sponsoru', weekly: 1250, seasons: 1, description: 'Yerel kafe zinciri forma sponsorluğu.', minReputation: 8, signingBonus: 1000 },
  { name: 'Atlas Gaming Gear', type: 'Ekipman Sponsoru', weekly: 1600, seasons: 2, description: 'Oyuncu ekipmanı ve forma tedariki.', minReputation: 12, signingBonus: 2000 },
  { name: 'Aurora Streaming', type: 'Etkinlik Sponsoru', weekly: 3900, seasons: 2, description: 'Yayın platformu iş birliği ve içerik geliri.', minReputation: 44, signingBonus: 10000 },
  { name: 'Vanta Watches', type: 'Forma Sponsoru', weekly: 6100, seasons: 2, description: 'Lüks saat markası forma sponsorluğu.', minReputation: 60, signingBonus: 30000 },
];

export const NATIONALITIES = ['Türkiye', 'Güney Kore', 'Çin', 'Danimarka', 'Almanya', 'Fransa', 'İsveç', 'İspanya', 'Polonya', 'Brezilya', 'Kanada', 'ABD', 'Slovenya', 'Çekya', 'Vietnam', 'Japonya', 'Tayvan', 'İngiltere'];
export const FIRST_NAMES = ['Kaan', 'Emir', 'Mert', 'Ege', 'Barış', 'Deniz', 'Yiğit', 'Arda', 'Kerem', 'Selin', 'Ji-hoon', 'Min-jae', 'Seo-jun', 'Ha-jun', 'Wei', 'Chen', 'Xiao', 'Yu', 'Lukas', 'Mikkel', 'Jonas', 'Niklas', 'Lucas', 'Hugo', 'Mathis', 'Erik', 'Anton', 'Pablo', 'Álvaro', 'Sergio', 'Kacper', 'Jakub', 'Mateusz', 'Rafael', 'Gabriel', 'João', 'Ethan', 'Noah', 'Liam', 'Owen', 'Luka', 'Jan', 'Tomáš', 'Minh', 'Ren', 'Haruto', 'Hao', 'Chou', 'Oliver', 'Jack'];
export const LAST_NAMES = ['Yılmaz', 'Demir', 'Kaya', 'Aydın', 'Arslan', 'Çelik', 'Koç', 'Öztürk', 'Şahin', 'Yıldız', 'Kim', 'Park', 'Lee', 'Choi', 'Jung', 'Wang', 'Li', 'Zhang', 'Liu', 'Chen', 'Hansen', 'Nielsen', 'Schmidt', 'Weber', 'Müller', 'Dubois', 'Martin', 'Bernard', 'Lindqvist', 'Berg', 'García', 'López', 'Martínez', 'Nowak', 'Kowalski', 'Silva', 'Santos', 'Oliveira', 'Carter', 'Miller', 'Brown', 'Wilson', 'Kovač', 'Novák', 'Svoboda', 'Nguyen', 'Tran', 'Sato', 'Tanaka', 'Lin', 'Smith'];
export const NICK_PREFIX = ['Rift', 'Shadow', 'Neon', 'Apex', 'Frost', 'Blaze', 'Viper', 'Echo', 'Nova', 'Storm', 'Lunar', 'Titan', 'Pixel', 'Zero', 'Prime', 'Ghost', 'Rogue', 'Zen', 'Volt', 'Onyx', 'Fable', 'Hex', 'Kite', 'Lynx', 'Mirage', 'Nyx', 'Orbit', 'Pulse', 'Quake', 'Rune', 'Sable', 'Tempo'];
export const NICK_SUFFIX = ['', 'X', 'z', 'GG', '99', '7', 'K', 'eSports', 'ing', 'er', 'on', 'ic', 'ux', 'ora'];

export const TEAM_SEEDS: {
  id: string; name: string; short: string; region: string; colors: { primary: string; secondary: string }; logo: number; reputation: number; style: TacticStyle;
}[] = [
  { id: 'kronos', name: 'Kronos Esports', short: 'KRO', region: 'TR', colors: { primary: '#ef4444', secondary: '#111827' }, logo: 0, reputation: 78, style: 'teamfight' },
  { id: 'vipers', name: 'Neon Vipers', short: 'NVP', region: 'TR', colors: { primary: '#a3e635', secondary: '#1e293b' }, logo: 1, reputation: 72, style: 'aggressive' },
  { id: 'aurora', name: 'Aurora Gaming', short: 'AUR', region: 'EU', colors: { primary: '#22d3ee', secondary: '#312e81' }, logo: 2, reputation: 69, style: 'scaling' },
  { id: 'wolves', name: 'Iron Wolves', short: 'IRW', region: 'TR', colors: { primary: '#94a3b8', secondary: '#0f172a' }, logo: 3, reputation: 64, style: 'objective' },
  { id: 'solaris', name: 'Solaris Five', short: 'SOL', region: 'EU', colors: { primary: '#f59e0b', secondary: '#7c2d12' }, logo: 4, reputation: 61, style: 'rotation' },
  { id: 'phantom', name: 'Phantom X', short: 'PHX', region: 'TR', colors: { primary: '#c084fc', secondary: '#1e1b4b' }, logo: 5, reputation: 57, style: 'pick' },
  { id: 'obsidian', name: 'Obsidian Order', short: 'OBS', region: 'EU', colors: { primary: '#64748b', secondary: '#020617' }, logo: 6, reputation: 53, style: 'splitpush' },
  { id: 'velox', name: 'Velox', short: 'VLX', region: 'TR', colors: { primary: '#f472b6', secondary: '#3b0764' }, logo: 7, reputation: 49, style: 'aggressive' },
  { id: 'titan', name: 'Titan Core', short: 'TTN', region: 'EU', colors: { primary: '#fb923c', secondary: '#1c1917' }, logo: 8, reputation: 45, style: 'balanced' },
];
export const WORLD_TEAM_SEEDS: typeof TEAM_SEEDS = [
  { id: 'crimson', name: 'Crimson Tides', short: 'CRT', region: 'KR', colors: { primary: '#e11d48', secondary: '#0f172a' }, logo: 9, reputation: 90, style: 'objective' },
  { id: 'jade', name: 'Jade Dynasty', short: 'JDY', region: 'CN', colors: { primary: '#10b981', secondary: '#052e16' }, logo: 0, reputation: 88, style: 'teamfight' },
  { id: 'surge', name: 'Pacific Surge', short: 'PCS', region: 'CN', colors: { primary: '#0ea5e9', secondary: '#082f49' }, logo: 1, reputation: 85, style: 'aggressive' },
  { id: 'liberty', name: 'Liberty Forge', short: 'LBR', region: 'NA', colors: { primary: '#3b82f6', secondary: '#7f1d1d' }, logo: 2, reputation: 81, style: 'pick' },
  { id: 'maple', name: 'Maple Phantoms', short: 'MPH', region: 'CA', colors: { primary: '#dc2626', secondary: '#f8fafc' }, logo: 3, reputation: 77, style: 'rotation' },
  { id: 'andean', name: 'Andean Storm', short: 'ADS', region: 'BR', colors: { primary: '#16a34a', secondary: '#facc15' }, logo: 4, reputation: 75, style: 'splitpush' },
];
export const WORLD_TEAM_IDS = WORLD_TEAM_SEEDS.map((t) => t.id);
export const DOMESTIC_TEAM_IDS = [...TEAM_SEEDS.map((t) => t.id), 'user'];

export const TEAM_LOGO_NAMES = ['Kalkan', 'Pençe', 'Yıldırım', 'Kurt Başı', 'Güneş', 'Hayalet', 'Elmas', 'Alev', 'Kule', 'Dalga'];
export const COLOR_PRESETS = [
  { name: 'Elektrik', primary: '#3b82f6', secondary: '#8b5cf6' },
  { name: 'Neon', primary: '#22d3ee', secondary: '#a3e635' },
  { name: 'Alev', primary: '#f97316', secondary: '#ef4444' },
  { name: 'Gül', primary: '#ec4899', secondary: '#8b5cf6' },
  { name: 'Zümrüt', primary: '#10b981', secondary: '#0ea5e9' },
  { name: 'Altın', primary: '#fbbf24', secondary: '#f97316' },
  { name: 'Buz', primary: '#e0f2fe', secondary: '#38bdf8' },
  { name: 'Kızıl', primary: '#e11d48', secondary: '#fda4af' },
];
export const KIT_STYLES = ['Çizgili', 'Dalga', 'Geometrik', 'Klasik'];

export const COACH_FIRST = ['Ahmet', 'Murat', 'Cem', 'Elif', 'Bora', 'Tolga', 'Sinan', 'Derya', 'Bruno', 'Marco', 'Kim', 'Park', 'Hiro', 'Daniel', 'Lucas', 'Sarah', 'Jonas', 'Marta'];
export const COACH_LAST = ['Yücel', 'Korkmaz', 'Erdem', 'Taş', 'Bulut', 'Aydın', 'Sönmez', 'Polat', 'Silva', 'Rossi', 'Lee', 'Choi', 'Tanaka', 'Berg', 'Moreau', 'Novak', 'Keller', 'Santos'];

export const SPECIALTIES = ['Mekanik', 'Makro', 'Draft', 'Takım Savaşı', 'Mental Koçluk', 'Genç Gelişimi', 'Koridor Ustası', 'Hedef Kontrolü', 'İletişim', 'Scoutluk'];

export const EVENT_ICONS: Record<string, string> = {
  camp: '🎯', conflict: '⚔️', transfer: '💼', youth: '🌱', sponsor: '🤝', bench: '🪑', friend: '👋', social: '📱',
  personal: '🏠', contract: '📝', money: '💰', media: '🎙️', facility: '🏢', injury: '🩹', match: '🏆', fan: '💙', academy: '🎓', rare: '🌟', agent: '🕵️', bootcamp: '🏕️', charity: '❤️', rival: '👁️', interview: '📰', ultimatum: '⏳', legend: '👑', mentor: '🧭', analyst: '📊', stream: '🔴',
};

export const CHAMP_BY_ID: Record<string, Champ> = Object.fromEntries(CHAMPIONS.map((c) => [c.id, c]));
