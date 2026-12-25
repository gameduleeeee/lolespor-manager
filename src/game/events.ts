import type {
  AttrKey, EventInstance, EventResult, GameState, IncomingOffer, Player, Role, ScheduledEvent, StaffRole, Team, Tone,
} from '../types';
import { CHAMPIONS, EVENT_ICONS, ROLE_LABEL, ROLES, STAFF_ROLE_META, money } from './data';
import {
  absDay, addFreeAgentToState, addHistory, addLedger, addMemory, addNews, addPlayerToState, calcSalary, calcValue,
  chance, changeRelation, clamp, createPlayer, ensureRelations, fillLineup, fixtureWinnerId, getAcademyPlayers,
  getMainPlayers, getRelation, getStaffQuality, getStandings, getTeam, getUserTeam, isStarter, overall, pick,
  rint, rnd, round50, round500, setFatigue, setForm, setMorale, uid,
} from './core';
import { ensureUserRoster, freeAgentDemand, transferSellThreshold } from './world';

export interface EventSelection {
  playerId?: string;
  otherPlayerId?: string;
  rivalTeamId?: string;
  meta?: Record<string, string | number>;
}
export interface EventChoiceDef {
  id: string;
  label: string;
  hint?: string | ((state: GameState, ev: EventInstance) => string);
  resolve: (state: GameState, ev: EventInstance) => EventResult;
}
export interface EventDef {
  id: string;
  category: string;
  icon: string;
  weight: number;
  cooldown: number;
  storyOnly?: boolean;
  once?: boolean;
  condition?: (state: GameState) => boolean;
  select?: (state: GameState) => EventSelection | null;
  title: (state: GameState, ev: EventInstance) => string;
  body: (state: GameState, ev: EventInstance) => string;
  choices: EventChoiceDef[];
}

const userMain = (state: GameState): Player[] => getMainPlayers(state, state.userTeamId).filter((p) => p.injuryWeeks === 0 && !p.retired);
const rosterAll = (state: GameState): Player[] => getMainPlayers(state, state.userTeamId).filter((p) => !p.retired);
const pOf = (state: GameState, id?: string): Player | undefined => (id ? state.players[id] : undefined);
const onUserTeam = (state: GameState, p?: Player): boolean => !!p && p.teamId === state.userTeamId && !p.isAcademy && !p.retired;
const N = (p?: Player, fallback = 'Oyuncu') => (p ? p.nickname : fallback);
const sign = (n: number) => `${n > 0 ? '+' : ''}${Math.round(n * 10) / 10}`;
function starBidFee(state: GameState, p: Player, rival: Team): number {
  return round500(p.value * (1.12 + rival.reputation / 320));
}

function result(eventTitle: string, title: string, text: string, tone: Tone, effects: string[] = []): EventResult {
  return { eventTitle, title, text, tone, effects };
}
function schedule(state: GameState, templateId: string, delay: number, extra: Omit<ScheduledEvent, 'id' | 'templateId' | 'triggerDay'>): void {
  state.scheduledEvents.push({ id: uid(state, 'se'), templateId, triggerDay: state.day + Math.max(1, delay), ...extra });
}
function userRegularWins(state: GameState): number {
  return state.fixtures.filter((f) => f.season === state.season && f.stage === 'regular' && f.played && fixtureWinnerId(f) === state.userTeamId).length;
}
function randomPlayer(state: GameState, filter: (p: Player) => boolean): Player | null {
  const pool = userMain(state).filter(filter);
  return pool.length ? pick(pool) : null;
}
function pickTeammate(state: GameState, exclude: string[], preferLowRelationWith?: string): Player | null {
  const pool = rosterAll(state).filter((p) => !exclude.includes(p.id));
  if (!pool.length) return null;
  if (preferLowRelationWith) {
    pool.sort((a, b) => getRelation(state, a.id, preferLowRelationWith) - getRelation(state, b.id, preferLowRelationWith));
    return pick(pool.slice(0, 3));
  }
  pool.sort((a, b) => (b.personality.ego + b.personality.ambition) - (a.personality.ego + a.personality.ambition));
  return pick(pool.slice(0, 3));
}
function benchSwapIn(state: GameState, p: Player): Player | null {
  const user = getUserTeam(state);
  const oldId = state.lineup[p.role];
  const old = oldId && oldId !== p.id ? state.players[oldId] : null;
  // İlgili rol boşsa veya oyuncu doğal rolünde değilse en uygun rolü bul
  let role: Role = p.role;
  if (old && old.id === p.id) role = p.role;
  const displaced = state.lineup[role] && state.lineup[role] !== p.id ? state.players[state.lineup[role] as string] : null;
  if (displaced && (displaced.id === p.id)) return null;
  state.lineup[role] = p.id;
  fillLineup(state);
  void user;
  return displaced;
}
function createRecommendedPlayer(state: GameState, qualityBoost = 0, role?: Role): Player {
  const user = getUserTeam(state);
  const r = role ?? pick(ROLES);
  const age = rint(19, 25);
  const quality = clamp(rint(63, 73) + Math.floor(user.reputation / 28) + qualityBoost, 55, 82);
  const target = createPlayer(state, {
    role: r, age, quality, potential: clamp(Math.round(quality + rnd(6, 17)), quality + 4, 95), teamId: null,
    knowledge: rint(30, 42), salary: 0, contractUntil: state.season + 2,
  });
  target.salary = calcSalary(target);
  target.value = calcValue(target);
  addFreeAgentToState(state, target);
  return target;
}

/* ------------------------------------------------------------------ */
/* Hikâye yardımcıları                                                 */
/* ------------------------------------------------------------------ */
function campOutcome(state: GameState, ev: EventInstance, cost: number, factor: number): EventResult {
  const p = pOf(state, ev.playerId);
  const eventTitle = 'Ekstra eğitim kampı';
  if (!onUserTeam(state, p)) return result(eventTitle, 'Oyuncu artık kulüpte değil', 'Görüşme konusu ortadan kalktı.', 'neutral');
  if (state.budget < cost) return result(eventTitle, 'Bütçe yetersiz', 'Kamp desteği için kasada yeterli para yok. Oyuncuya durum açıklandı.', 'bad');
  addLedger(state, `Eğitim kampı desteği: ${p!.name}`, -cost, 'investment');
  const successChance = (0.45 + (p!.personality.motivation + p!.personality.discipline + p!.personality.ambition) / 900) * factor;
  const success = chance(successChance);
  setMorale(p!, 5);
  addMemory(state, p!, `Kulüp eğitim kampı masrafımı ${cost >= 5000 ? 'tamamen' : 'kısmen'} karşıladı.`, 5, 'camp');
  if (success) {
    const enh: [AttrKey, number][] = [['mechanics', rint(1, 3)], ['decision', rint(1, 3)], ['championPool', rint(1, 2)]];
    for (const [k, v] of enh) p!.attrs[k] = clamp(p!.attrs[k] + v * factor, 20, 97);
    setMorale(p!, 5);
    const target = createRecommendedPlayer(state, cost >= 5000 ? 2 : 0);
    schedule(state, 'campContact', rint(6, 12), { playerId: p!.id, meta: { targetId: target.id } });
    return result(eventTitle, 'Kamp çok verimli geçti', `${N(p)} kamptan güçlenerek döndü. Mekanik, karar verme ve şampiyon havuzunda gelişim kaydetti. Kampta tanıştığı bir profesyonel oyuncuyu sana önermek istiyor.`, 'good',
      [`Mekanik +${Math.round(enh[0][1] * factor)}`, `Karar Verme +${Math.round(enh[1][1] * factor)}`, `Şampiyon Havuzu +${Math.round(enh[2][1] * factor)}`, `Moral +10`, `Güven +5`, `Bütçe -${money(cost)}`]);
  }
  // Başarısız kamp: yine de destek hafızası kalır, kısa vadeli gelişim yok
  return result(eventTitle, 'Kamp beklenen verimi vermedi', `${N(p)} kamptan yorgun ve motivasyonu karışık döndü. Teknik gelişim sınırlı kaldı; ancak kulübün kendisine yatırım yaptığını unutmayacak.`, 'neutral',
    [`Moral +5`, `Güven +5`, `Bütçe -${money(cost)}`]);
}

function signedMessage(state: GameState, t: Player, referrer?: Player): string {
  const user = getUserTeam(state);
  return `${t.name} (${ROLE_LABEL[t.role]}, ${t.age}) ${user.name} kadrosuna katıldı. Haftalık ücreti ${money(t.salary)}.`;
}
function signRecommended(state: GameState, t: Player, referrer: Player | null, bonus: number): { ok: boolean; text: string } {
  const user = getUserTeam(state);
  if (t.teamId !== null || t.retired) return { ok: false, text: 'Oyuncu artık serbest değil.' };
  if (user.playerIds.length >= 10) return { ok: false, text: 'Ana kadro kontenjanı dolu.' };
  if (state.budget < bonus) return { ok: false, text: 'İmza bonusu için bütçe yetersiz.' };
  addLedger(state, `İmza bonusu: ${t.name}`, -bonus, 'transfer');
  t.teamId = user.id; t.isAcademy = false; t.academyOf = null;
  t.salary = freeAgentDemand(state, t, 2);
  t.contractUntil = state.season + 2; t.knowledge = Math.max(85, t.knowledge);
  t.previousTeams.unshift('Serbest oyuncu');
  setMorale(t, 8);
  addMemory(state, t, 'Kulübümüze transfer oldum; kendime güvenen bir yönetimle çalışacağım.', 5, 'transfer_in');
  user.playerIds.push(t.id);
  ensureRelations(state, t.id);
  if (referrer) changeRelation(state, referrer.id, t.id, 14);
  fillLineup(state);
  return { ok: true, text: signedMessage(state, t, referrer ?? undefined) };
}

/* ------------------------------------------------------------------ */
/* Olay tanımları                                                      */
/* ------------------------------------------------------------------ */

const EVENTS: EventDef[] = [
  {
    id: 'campRequest', category: 'Oyuncu Gelişimi', icon: EVENT_ICONS.camp, weight: 1.2, cooldown: 26,
    select: (s) => { const p = randomPlayer(s, (x) => x.age <= 29 && x.personality.ambition >= 38); return p ? { playerId: p.id } : null; },
    title: (s, e) => `${N(pOf(s, e.playerId))} özel eğitim kampına katılmak istiyor`,
    body: (s, e) => {
      const p = pOf(s, e.playerId); if (!p) return '';
      return `${p.name}, mekanik ve makro gelişim için düzenlenen özel bir eğitim kampına katılmak istiyor. Kampın bedeli ${money(5000)}. Kendi bütçesi yetersiz; kulübün desteğini istiyor. Kararı sen vereceksin.`;
    },
    choices: [
      { id: 'pay', label: 'Tüm masrafı karşıla', hint: `Maliyet: ${money(5000)}`, resolve: (s, e) => campOutcome(s, e, 5000, 1) },
      { id: 'half', label: 'Yarısını karşıla', hint: `Maliyet: ${money(2500)} · Daha düşük verim`, resolve: (s, e) => campOutcome(s, e, 2500, 0.8) },
      {
        id: 'reject', label: 'Talebi reddet', hint: 'Kasada para kalır · Tepki kişiliğe bağlı',
        resolve: (s, e) => {
          const p = pOf(s, e.playerId); const T = 'Ekstra eğitim kampı';
          if (!onUserTeam(s, p)) return result(T, 'Konu kapandı', 'Oyuncu artık kulüpte değil.', 'neutral');
          if (p!.personality.ambition >= 68 || p!.careerGoal === 'worlds' || p!.careerGoal === 'growth') {
            setMorale(p!, -6); addMemory(s, p!, 'Eğitim kampı talebim reddedildi; kendimi geliştirmeme engel olundu.', -4, 'camp');
            let later = '';
            if (p!.personality.ambition >= 74 && chance(0.5)) {
              schedule(s, 'transferRequest', rint(8, 16), { playerId: p!.id });
              later = ' Yakın çevresine başka takımlara bakabileceğini söyledi.';
            }
            return result(T, 'Oyuncu hayal kırıklığına uğradı', `${N(p)} talebinin reddedilmesini kişisel gelişimine engel olarak gördü. ${later}`, 'bad', ['Moral -6', 'Güven -4']);
          }
          setMorale(p!, -1);
          return result(T, 'Oyuncu talebi kabul etti', `${N(p)} kampı zorunlu görmedi; "Şimdilik takımla çalışmaya devam ederim" dedi. Kayda değer bir sorun çıkmadı.`, 'neutral', []);
        },
      },
    ],
  },
  {
    id: 'campContact', category: 'Transfer', icon: EVENT_ICONS.transfer, weight: 0, cooldown: 0, storyOnly: true,
    title: (s, e) => `${N(pOf(s, e.playerId))} kampta yeni bir yetenek keşfetti`,
    body: (s, e) => {
      const target = pOf(s, String(e.meta?.targetId ?? ''));
      const ref = pOf(s, e.playerId);
      if (!target) return 'Kamp arkadaşının bilgilerine ulaşılamıyor.';
      return `${N(ref)}, kampta tanıştığı ${target.name} hakkında coşkuyla konuşuyor: ${target.age} yaşında, ${ROLE_LABEL[target.role]} pozisyonunda genç bir yetenek. Şu an serbest. Scout ekibi başlangıç raporunu hazırladı.`;
    },
    choices: [
      {
        id: 'sign', label: 'Hemen sözleşme öner', hint: (s, e) => { const t = pOf(s, String(e.meta?.targetId ?? '')); return t ? `İmza bonusu: ${money(Math.round(t.value * 0.05 + 4000))} + haftalık ücret` : ''; },
        resolve: (s, e) => {
          const T = 'Kamp bağlantısı'; const t = pOf(s, String(e.meta?.targetId ?? '')); const ref = pOf(s, e.playerId);
          if (!t) return result(T, 'Oyuncu bulunamadı', 'Dosyalar karışmış.', 'neutral');
          const bonus = round500(t.value * 0.05 + 4000);
          const res = signRecommended(s, t, ref ?? null, bonus);
          if (!res.ok) return result(T, 'Transfer tamamlanamadı', res.text, 'bad');
          // Takım içi denge: yeni transferle en çok gerilecek oyuncuyu seç
          const rival = pickTeammate(s, [t.id, ref?.id ?? ''].filter(Boolean) as string[], ref?.id);
          if (rival) {
            changeRelation(s, t.id, rival.id, -8);
            schedule(s, 'signingTension', rint(4, 8), { playerId: t.id, otherPlayerId: rival.id });
          }
          addNews(s, 'Transfer', `${N(t)} kadroya katıldı`, res.text, 'good');
          addHistory(s, 'transfer', `${N(t)} kadroya katıldı`, `Kamp bağlantısıyla transfer edildi. İmza bonusu ${money(bonus)}.`, 'good');
          return result(T, 'Transfer tamamlandı', `${res.text} Takım içinde yeni bir rekabet başlayabilir; soyunma odası dengesini izlemek gerekecek.`, 'good',
            [`Bütçe -${money(bonus)}`, `Kadroya katıldı: ${N(t)}`, `Haftalık ücret: ${money(t.salary)}`]);
        },
      },
      {
        id: 'shortlist', label: 'Kısa listeye ekle, sonra karar ver', hint: 'Transfer ekranında öne çıkar',
        resolve: (s, e) => {
          const T = 'Kamp bağlantısı'; const t = pOf(s, String(e.meta?.targetId ?? ''));
          if (!t) return result(T, 'Oyuncu bulunamadı', 'Dosyalar karışmış.', 'neutral');
          if (!s.shortlist.includes(t.id)) s.shortlist.push(t.id);
          t.knowledge = Math.min(100, t.knowledge + 12);
          return result(T, 'Oyuncu izleme listesine alındı', `${t.nickname} kısa listene eklendi. Transfer penceresi açıkken serbest oyuncu olarak teklif verebilirsin.`, 'good', [`Kısa liste: +${t.nickname}`, 'Scout gözlemi +12%']);
        },
      },
      {
        id: 'pass', label: 'İlgilenmiyoruz',
        resolve: (s, e) => {
          const T = 'Kamp bağlantısı'; const ref = pOf(s, e.playerId);
          if (onUserTeam(s, ref)) setMorale(ref!, -2);
          return result(T, 'Fırsat elinin tersiyle itildi', 'Oyuncuyu izlemeye gerek görmedin. Seni öneren oyuncu biraz hayal kırıklığına uğradı ama sorun çıkarmadı.', 'neutral', onUserTeam(s, ref) ? ['Moral -2 (öneren oyuncu)'] : []);
        },
      },
    ],
  },
  {
    id: 'signingTension', category: 'Takım İçi İlişkiler', icon: EVENT_ICONS.conflict, weight: 0, cooldown: 0, storyOnly: true,
    title: (s, e) => `${N(pOf(s, e.playerId))} ve ${N(pOf(s, e.otherPlayerId))} arasında rekabet büyüyor`,
    body: (s, e) => {
      const a = pOf(s, e.playerId), b = pOf(s, e.otherPlayerId);
      return `${N(a)} transferinin ardından soyunma odasında hava değişti. ${N(b)}, yeni oyuncunun hemen öne geçmesinden rahatsız. İkili antrenmanlarda birbirine karşı sertleşiyor; bu durum takım uyumunu etkileyebilir.`;
    },
    choices: [
      {
        id: 'duo', label: 'İkisini birlikte antrenmana ver', hint: 'Takım çalışması ve profesyonelliğe bağlı',
        resolve: (s, e) => {
          const T = 'Takım içi rekabet'; const a = pOf(s, e.playerId), b = pOf(s, e.otherPlayerId);
          if (!onUserTeam(s, a) || !onUserTeam(s, b)) return result(T, 'Oyuncular artık birlikte değil', 'İkiliyi bir araya getirmek mümkün olmadı.', 'neutral');
          const score = a!.personality.teamwork + b!.personality.teamwork + a!.personality.professionalism + b!.personality.professionalism;
          if (chance(clamp((score - 130) / 190, 0.25, 0.88))) {
            changeRelation(s, a!.id, b!.id, rint(12, 20));
            setMorale(a!, 3); setMorale(b!, 3);
            addMemory(s, a!, `${N(b)} ile ortak antrenmanlar sayesinde yakınlaştık.`, 3, 'friend');
            addMemory(s, b!, `${N(a)} ile aramızdaki rekabet dostluğa dönüştü.`, 3, 'friend');
            schedule(s, 'friendship', rint(5, 9), { playerId: a!.id, otherPlayerId: b!.id });
            return result(T, 'Rekabet dostluğa dönüşüyor', `Ortak antrenmanlar işe yaradı. ${N(a)} ve ${N(b)} birbirlerini daha iyi tanıdı; aralarındaki ilişki belirgin şekilde düzeldi.`, 'good', [`İlişki +${sign(getRelation(s, a!.id, b!.id) - 50)}`, 'Moral +3 (ikisi)']);
          }
          changeRelation(s, a!.id, b!.id, -4); setMorale(a!, -2); setMorale(b!, -2);
          schedule(s, 'lockerRoomTension', rint(5, 9), { playerId: a!.id, otherPlayerId: b!.id });
          return result(T, 'Antrenman gerginliği artırdı', `İkili birlikte çalışırken bir kez daha karşı karşıya geldi. Antrenörler müdahale etmek zorunda kaldı.`, 'bad', ['İlişki -4', 'Moral -2 (ikisi)']);
        },
      },
      {
        id: 'meeting', label: 'Takım toplantısı düzenle', hint: 'Düşük maliyet · Risk daha düşük',
        resolve: (s, e) => {
          const T = 'Takım içi rekabet'; const a = pOf(s, e.playerId), b = pOf(s, e.otherPlayerId);
          if (!onUserTeam(s, a) || !onUserTeam(s, b)) return result(T, 'Oyuncular artık birlikte değil', 'Toplantı konusu kalmadı.', 'neutral');
          changeRelation(s, a!.id, b!.id, 5); setMorale(a!, 2); setMorale(b!, 2);
          addMemory(s, a!, 'Yönetim takım toplantısıyla sorunu masaya yatırdı; kendimi dinlenmiş hissettim.', 1, 'meeting');
          if (a!.personality.teamwork < 42 || b!.personality.teamwork < 42) {
            schedule(s, 'lockerRoomTension', rint(4, 8), { playerId: a!.id, otherPlayerId: b!.id });
            return result(T, 'Toplantı geçici süre sakinlik getirdi', 'Herkes aynı hedef etrafında birleştiğini söyledi; ancak ikiliden biri toplantıya pek inanmadı.', 'neutral', ['İlişki +5', 'Moral +2 (ikisi)']);
          }
          return result(T, 'Toplantı ortamı yumuşattı', 'Takım toplantısında herkes fikrini açıkça söyledi. İkili el sıkıştı; atmosfer belirgin biçimde yumuşadı.', 'good', ['İlişki +5', 'Moral +2 (ikisi)']);
        },
      },
      {
        id: 'ignore', label: 'Görmezden gel, kendi aralarında çözsünler', hint: 'Sonuç belirsiz',
        resolve: (s, e) => {
          const T = 'Takım içi rekabet'; const a = pOf(s, e.playerId), b = pOf(s, e.otherPlayerId);
          if (!onUserTeam(s, a) || !onUserTeam(s, b)) return result(T, 'Konu kapandı', 'Oyuncular artık aynı takımda değil.', 'neutral');
          changeRelation(s, a!.id, b!.id, -6); setMorale(a!, -2); setMorale(b!, -2);
          schedule(s, 'lockerRoomTension', rint(5, 10), { playerId: a!.id, otherPlayerId: b!.id });
          return result(T, 'Gerginlik büyüyor', 'İkili kendi başına bir çözüm bulamadı. Antrenmanlarda iletişim kopukluğu göze çarpıyor.', 'bad', ['İlişki -6', 'Moral -2 (ikisi)']);
        },
      },
    ],
  },
  {
    id: 'friendship', category: 'Takım İçi İlişkiler', icon: '🤝', weight: 0, cooldown: 0, storyOnly: true,
    title: (s, e) => `${N(pOf(s, e.playerId))} ve ${N(pOf(s, e.otherPlayerId))} artık yakın arkadaş`,
    body: (s, e) => {
      const a = pOf(s, e.playerId), b = pOf(s, e.otherPlayerId);
      return `${N(a)} ve ${N(b)} antrenman dışında da birlikte vakit geçiriyor. İkili duo çalışmalarında uyumlu; bu arkadaşlık takımın oyun içi sinerjisine yansıyabilir.`;
    },
    choices: [
      {
        id: 'continue', label: 'Birlikte oynamaya devam etsinler', hint: 'Takım sinerjisi güçlenir',
        resolve: (s, e) => {
          const T = 'Yeni dostluk'; const a = pOf(s, e.playerId), b = pOf(s, e.otherPlayerId);
          if (!onUserTeam(s, a) || !onUserTeam(s, b)) return result(T, 'Oyuncular artık birlikte değil', 'Dostluk kulüp dışına taşındı.', 'neutral');
          changeRelation(s, a!.id, b!.id, 6); setMorale(a!, 4); setMorale(b!, 4);
          s.flags.prepBonus = Math.max(s.flags.prepBonus, 0.012);
          addMemory(s, a!, `${N(b)} ile arkadaşlığımız takım oyunumuza güç katıyor.`, 2, 'friend');
          return result(T, 'İkili sahaya da yansıyor', `${N(a)} ve ${N(b)} birlikte oynamaktan keyif alıyor. Antrenman maçlarında aralarındaki uyum dikkat çekiyor.`, 'good', ['İlişki +6', 'Moral +4 (ikisi)', 'Sonraki maç hazırlığı güçlendi']);
        },
      },
      {
        id: 'focus', label: 'Bireysel çalışmaya dönmelerini söyle', hint: 'Sinerji artmaz, disiplin korunur',
        resolve: (s, e) => {
          const T = 'Yeni dostluk';
          return result(T, 'Denge korunuyor', 'Arkadaşlıklarının antrenman düzenini bozmamasını istedin. İkili bunu olgunlukla karşıladı.', 'neutral', []);
        },
      },
    ],
  },
  {
    id: 'lockerRoomTension', category: 'Takım İçi İlişkiler', icon: '⚔️', weight: 0, cooldown: 0, storyOnly: true,
    title: (s, e) => `Soyunma odasında gerginlik: ${N(pOf(s, e.playerId))} ve ${N(pOf(s, e.otherPlayerId))}`,
    body: (s, e) => `${N(pOf(s, e.playerId))} ile ${N(pOf(s, e.otherPlayerId))} arasındaki anlaşmazlık sürüyor. İki oyuncu takım iletişimini aksatıyor; performans düşmeden müdahale etmek gerekiyor.`,
    choices: [
      {
        id: 'mediate', label: 'Arabuluculuk yap', hint: 'Güven ve profesyonelliğe bağlı',
        resolve: (s, e) => {
          const T = 'Soyunma odası gerginliği'; const a = pOf(s, e.playerId), b = pOf(s, e.otherPlayerId);
          if (!onUserTeam(s, a) || !onUserTeam(s, b)) return result(T, 'Konu kapandı', 'Oyuncular artık aynı takımda değil.', 'neutral');
          if (chance(clamp(0.35 + (a!.trust + b!.trust) / 350 + (a!.personality.professionalism + b!.personality.professionalism) / 600, 0.25, 0.88))) {
            changeRelation(s, a!.id, b!.id, 9); setMorale(a!, 3); setMorale(b!, 3);
            return result(T, 'Arabuluculuk işe yaradı', 'İki oyuncu da birbirini dinledi ve el sıkıştı. Gerginlik şimdilik geride kaldı.', 'good', ['İlişki +9', 'Moral +3 (ikisi)']);
          }
          setMorale(a!, -2); setMorale(b!, -2);
          if (chance(0.5)) schedule(s, 'lockerRoomTension', rint(7, 12), { playerId: a!.id, otherPlayerId: b!.id });
          return result(T, 'Arabuluculuk yetersiz kaldı', 'İkili konuşmayı kısa kesti. Sorun çözülmedi; bir süre daha devam edecek gibi görünüyor.', 'bad', ['Moral -2 (ikisi)']);
        },
      },
      {
        id: 'fine', label: 'İkisine de para cezası kes', hint: 'Disiplin sağlar · Güven ve moral düşer',
        resolve: (s, e) => {
          const T = 'Soyunma odası gerginliği'; const a = pOf(s, e.playerId), b = pOf(s, e.otherPlayerId);
          if (!onUserTeam(s, a) || !onUserTeam(s, b)) return result(T, 'Konu kapandı', 'Oyuncular artık aynı takımda değil.', 'neutral');
          const fine = round50((a!.salary + b!.salary) * 0.4);
          addLedger(s, 'Disiplin cezası geliri', fine, 'other');
          setMorale(a!, -7); setMorale(b!, -7);
          addMemory(s, a!, 'Takım arkadaşımla yaşadığım anlaşmazlıkta para cezası aldım.', -4, 'fine');
          addMemory(s, b!, 'Takım arkadaşımla yaşadığım anlaşmazlıkta para cezası aldım.', -4, 'fine');
          changeRelation(s, a!.id, b!.id, 2);
          return result(T, 'Cezalar kesildi', 'İki oyuncuya da disiplin cezası uygulandı. Tartışma sona erdi ama ikisi de bu kararı içerledi.', 'neutral', [`İlişki +2`, 'Moral -7 (ikisi)', `Kasaya +${money(fine)}`]);
        },
      },
      {
        id: 'ignore', label: 'Kendi hallerine bırak', hint: 'İlişki daha da bozulabilir',
        resolve: (s, e) => {
          const T = 'Soyunma odası gerginliği'; const a = pOf(s, e.playerId), b = pOf(s, e.otherPlayerId);
          if (!onUserTeam(s, a) || !onUserTeam(s, b)) return result(T, 'Konu kapandı', 'Oyuncular artık aynı takımda değil.', 'neutral');
          changeRelation(s, a!.id, b!.id, -6); setMorale(a!, -2); setMorale(b!, -2);
          return result(T, 'Gerginlik takımı yıpratıyor', 'İkili arasındaki mesafe açıldı. Antrenmanlarda birbirlerine pas vermemeye başladılar.', 'bad', ['İlişki -6', 'Moral -2 (ikisi)']);
        },
      },
    ],
  },
  {
    id: 'conflict', category: 'Takım İçi İlişkiler', icon: EVENT_ICONS.conflict, weight: 1.15, cooldown: 20,
    select: (s) => {
      const ps = rosterAll(s);
      let best: [Player, Player] | null = null; let bestRel = 60;
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
        const rel = getRelation(s, ps[i].id, ps[j].id);
        if (rel < bestRel - 4 || (rel < 52 && chance(0.3) && !best)) { best = [ps[i], ps[j]]; bestRel = rel; }
      }
      return best ? { playerId: best[0].id, otherPlayerId: best[1].id } : null;
    },
    condition: (s) => rosterAll(s).length >= 5,
    title: () => 'Soyunma odasında tartışma çıktı',
    body: (s, e) => `${N(pOf(s, e.playerId))} ve ${N(pOf(s, e.otherPlayerId))} antrenman sonrası sert biçimde tartıştı. İkili birbirinin oyun tarzını ve çalışma disiplinini eleştiriyor. Takımın geri kalanı sessizce gelişmeleri izliyor.`,
    choices: [
      {
        id: 'separate', label: 'İkisiyle ayrı ayrı konuş', hint: 'Güven ve profesyonelliğe bağlı',
        resolve: (s, e) => {
          const T = 'Takım içi tartışma'; const a = pOf(s, e.playerId), b = pOf(s, e.otherPlayerId);
          if (!onUserTeam(s, a) || !onUserTeam(s, b)) return result(T, 'Konu kapandı', 'Oyuncular artık aynı takımda değil.', 'neutral');
          const score = a!.personality.professionalism + b!.personality.professionalism + a!.trust + b!.trust;
          if (chance(clamp((score - 120) / 260, 0.25, 0.85))) {
            changeRelation(s, a!.id, b!.id, 8); setMorale(a!, 2); setMorale(b!, 2);
            if (getRelation(s, a!.id, b!.id) >= 74) schedule(s, 'friendship', rint(5, 9), { playerId: a!.id, otherPlayerId: b!.id });
            return result(T, 'Sorun büyümeden çözüldü', 'İki oyuncu da haklı olduğu noktaları kabul etti ve antrenmana geri döndü. Aralarındaki hava yumuşadı.', 'good', ['İlişki +8', 'Moral +2 (ikisi)', 'Güven +2 (ikisi)']);
          }
          changeRelation(s, a!.id, b!.id, -3);
          schedule(s, 'lockerRoomTension', rint(5, 9), { playerId: a!.id, otherPlayerId: b!.id });
          return result(T, 'Konuşma yetersiz kaldı', 'İkili seni dinledi ama birbirlerinden özür dilemedi. Gerginlik sürüyor.', 'bad', ['İlişki -3']);
        },
      },
      {
        id: 'fine', label: 'İkisine de para cezası kes', hint: 'Disiplin sağlar · Moral ve güven düşer',
        resolve: (s, e) => {
          const T = 'Takım içi tartışma'; const a = pOf(s, e.playerId), b = pOf(s, e.otherPlayerId);
          if (!onUserTeam(s, a) || !onUserTeam(s, b)) return result(T, 'Konu kapandı', 'Oyuncular artık aynı takımda değil.', 'neutral');
          const fine = round50((a!.salary + b!.salary) * 0.35);
          addLedger(s, 'Disiplin cezası geliri', fine, 'other');
          setMorale(a!, -6); setMorale(b!, -6); changeRelation(s, a!.id, b!.id, 2);
          addMemory(s, a!, 'Tartışma sonrası para cezası aldım; bu adaletsizdi.', -3, 'fine');
          addMemory(s, b!, 'Tartışma sonrası para cezası aldım; bu adaletsizdi.', -3, 'fine');
          return result(T, 'Cezalar kesildi', 'İki oyuncu da cezayı kabul etti. Tartışma bitti ama soyunma odasında soğuk bir hava var.', 'neutral', ['İlişki +2', 'Moral -6 (ikisi)', `Kasaya +${money(fine)}`]);
        },
      },
      {
        id: 'meeting', label: 'Takım toplantısında yüzleştir', hint: 'Takım kültürüne bağlı',
        resolve: (s, e) => {
          const T = 'Takım içi tartışma'; const a = pOf(s, e.playerId), b = pOf(s, e.otherPlayerId);
          if (!onUserTeam(s, a) || !onUserTeam(s, b)) return result(T, 'Konu kapandı', 'Oyuncular artık aynı takımda değil.', 'neutral');
          if (chance(clamp(0.35 + (a!.personality.teamwork + b!.personality.teamwork) / 300, 0.3, 0.85))) {
            changeRelation(s, a!.id, b!.id, 6); setMorale(a!, -1); setMorale(b!, -1);
            return result(T, 'Takım önünde uzlaştılar', 'Toplantıda herkes fikrini söyledi; ikili el sıkıştı. Takım bir arada durmanın önemini hatırladı.', 'good', ['İlişki +6']);
          }
          changeRelation(s, a!.id, b!.id, -7); setMorale(a!, -4); setMorale(b!, -4);
          schedule(s, 'lockerRoomTension', rint(4, 8), { playerId: a!.id, otherPlayerId: b!.id });
          return result(T, 'Tartışma büyüdü', 'Takım toplantısı beklenenin aksine gerilimi artırdı. İkili birbirini suçlamaya devam etti.', 'bad', ['İlişki -7', 'Moral -4 (ikisi)']);
        },
      },
      {
        id: 'ignore', label: 'Görmezden gel', hint: 'Sonuç belirsiz',
        resolve: (s, e) => {
          const T = 'Takım içi tartışma'; const a = pOf(s, e.playerId), b = pOf(s, e.otherPlayerId);
          if (!onUserTeam(s, a) || !onUserTeam(s, b)) return result(T, 'Konu kapandı', 'Oyuncular artık aynı takımda değil.', 'neutral');
          if (chance(0.5)) return result(T, 'İkili sorunu kendi çözdü', 'Kimse müdahale etmedi; iki oyuncu ertesi gün hiçbir şey olmamış gibi antrenmana çıktı. Ortalık sakin.', 'neutral', []);
          changeRelation(s, a!.id, b!.id, -6);
          schedule(s, 'lockerRoomTension', rint(5, 10), { playerId: a!.id, otherPlayerId: b!.id });
          return result(T, 'Sessizlik gerginliği büyüttü', 'Tartışma kapanmadı; ikili konuşmamaya başladı. Antrenmanlarda iletişim eksikliği görülüyor.', 'bad', ['İlişki -6']);
        },
      },
    ],
  },
  {
    id: 'wonderkid', category: 'Scout', icon: EVENT_ICONS.youth, weight: 0.95, cooldown: 22,
    condition: (s) => s.day >= 4,
    title: () => 'Scout ekibi olağanüstü bir genç yetenek buldu',
    body: () => 'Scout ağın genç oyuncular arasında 17 yaşında bir yetenek keşfetti. Genç oyuncu, fiziksel ve mekanik olarak yaşıtlarının çok ötesinde. Potansiyeli yüksek görünüyor; ancak gelişimi için doğru ortam şart. Kulübün onu ikna etmesi için bir bedel gerekiyor.',
    choices: [
      {
        id: 'academy', label: 'Akademiye katıl', hint: (s) => `Bedel: ${money(6000 + s.facilities.academy * 1500)} · Kontenjan gerekir`,
        resolve: (s) => {
          const T = 'Genç yetenek keşfi'; const user = getUserTeam(s);
          const cap = 3 + s.facilities.academy * 2;
          const cost = 6000 + s.facilities.academy * 1500;
          if (user.academyIds.length >= cap) return result(T, 'Akademi kontenjanı dolu', 'Genç yetenek için yer yok. Tesisi yükseltip tekrar şansını deneyebilirsin.', 'bad');
          if (s.budget < cost) return result(T, 'Bütçe yetersiz', 'Scout ekibi anlaşmayı tamamlayamadı; genç yetenek başka bir kulüple görüşmeye başladı.', 'bad');
          addLedger(s, `Akademi transferi: genç yetenek`, -cost, 'investment');
          const role = pick(ROLES); const age = rint(16, 18); const quality = rint(52, 61);
          const potential = clamp(Math.round(82 + s.facilities.academy * 2 + getStaffQuality(s, 'SCOUT') * 0.05 + rnd(-4, 5)), quality + 12, 97);
          const p = createPlayer(s, { role, age, quality, potential, isAcademy: true, academyOf: user.id, knowledge: 76, salary: 450, contractUntil: s.season + 3 });
          addPlayerToState(s, p); user.academyIds.push(p.id);
          addNews(s, 'Akademi', `Genç yetenek ${p.nickname} akademiye katıldı`, `${p.name} (${p.age}, ${ROLE_LABEL[p.role]}) için ${money(cost)} ödendi. Scout raporu potansiyeli çok yüksek gösteriyor.`, 'good');
          return result(T, 'Genç yetenek akademiye katıldı', `${p.name}, ${p.age} yaşında ve ${ROLE_LABEL[p.role]} oynuyor. Akademi antrenmanlarında gelişimini izleyebilir, hazır olduğunda A takıma yükseltebilirsin.`, 'good', [`Akademiye katıldı: ${p.nickname} (${p.age})`, 'Scout raporu: potansiyel çok yüksek', `Bütçe -${money(cost)}`]);
        },
      },
      {
        id: 'first', label: 'Doğrudan A takıma teklif et', hint: (s) => `Bedel: ${money(round500(9000 + s.facilities.academy * 1500))} + yüksek maaş`,
        resolve: (s) => {
          const T = 'Genç yetenek keşfi'; const user = getUserTeam(s);
          const cost = round500(9000 + s.facilities.academy * 1500);
          if (user.playerIds.length >= 9) return result(T, 'Kadro kontenjanı dolu', 'A takımda yer yok; genç yetenek başka bir kulübe imza attı.', 'bad');
          if (s.budget < cost) return result(T, 'Bütçe yetersiz', 'Teklif masada kaldı; oyuncunun menajeri başka kulüplerle görüşüyor.', 'bad');
          addLedger(s, `Transfer bedeli: genç yetenek`, -cost, 'transfer');
          const role = pick(ROLES); const age = rint(17, 19); const quality = rint(56, 64);
          const potential = clamp(Math.round(84 + s.facilities.academy * 2 + getStaffQuality(s, 'SCOUT') * 0.05 + rnd(-5, 4)), quality + 10, 97);
          const p = createPlayer(s, { role, age, quality, potential, teamId: user.id, knowledge: 90, contractUntil: s.season + 4 });
          p.salary = Math.round((calcSalary(p) * 1.25) / 50) * 50; p.previousTeams.unshift('Gençlik Akademisi');
          addPlayerToState(s, p); user.playerIds.push(p.id); ensureRelations(s, p.id); fillLineup(s);
          schedule(s, 'benchUnhappy', rint(8, 14), { playerId: p.id });
          addNews(s, 'Transfer', `${user.name}, genç yıldız ${p.nickname}'i kadrosuna kattı`, `${p.name} (${p.age}) için ${money(cost)} ödendi. Taraftarlar imzadan çok memnun.`, 'good');
          return result(T, 'Genç yıldız A takımda', `${p.name} doğrudan A takıma katıldı. Çok yetenekli ama henüz ham; ilk maçlarda sabır göstermen gerekebilir.`, 'good', [`Kadroya katıldı: ${p.nickname} (${p.age})`, `Haftalık ücret: ${money(p.salary)}`, `Bütçe -${money(cost)}`]);
        },
      },
      { id: 'pass', label: 'Fırsatı kaçır', resolve: () => result('Genç yetenek keşfi', 'Genç yetenek başka kulübe gitti', 'Scout ekibin raporunu arşivledin. Oyuncu kısa süre sonra başka bir kulüple anlaştı.', 'neutral', []) },
    ],
  },
  {
    id: 'sponsorCrisis', category: 'Sponsorluk', icon: EVENT_ICONS.sponsor, weight: 1.1, cooldown: 24,
    condition: (s) => s.sponsors.length > 0 && (s.flags.lossesStreak >= 2 || (s.day >= 21 && getStandings(s).findIndex((r) => r.teamId === s.userTeamId) >= 6)),
    title: () => 'Sponsor sözleşmeyi gözden geçirmek istiyor',
    body: (s) => `${s.sponsors[0]?.name ?? 'Sponsor'} yetkilileri kötü sonuçlar nedeniyle acil toplantı talep etti. Marka görünürlüğünün beklentilerin altında kaldığını söylüyorlar. Sözleşme şartlarını değiştirmek ya da kulübe süre tanımak arasında bir seçim yapmalısın.`,
    choices: [
      {
        id: 'discount', label: 'Haftalık bedelde %15 indirim kabul et', hint: 'Sponsor kalır · Gelir düşer',
        resolve: (s) => {
          const T = 'Sponsor krizi'; const sp = s.sponsors[0];
          if (!sp) return result(T, 'Sponsor bulunamadı', 'Sözleşme zaten sona ermiş.', 'neutral');
          const old = sp.weekly; sp.weekly = Math.round((sp.weekly * 0.85) / 50) * 50;
          return result(T, 'İndirimle anlaşma sürdürüldü', `${sp.name} yeni şartlarla sözleşmeyi uzatmayı kabul etti. Haftalık gelir ${money(old)} seviyesinden ${money(sp.weekly)} seviyesine indi.`, 'neutral', [`Haftalık sponsor geliri ${money(old)} → ${money(sp.weekly)}`]);
        },
      },
      {
        id: 'promise', label: '4 hafta içinde 3 galibiyet sözü ver', hint: 'Tutulmazsa sponsor ayrılabilir',
        resolve: (s) => {
          const T = 'Sponsor krizi'; const sp = s.sponsors[0];
          if (!sp) return result(T, 'Sponsor bulunamadı', 'Sözleşme zaten sona ermiş.', 'neutral');
          schedule(s, 'sponsorReview', 28, { meta: { sponsorId: sp.id, winsAt: userRegularWins(s), target: 3 } });
          return result(T, 'Sponsora söz verildi', `${sp.name} yetkilileri 4 haftalık performansı izlemeyi kabul etti. Bu sürede en az 3 lig galibiyeti alman bekleniyor.`, 'neutral', ['4 hafta sonra sponsor değerlendirmesi yapılacak']);
        },
      },
      {
        id: 'end', label: 'Sözleşmeyi sonlandırmalarına izin ver', hint: 'Baskı biter · Gelir kaybı',
        resolve: (s) => {
          const T = 'Sponsor krizi'; const sp = s.sponsors[0];
          if (!sp) return result(T, 'Sponsor bulunamadı', 'Sözleşme zaten sona ermiş.', 'neutral');
          s.sponsors = s.sponsors.filter((x) => x.id !== sp.id);
          addNews(s, 'Sponsorluk', `${sp.name} sözleşmeyi feshetti`, `Haftalık ${money(sp.weekly)} gelir kaybedildi.`, 'bad');
          return result(T, 'Sponsorluk sona erdi', `${sp.name} sözleşmeyi karşılıklı anlaşmayla feshetti. Haftalık ${money(sp.weekly)} gelirden mahrum kaldın; yeni sponsor arayışına başlayabilirsin.`, 'bad', [`Haftalık gelir -${money(sp.weekly)}`]);
        },
      },
    ],
  },
  {
    id: 'sponsorReview', category: 'Sponsorluk', icon: '📋', weight: 0, cooldown: 0, storyOnly: true,
    title: () => 'Sponsor 4 haftalık performans değerlendirmesini yapıyor',
    body: (s, e) => `${s.sponsors.find((x) => x.id === e.meta?.sponsorId)?.name ?? 'Sponsor'} yetkilileri verdiğin sözü hatırlatıyor. Son 4 haftadaki galibiyet sayısı masadaki dosyada: ${Math.max(0, userRegularWins(s) - Number(e.meta?.winsAt ?? 0))} / ${Number(e.meta?.target ?? 3)}.`,
    choices: [{
      id: 'meet', label: 'Toplantıya gir', hint: 'Sonuç galibiyet sayısına bağlı',
      resolve: (s, e) => {
        const T = 'Sponsor değerlendirmesi'; const sp = s.sponsors.find((x) => x.id === e.meta?.sponsorId);
        if (!sp) return result(T, 'Sözleşme artık yok', 'Sponsorluk daha önce sona ermiş.', 'neutral');
        const wins = userRegularWins(s) - Number(e.meta?.winsAt ?? 0);
        if (wins >= Number(e.meta?.target ?? 3)) {
          addLedger(s, `${sp.name} performans bonusu`, sp.weekly, 'income');
          addMemory(s, pOf(s, e.playerId) ?? userMain(s)[0], 'Sponsor sözü tutuldu; kulüp baskı altında doğru sonuçlar aldı.', 1, 'board');
          return result(T, 'Söz tutuldu, sponsor memnun', `${sp.name} 4 haftada ${wins} galibiyet gördü ve sözleşmeye ek olarak bir haftalık bonus ödedi.`, 'good', [`Kasaya +${money(sp.weekly)}`, 'Sponsor ilişkisi güçlendi']);
        }
        s.sponsors = s.sponsors.filter((x) => x.id !== sp.id);
        getUserTeam(s).reputation = clamp(getUserTeam(s).reputation - 1, 10, 98);
        addNews(s, 'Sponsorluk', `${sp.name} sözleşmeyi feshetti`, 'Verilen galibiyet sözü tutulmadı; sponsor yollarını ayırdı.', 'bad');
        return result(T, 'Söz tutulamadı', `${sp.name} beklenen ${Number(e.meta?.target ?? 3)} galibiyetin altında kaldığını görerek sözleşmeyi feshetti. Haftalık ${money(sp.weekly)} gelir kaybedildi.`, 'bad', [`Haftalık gelir -${money(sp.weekly)}`, 'İtibar -1']);
      },
    }],
  },
  {
    id: 'benchBreakthrough', category: 'Kadro Rekabeti', icon: EVENT_ICONS.bench, weight: 0.9, cooldown: 20,
    select: (s) => { const p = randomPlayer(s, (x) => !isStarter(s, x.id) && x.form >= 56); return p ? { playerId: p.id } : null; },
    title: (s, e) => `${N(pOf(s, e.playerId))} ilk beş için baskı kuruyor`,
    body: (s, e) => { const p = pOf(s, e.playerId); if (!p) return ''; return `Yedek bekleyen ${p.name}, son antrenmanlarda takımın en dikkat çeken ismi oldu. Antrenörler formunun ilk beşi hak ettiğini söylüyor. ${p.nickname} sabırsız; ona nasıl davranacağın hem performansını hem de takım içi dengeyi etkileyecek.`; },
    choices: [
      {
        id: 'promote', label: 'İlk beşe al', hint: 'Form yükselir · Yerine geçen oyuncu küsebilir',
        resolve: (s, e) => {
          const T = 'Yedek oyuncu baskısı'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Karar konusu kalmadı.', 'neutral');
          const old = benchSwapIn(s, p!);
          setMorale(p!, 9); addMemory(s, p!, 'Gösterdiğim performansın karşılığında ilk beşe alındım.', 5, 'promotion');
          const effects = ['İlk beşe girdi', 'Moral +9', 'Güven +5'];
          if (old) {
            setMorale(old, -4); addMemory(s, old, `${N(p)} formu nedeniyle benim yerime ilk beşe alındı.`, -3, 'benched');
            effects.push(`${N(old)} yedeğe düştü · Moral -4`);
            if (old.personality.ego > 68 || old.personality.ambition > 7) schedule(s, 'benchUnhappy', rint(3, 7), { playerId: old.id });
          }
          return result(T, 'Kadro değişikliği yapıldı', `${N(p)} artık ilk beşte. Antrenman performansı ödüllendirildi.`, 'good', effects);
        },
      },
      {
        id: 'rotate', label: 'Kadroda tut, rotasyon sözü ver', hint: 'Moral hafif artar · Söz verilmiş olur',
        resolve: (s, e) => {
          const T = 'Yedek oyuncu baskısı'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Karar konusu kalmadı.', 'neutral');
          setMorale(p!, 2);
          addMemory(s, p!, 'İlk beş için sabırlı olmam söylendi; gelişim planı çıkarılacak.', 1, 'promise');
          schedule(s, 'rotationPromise', rint(9, 15), { playerId: p!.id });
          return result(T, 'Rotasyon sözü verildi', `${N(p)} sabırlı olmayı kabul etti. Ancak verdiğin sözü takip edecek.`, 'neutral', ['Moral +2', 'Güven +1', '9-15 gün içinde tekrar gündeme gelecek']);
        },
      },
      {
        id: 'push', label: 'Daha çok çalışmasını söyle', hint: 'Disipline bağlı',
        resolve: (s, e) => {
          const T = 'Yedek oyuncu baskısı'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Karar konusu kalmadı.', 'neutral');
          if (p!.personality.discipline >= 55 || p!.personality.professionalism >= 60) {
            p!.attrs.mechanics = clamp(p!.attrs.mechanics + rnd(0.8, 1.8), 20, 97); p!.attrs.championPool = clamp(p!.attrs.championPool + rnd(0.8, 1.5), 20, 97);
            setFatigue(p!, 5); setMorale(p!, 2);
            return result(T, 'Oyuncu daha çok çalışmayı kabul etti', `${N(p)} eleştiriyi olgunlukla karşıladı ve antrenman dozunu artırdı. Kısa sürede gelişim kaydedecek.`, 'good', ['Mekanik +1-2', 'Şampiyon Havuzu +1-2', 'Yorgunluk +5']);
          }
          setMorale(p!, -5); addMemory(s, p!, 'Yedek kaldığım yetmezmiş gibi daha çok çalışmam söylendi; haksızlığa uğradım.', -4, 'bench');
          schedule(s, 'transferRequest', rint(7, 14), { playerId: p!.id });
          return result(T, 'Oyuncu tepki gösterdi', `${N(p)} "Ben zaten elimden geleni yapıyorum" diyerek antrenmanı yarıda bıraktı. Takımdaki geleceğini sorguluyor.`, 'bad', ['Moral -5', 'Güven -4']);
        },
      },
    ],
  },
  {
    id: 'benchUnhappy', category: 'Kadro Yönetimi', icon: EVENT_ICONS.bench, weight: 0, cooldown: 0, storyOnly: true,
    title: (s, e) => `${N(pOf(s, e.playerId))} yedek kalmaktan rahatsız`,
    body: (s, e) => { const p = pOf(s, e.playerId); if (!p) return ''; return `${N(p)} son maçta yedek kaldı. Menajeriyle yaptığı görüşmede "Bu yaşımda ve bu formda kulübede oturamam" dedi. Takımın önemli maçlarında ona şans vermen ya da gitmesine izin vermen gerekecek.`; },
    choices: [
      {
        id: 'start', label: 'İlk beşe al', hint: 'Moral ve güven yükselir · Yerine geçen oyuncu etkilenir',
        resolve: (s, e) => {
          const T = 'Yedek kalan oyuncu'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Karar konusu kalmadı.', 'neutral');
          const old = benchSwapIn(s, p!);
          setMorale(p!, 10); addMemory(s, p!, 'Yedek kaldığım için rahatsızlığımı ilettim ve ilk beşe alındım.', 6, 'promotion');
          const effects = ['İlk beşe girdi', 'Moral +10', 'Güven +6'];
          if (old) {
            setMorale(old, -4); addMemory(s, old, `${N(p)} ile rotasyon değişti; ben yedeğe düştüm.`, -3, 'benched');
            effects.push(`${N(old)} yedeğe düştü · Moral -4`);
            if (old.personality.ego > 65) schedule(s, 'benchUnhappy', rint(4, 8), { playerId: old.id });
          }
          return result(T, 'Oyuncu ilk beşe alındı', `${N(p)} yeniden ilk beşte. Bu karar kısa vadede soyunma odasında yeni bir rekabet başlatabilir.`, 'good', effects);
        },
      },
      {
        id: 'promise', label: 'Sabırlı olmasını söyle, gelişim planı çıkar', hint: 'Profesyonelliğe bağlı',
        resolve: (s, e) => {
          const T = 'Yedek kalan oyuncu'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Karar konusu kalmadı.', 'neutral');
          if (p!.personality.professionalism >= 55 && p!.personality.ego < 78) {
            setMorale(p!, 1); addMemory(s, p!, 'Yedek kaldığım için sabırlı olmam ve gelişim planına uymam istendi.', 1, 'promise');
            schedule(s, 'rotationPromise', rint(8, 14), { playerId: p!.id });
            return result(T, 'Oyuncu sabretmeyi kabul etti', `${N(p)} gelişim planına uyacağına söz verdi. Yine de önümüzdeki haftalarda forma şansı bekleyecek.`, 'neutral', ['Moral +1', 'Güven +1']);
          }
          setMorale(p!, -8); addMemory(s, p!, 'Yedek kaldım ve yönetim bana somut bir forma sözü vermedi.', -5, 'bench');
          schedule(s, 'transferRequest', rint(6, 12), { playerId: p!.id });
          return result(T, 'Oyuncu ikna olmadı', `${N(p)} "Boş vaatler istemiyorum" diyerek görüşmeyi kesti. Menajeri transfer seçeneklerini araştırmaya başladı.`, 'bad', ['Moral -8', 'Güven -5']);
        },
      },
      {
        id: 'bench', label: 'Yedek kalacağını net söyle', hint: 'Güven ciddi düşer',
        resolve: (s, e) => {
          const T = 'Yedek kalan oyuncu'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Karar konusu kalmadı.', 'neutral');
          setMorale(p!, -12); addMemory(s, p!, 'Yönetim bana forma şansı verilmeyeceğini açıkça söyledi.', -8, 'bench');
          schedule(s, 'transferRequest', rint(5, 10), { playerId: p!.id });
          return result(T, 'Oyuncuya sert gerçek söylendi', `${N(p)} duyduklarına sert tepki verdi. Ayrılmak için gün sayıyor.`, 'bad', ['Moral -12', 'Güven -8']);
        },
      },
    ],
  },
  {
    id: 'rotationPromise', category: 'Kadro Yönetimi', icon: '⏳', weight: 0, cooldown: 0, storyOnly: true,
    title: (s, e) => `${N(pOf(s, e.playerId))} verdiğin sözü hatırlatıyor`,
    body: (s, e) => { const p = pOf(s, e.playerId); if (!p) return ''; return `${N(p)} kapına geldi: "İlk beş için sabırlı olmamı istemiştin. Hâlâ yedekteyim. Plan ne?" ${isStarter(s, p.id) ? 'Son maçlarda forma şansı buldu ama daha fazlasını istiyor.' : 'Sabrı tükenmek üzere.'}`; },
    choices: [
      {
        id: 'keep', label: 'Sözünü tut: ilk beşe al', hint: 'İlk beşe girer · Güven güçlenir',
        resolve: (s, e) => {
          const T = 'Verilen söz'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Konu kapandı.', 'neutral');
          const old = benchSwapIn(s, p!);
          setMorale(p!, 8); addMemory(s, p!, 'Verilen söz tutuldu; ilk beşe alındım ve yönetime güvenim arttı.', 8, 'promise_kept');
          const effects = ['İlk beşe girdi', 'Moral +8', 'Güven +8'];
          if (old) { setMorale(old, -3); addMemory(s, old, `${N(p)} ile rotasyon değişti; ben yedeğe düştüm.`, -2, 'benched'); effects.push(`${N(old)} yedeğe düştü · Moral -3`); }
          return result(T, 'Söz tutuldu', `${N(p)} sözünün arkasında durduğun için mutlu. Soyunma odasında yönetime güven arttı.`, 'good', effects);
        },
      },
      {
        id: 'later', label: 'Biraz daha bekle', hint: 'Güvene bağlı · Riskli',
        resolve: (s, e) => {
          const T = 'Verilen söz'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Konu kapandı.', 'neutral');
          if (p!.trust >= 55 && p!.personality.loyalty >= 55) {
            setMorale(p!, 1); addMemory(s, p!, 'Yönetim biraz daha sabretmemi istedi; güvenmeye devam ediyorum.', 1, 'promise');
            schedule(s, 'rotationPromise', rint(9, 14), { playerId: p!.id });
            return result(T, 'Oyuncu bir süre daha beklemeyi kabul etti', `${N(p)} sesini çıkarmadı ama gözünün üstünde kaşın var.`, 'neutral', ['Moral +1', 'Güven +1']);
          }
          setMorale(p!, -9); addMemory(s, p!, 'Verilen sözler tutulmadı; artık yönetime güvenmiyorum.', -8, 'promise_broken');
          schedule(s, 'transferRequest', rint(3, 7), { playerId: p!.id });
          return result(T, 'Oyuncunun sabrı taştı', `${N(p)} "Daha ne kadar bekleyeceğim?" diyerek odandan ayrıldı. Menajeriyle görüşmeye başladı.`, 'bad', ['Moral -9', 'Güven -8']);
        },
      },
      {
        id: 'break', label: 'Planı değiştirdiğini, yedek kalacağını söyle', hint: 'Güven düşer · Net karar',
        resolve: (s, e) => {
          const T = 'Verilen söz'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Konu kapandı.', 'neutral');
          setMorale(p!, -10); addMemory(s, p!, 'Bana verilen ilk beş sözü yönetim tarafından geri alındı.', -9, 'promise_broken');
          schedule(s, 'transferRequest', rint(3, 7), { playerId: p!.id });
          return result(T, 'Söz geri alındı', `${N(p)} karşısında sert bir gerçek buldu. Takımdaki geleceği artık belirsiz.`, 'bad', ['Moral -10', 'Güven -9']);
        },
      },
    ],
  },
  {
    id: 'transferRequest', category: 'Transfer', icon: EVENT_ICONS.ultimatum, weight: 0, cooldown: 0, storyOnly: true,
    title: (s, e) => `${N(pOf(s, e.playerId))} ayrılmak istiyor`,
    body: (s, e) => { const p = pOf(s, e.playerId); if (!p) return ''; return `${N(p)} menajeri aracılığıyla resmi transfer talebini iletti: "Bu kulüpte artık mutlu değilim. Ya şartlar değişir ya da ben giderim." Birkaç rakip kulüp oyuncuyla ilgileniyor. Kararın hem kadroyu hem de soyunma odasını etkileyecek.`; },
    choices: [
      {
        id: 'convince', label: 'İkna et: gelecek planını anlat', hint: 'Güven, sadakat ve kişiliğe bağlı',
        resolve: (s, e) => {
          const T = 'Transfer talebi'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Konu kapandı.', 'neutral');
          const ok = chance(clamp(0.28 + (p!.trust / 160) + p!.personality.loyalty / 350 + (p!.personality.professionalism - 50) / 500, 0.15, 0.86));
          if (ok) {
            setMorale(p!, 6); addMemory(s, p!, 'Ayrılmak istedim ama yönetim beni dinledi ve gelecek planına ikna etti.', 7, 'stayed');
            if (!isStarter(s, p!.id) && (p!.personality.ambition > 62 || p!.careerGoal === 'starter')) schedule(s, 'rotationPromise', rint(8, 14), { playerId: p!.id });
            return result(T, 'Oyuncu kalmaya ikna oldu', `${N(p)} bir kez daha denemeyi kabul etti. Ancak verdiğin sözleri takip edecek; güven yeniden kazanılmalı.`, 'good', ['Moral +6', 'Güven +7']);
          }
          setMorale(p!, -6); addMemory(s, p!, 'Ayrılmak istedim; yönetimin açıklamaları beni ikna etmedi.', -5, 'unconvinced');
          const buyers = s.teams.filter((t) => !t.isUser && t.transferBudget > p!.value * 0.7);
          if (buyers.length) {
            const buyer = pick(buyers);
            const fee = round500(p!.value * rnd(0.82, 1.15));
            s.incomingOffers.push({ id: uid(s, 'io'), playerId: p!.id, fromTeamId: buyer.id, fee, type: 'buy', expiresDay: s.day + 3 });
            addNews(s, 'Transfer', `${buyer.name}, ${N(p)} için resmi teklif yaptı`, `${money(fee)} karşılığında kalıcı transfer teklifi. 3 gün içinde yanıt verilmeli.`, 'neutral');
            return result(T, 'Oyuncu ikna olmadı; resmi teklif geldi', `${N(p)} kararlı. ${buyer.name} ${money(fee)} teklif etti. Teklif Transfer ekranında, 3 gün geçerli.`, 'bad', ['Moral -6', 'Güven -5', `Gelen teklif: ${buyer.short} · ${money(fee)}`]);
          }
          return result(T, 'Oyuncu ikna olmadı', `${N(p)} şimdilik kalmayı kabul etmedi ama elde somut teklif yok. Bir süre daha huzursuzluk sürebilir.`, 'bad', ['Moral -6', 'Güven -5']);
        },
      },
      {
        id: 'list', label: 'Transfer listesine koy', hint: 'Gelen teklifler artar · Moral düşer',
        resolve: (s, e) => {
          const T = 'Transfer talebi'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Konu kapandı.', 'neutral');
          setMorale(p!, -4); addMemory(s, p!, 'Transfer listesine konuldum; buradaki kariyerim bitiyor.', -3, 'listed');
          const buyers = s.teams.filter((t) => !t.isUser && t.transferBudget > p!.value * 0.65).sort((a, b) => b.reputation - a.reputation);
          const chosen = buyers.slice(0, 3);
          const offers: string[] = [];
          for (const buyer of chosen) {
            if (s.incomingOffers.some((o) => o.playerId === p!.id && o.fromTeamId === buyer.id)) continue;
            const fee = round500(p!.value * rnd(0.75, 1.05));
            s.incomingOffers.push({ id: uid(s, 'io'), playerId: p!.id, fromTeamId: buyer.id, fee, type: 'buy', expiresDay: s.day + 5 });
            offers.push(`${buyer.short}: ${money(fee)}`);
            addNews(s, 'Transfer', `${buyer.name}, ${N(p)} için teklif yaptı`, `Transfer listesine konan oyuncu için ${money(fee)} teklif. 5 gün geçerli.`, 'neutral');
          }
          return result(T, 'Oyuncu transfer listesine konuldu', offers.length ? `Piyasa hareketlendi. Gelen teklifler Transfer ekranında: ${offers.join(' · ')}.` : 'Şu an için somut teklif yok; transfer penceresinde alıcı çıkabilir.', 'neutral', ['Moral -4', 'Güven -3']);
        },
      },
      {
        id: 'release', label: 'Sözleşmesini feshet, gitmesine izin ver', hint: 'Kadro küçülür · Tazminat yok',
        resolve: (s, e) => {
          const T = 'Transfer talebi'; const p = pOf(s, e.playerId); const user = getUserTeam(s);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Konu kapandı.', 'neutral');
          if (user.playerIds.length <= 5) return result(T, 'Kadro yetersiz', 'Ayrılırsa 5 oyuncunun altına düşersin. Önce yeni oyuncu bulmalısın.', 'bad');
          if (p!.loanOwnerId) return result(T, 'Kiralık oyuncu', 'Kiralık oyuncunun sözleşmesi feshedilemez.', 'bad');
          user.playerIds = user.playerIds.filter((id) => id !== p!.id);
          p!.teamId = null; p!.contractUntil = s.season; p!.previousTeams.unshift(user.name);
          addMemory(s, p!, 'Transfer talebim kabul edildi ve sözleşmem feshedildi.', -2, 'released');
          if (!s.archivePlayerIds.includes(p!.id)) s.archivePlayerIds.push(p!.id);
          for (const id of user.playerIds) {
            const o = s.players[id];
            if (o && getRelation(s, o.id, p!.id) > 66) addMemory(s, o, `${N(p)} ile yollarımız ayrıldı; bu kararı doğru bulmuyorum.`, -2, 'release_friend');
          }
          ensureRelations(s); fillLineup(s); ensureUserRoster(s);
          addNews(s, 'Transfer', `${user.name}, ${N(p)} ile yollarını ayırdı`, 'Oyuncunun transfer talebi kabul edildi; sözleşmesi feshedildi.', 'neutral');
          addHistory(s, 'departure', `${N(p)} kulüpten ayrıldı`, 'Transfer talebi üzerine sözleşmesi feshedildi.', 'neutral');
          return result(T, 'Oyuncu serbest bırakıldı', `${N(p)} kulüpten ayrıldı. Kadron eksik kaldı; yerine oyuncu bakmalısın.`, 'neutral', [`Kadrodan ayrıldı: ${N(p)}`, 'Tazminat ödenmedi']);
        },
      },
    ],
  },
  {
    id: 'oldFriend', category: 'Transfer', icon: EVENT_ICONS.friend, weight: 0.85, cooldown: 30,
    condition: (s) => s.day >= 18,
    select: (s) => {
      const pool = s.archivePlayerIds.map((id) => s.players[id]).filter((p): p is Player => !!p && !p.retired && p.teamId === null && !p.isAcademy && !p.loanOwnerId && p.age <= 33);
      return pool.length ? { playerId: pick(pool).id } : null;
    },
    title: (s, e) => `Eski dost ${N(pOf(s, e.playerId))} geri dönmek istiyor`,
    body: (s, e) => { const p = pOf(s, e.playerId); if (!p) return ''; return `Bir zamanlar kulübümüzde oynayan ${p.name} kapına geldi. Şu an serbest ve "Burada doğru şeylerin parçasıydım; geri dönmek istiyorum" diyor. ${p.age} yaşında, ${ROLE_LABEL[p.role]} oynuyor. Mutfağımızı, soyunma odamızı ve eski arkadaşlarını özlüyor.`; },
    choices: [
      {
        id: 'sign', label: 'Geri getir (1 yıllık sözleşme)', hint: (s, e) => { const p = pOf(s, e.playerId); return p ? `İmza bonusu: ${money(round500(p.value * 0.03))} · Haftalık ~${money(Math.max(400, round50(calcSalary(p) * (p.personality.loyalty > 62 ? 0.88 : 1))))}` : ''; },
        resolve: (s, e) => {
          const T = 'Eski dostun dönüşü'; const p = pOf(s, e.playerId); const user = getUserTeam(s);
          if (!p || p.teamId !== null) return result(T, 'Fırsat kaçtı', 'Oyuncu artık başka bir kulüpte veya emekli oldu.', 'neutral');
          if (user.playerIds.length >= 10) return result(T, 'Kadro kontenjanı dolu', 'A takımda yer yok; oyuncuya durumu nazikçe anlattın.', 'bad');
          const bonus = round500(p.value * 0.03);
          if (s.budget < bonus) return result(T, 'Bütçe yetersiz', 'İmza bonusu için bütçe yok. Oyuncu anlayışla karşıladı ama teklifi kabul edemedi.', 'bad');
          addLedger(s, `İmza bonusu: ${p.name}`, -bonus, 'transfer');
          p.teamId = user.id; p.loanOwnerId = null; p.loanEndSeason = null;
          p.salary = Math.max(400, round50(calcSalary(p) * (p.personality.loyalty > 62 ? 0.88 : 1)));
          p.contractUntil = s.season + 1; p.knowledge = Math.max(p.knowledge, 90);
          setMorale(p, 12); addMemory(s, p, 'Eski kulübüme geri döndüm; burada geçirdiğim günleri hiç unutmadım.', 10, 'returned');
          user.playerIds.push(p.id); ensureRelations(s, p.id); fillLineup(s);
          for (const other of getMainPlayers(s, user.id)) {
            if (other.id !== p.id && getRelation(s, other.id, p.id) >= 58) changeRelation(s, other.id, p.id, 4);
          }
          addNews(s, 'Transfer', `Eski dost ${N(p)} geri döndü`, `${p.name} ile 1 yıllık sözleşme imzalandı. Haftalık ${money(p.salary)}.`, 'good');
          addHistory(s, 'transfer', `${N(p)} kulübe geri döndü`, `Serbest oyuncu olarak 1 yıllık sözleşme imzaladı.`, 'good');
          return result(T, 'Eski dost evine döndü', `${p.name} yeniden kulübümüzde. Sadakati ve tecrübesiyle soyunma odasına olumlu katkı yapması bekleniyor.`, 'good', [`Kadroya katıldı: ${N(p)}`, 'Moral +12', `Bütçe -${money(bonus)}`, `Haftalık ücret: ${money(p.salary)}`]);
        },
      },
      {
        id: 'trial', label: 'Deneme antrenmanına çağır', hint: 'Ücretsiz · Bir hafta sonra tekrar karar ver',
        resolve: (s, e) => {
          const T = 'Eski dostun dönüşü'; const p = pOf(s, e.playerId);
          if (!p) return result(T, 'Oyuncu bulunamadı', 'Dosyalar karışmış.', 'neutral');
          p.form = clamp(p.form + 6, 0, 100);
          schedule(s, 'oldFriendReturn', rint(6, 9), { playerId: p.id });
          return result(T, 'Deneme antrenmanı planlandı', `${N(p)} bir hafta takımla antrenmana çıkacak. Sonrasında karar vermen için tekrar kapına gelecek.`, 'neutral', ['Bir hafta içinde yeni karar gerekli']);
        },
      },
      {
        id: 'decline', label: 'Nazikçe reddet', hint: 'Kadro değişmez',
        resolve: () => result('Eski dostun dönüşü', 'Geçmişte kaldı', 'Oyuncuya kulübün mevcut planında yer olmadığını nazikçe anlattın. Anlayışla karşıladı ve yoluna devam etti.', 'neutral', []),
      },
    ],
  },
  {
    id: 'oldFriendReturn', category: 'Transfer', icon: EVENT_ICONS.friend, weight: 0, cooldown: 0, storyOnly: true,
    title: (s, e) => `${N(pOf(s, e.playerId))} deneme antrenmanından sonra karar bekliyor`,
    body: (s, e) => { const p = pOf(s, e.playerId); if (!p) return ''; return `${N(p)} bir hafta takımla çalıştı. Antrenörler formunun iyi olduğunu, soyunma odasına uyum sağladığını söylüyor. Şimdi sözleşme imzalamak ya da onu yolcu etmek senin elinde.`; },
    choices: [
      {
        id: 'sign', label: 'Sözleşmeyi imzala', hint: (s, e) => { const p = pOf(s, e.playerId); return p ? `İmza bonusu: ${money(round500(p.value * 0.03))} · 1 yıllık` : ''; },
        resolve: (s, e) => {
          const T = 'Deneme sonu kararı'; const p = pOf(s, e.playerId); const user = getUserTeam(s);
          if (!p || p.teamId !== null) return result(T, 'Oyuncu artık müsait değil', 'Deneme sonrası başka bir kulüple anlaşmış olabilir.', 'neutral');
          if (user.playerIds.length >= 10) return result(T, 'Kadro kontenjanı dolu', 'A takımda yer yok; oyuncuya durumu anlattın.', 'bad');
          const bonus = round500(p.value * 0.03);
          if (s.budget < bonus) return result(T, 'Bütçe yetersiz', 'İmza bonusu için bütçe yok.', 'bad');
          addLedger(s, `İmza bonusu: ${p.name}`, -bonus, 'transfer');
          p.teamId = user.id; p.loanOwnerId = null; p.loanEndSeason = null;
          p.salary = Math.max(400, round50(calcSalary(p) * (p.personality.loyalty > 62 ? 0.88 : 1)));
          p.contractUntil = s.season + 1; p.knowledge = Math.max(p.knowledge, 90); setMorale(p, 12);
          addMemory(s, p, 'Deneme antrenmanının ardından eski kulübüme döndüm.', 9, 'returned');
          user.playerIds.push(p.id); ensureRelations(s, p.id); fillLineup(s);
          addNews(s, 'Transfer', `${N(p)} deneme sonrası imzayı attı`, `${p.name} ile 1 yıllık sözleşme imzalandı.`, 'good');
          return result(T, 'Eski dost kadroya katıldı', `${p.name} deneme antrenmanını geçti ve 1 yıllık sözleşmeyi imzaladı.`, 'good', [`Kadroya katıldı: ${N(p)}`, `Bütçe -${money(bonus)}`, `Haftalık ücret: ${money(p.salary)}`]);
        },
      },
      { id: 'no', label: 'Yolcu et', resolve: () => result('Deneme sonu kararı', 'Deneme yeterli görülmedi', 'Oyuncuya teşekkür edildi ve serbest bırakıldı. Yolu açık olsun.', 'neutral', []) },
    ],
  },
  {
    id: 'socialMedia', category: 'Medya', icon: EVENT_ICONS.social, weight: 1.0, cooldown: 18,
    select: (s) => { const p = randomPlayer(s, (x) => x.personality.ego >= 55 || x.popularity >= 45); return p ? { playerId: p.id } : null; },
    condition: (s) => s.day >= 3,
    title: (s, e) => `${N(pOf(s, e.playerId))} sosyal medyada olay çıkardı`,
    body: (s, e) => { const p = pOf(s, e.playerId); if (!p) return ''; return `${N(p)} rakip takımın yıldızına gönderme yapan bir paylaşım yaptı. Kısa sürede binlerce etkileşim aldı; taraftarlar ikiye bölündü. Rakipler bunu malzeme yapmaya hazırlanıyor.`; },
    choices: [
      {
        id: 'defend', label: 'Oyuncunu savun', hint: 'Popülerliğe bağlı · Taraftarı arttırabilir',
        resolve: (s, e) => {
          const T = 'Sosyal medya paylaşımı'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Açıklama yapılmadı.', 'neutral');
          if (p!.popularity >= 50 || p!.form >= 72) {
            s.fans = Math.round(s.fans * 1.015); setMorale(p!, 5); addMemory(s, p!, 'Yönetim sosyal medyada beni savundu; kendimi değerli hissettim.', 4, 'backed');
            return result(T, 'Taraftarlar paylaşımı sahiplendi', `Yönetim ${N(p)}'in arkasında durdu. Paylaşım kısa sürede kulübün lehine döndü; etkileşim ve taraftar sayısı arttı.`, 'good', ['Taraftar +1,5%', 'Moral +5', 'Güven +4']);
          }
          s.fans = Math.round(s.fans * 0.992); setMorale(p!, 2);
          return result(T, 'Destek beklenen etkiyi yaratmadı', `${N(p)}'i savunan açıklama bazı taraftarlarca samimiyetsiz bulundu. Küçük bir tepki dalgası oluştu.`, 'neutral', ['Taraftar -0,8%', 'Moral +2']);
        },
      },
      {
        id: 'apology', label: 'Kamuoyu önünde özür dile ve para cezası kes', hint: 'İmajı korur · Oyuncu küser',
        resolve: (s, e) => {
          const T = 'Sosyal medya paylaşımı'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Açıklama yapılmadı.', 'neutral');
          const fine = round50(p!.salary * 0.5);
          addLedger(s, 'Disiplin cezası geliri', fine, 'other');
          s.fans = Math.round(s.fans * 1.008); setMorale(p!, -5);
          addMemory(s, p!, 'Sosyal medya paylaşımım yüzünden kamuoyu önünde cezalandırıldım.', -4, 'fine');
          return result(T, 'Kulüp imajı korundu', 'Resmi özür açıklaması yayımlandı. Taraftarlar kulübün duruşunu takdir etti; oyuncu ise cezayı içerledi.', 'neutral', ['Taraftar +0,8%', 'Moral -5', 'Güven -4', `Kasaya +${money(fine)}`]);
        },
      },
      {
        id: 'training', label: 'Medya eğitimi ver', hint: 'Uzun vadeli profesyonellik artışı',
        resolve: (s, e) => {
          const T = 'Sosyal medya paylaşımı'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Açıklama yapılmadı.', 'neutral');
          p!.personality.professionalism = clamp(p!.personality.professionalism + 3, 0, 99);
          setMorale(p!, 1); addMemory(s, p!, 'Sosyal medya paylaşımım sonrası medya eğitimi aldım.', 1, 'media_training');
          return result(T, 'Olay tatlıya bağlandı', `${N(p)} medya eğitimine katıldı; paylaşımını sildi. Kriz büyümeden kapandı.`, 'good', ['Profesyonellik +3', 'Moral +1']);
        },
      },
    ],
  },
  {
    id: 'personalProblem', category: 'Oyuncu Sorunları', icon: EVENT_ICONS.personal, weight: 0.85, cooldown: 20,
    select: (s) => { const p = randomPlayer(s, () => true); return p ? { playerId: p.id } : null; },
    condition: (s) => s.day >= 4,
    title: (s, e) => `${N(pOf(s, e.playerId))} ailesiyle ilgili acil izin istiyor`,
    body: (s, e) => { const p = pOf(s, e.playerId); if (!p) return ''; return `${N(p)} sabah antrenmanına gelmedi. Daha sonra aradı: Ailesinde acil bir sağlık sorunu var, birkaç gün yanlarında olmak istiyor. Sesi titriyor. Ne kadar destek olacağın hem kendisini hem de takımı etkileyecek.`; },
    choices: [
      {
        id: 'allow', label: 'İzin ver, takım olarak yanında olduğunu söyle', hint: 'Moral ve güven artar · Form hafif düşer',
        resolve: (s, e) => {
          const T = 'Ailevi sorun'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Konu kapandı.', 'neutral');
          setMorale(p!, 9); setFatigue(p!, -15); setForm(p!, -1);
          addMemory(s, p!, 'Zor günümde yönetim bana izin verdi ve destek oldu; bunu unutmayacağım.', 9, 'support');
          return result(T, 'Oyuncuya destek olundu', `${N(p)} iznini kullandı ve üç gün sonra daha güçlü döndü. Bu jest, kulübe olan bağlılığını pekiştirdi.`, 'good', ['Moral +9', 'Güven +9', 'Yorgunluk -15', 'Form -1']);
        },
      },
      {
        id: 'deny', label: 'Reddet: maçlar kritik', hint: 'Profesyonelliğe bağlı · Ciddi risk',
        resolve: (s, e) => {
          const T = 'Ailevi sorun'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Konu kapandı.', 'neutral');
          if (p!.personality.professionalism >= 75) {
            setMorale(p!, -5); addMemory(s, p!, 'Ailevi sorunumda izin istedim, reddedildi; profesyonellik gereği takımla kaldım.', -3, 'support_denied');
            return result(T, 'Oyuncu profesyonelce devam etti', `${N(p)} izin verilmemesine üzüldü ama takımı yalnız bırakmadı. Yine de bu olay aklının bir köşesinde kalacak.`, 'neutral', ['Moral -5', 'Güven -3']);
          }
          setMorale(p!, -11); setForm(p!, -5); addMemory(s, p!, 'Ailevi sorunumda izin verilmedi; kafam burada değil.', -8, 'support_denied');
          schedule(s, 'transferRequest', rint(8, 15), { playerId: p!.id });
          return result(T, 'Oyuncu performansı etkilendi', `${N(p)} antrenmanlarda dikkatsiz ve isteksiz. Sorunu kafasından atamıyor; takımdaki geleceğini sorgulamaya başladı.`, 'bad', ['Moral -11', 'Güven -8', 'Form -5']);
        },
      },
      {
        id: 'fly', label: 'Uçak biletini kulüp karşılasın', hint: 'Maliyet: $1.200 · En güçlü destek',
        resolve: (s, e) => {
          const T = 'Ailevi sorun'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Konu kapandı.', 'neutral');
          if (s.budget < 1200) return result(T, 'Bütçe yetersiz', 'Bilet için nakit yok. Oyuncuya izin verildi ama masrafı karşılanamadı.', 'bad');
          addLedger(s, `Uçak bileti: ${p!.name}`, -1200, 'other');
          setMorale(p!, 13); setFatigue(p!, -18); setForm(p!, -1);
          addMemory(s, p!, 'Ailevi sorunumda kulüp uçak biletimi karşıladı; kendimi ailenin parçası gibi hissettim.', 12, 'support');
          return result(T, 'Oyuncu kendini ailenin parçası gibi hissetti', `${N(p)} ailesinin yanına gitti, sorunu çözdü ve ekstra motive döndü. Soyunma odası bu jesti konuşuyor.`, 'good', ['Moral +13', 'Güven +12', 'Yorgunluk -18', 'Bütçe -$1.200']);
        },
      },
    ],
  },
  {
    id: 'wageRequest', category: 'Sözleşme', icon: EVENT_ICONS.contract, weight: 1.0, cooldown: 26,
    select: (s) => {
      const pool = rosterAll(s).filter((p) => (p.contractUntil - s.season <= 1 || p.salary < calcSalary(p) * 0.92) && !p.loanOwnerId);
      return pool.length ? { playerId: pick(pool).id } : null;
    },
    condition: (s) => s.day >= 14,
    title: (s, e) => `${N(pOf(s, e.playerId))} maaş artışı istiyor`,
    body: (s, e) => { const p = pOf(s, e.playerId); if (!p) return ''; return `${N(p)} menajeriyle odana geldi. Performansının karşılığını aldığını düşünmüyor: "Haftalık ${money(p.salary)} kazanıyorum. Piyasada benim seviyemdeki oyuncular daha fazlasını alıyor." Talebi net: zam ya da geleceğini başka yerde aramak.`; },
    choices: [
      {
        id: 'raise', label: 'Zam yap (%20)', hint: (s, e) => { const p = pOf(s, e.playerId); return p ? `Yeni haftalık ücret: ${money(round50(p.salary * 1.2))}` : ''; },
        resolve: (s, e) => {
          const T = 'Maaş artışı talebi'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Konu kapandı.', 'neutral');
          const old = p!.salary; p!.salary = round50(p!.salary * 1.2);
          setMorale(p!, 8); addMemory(s, p!, `Maaş artışı talebim kabul edildi; haftalık ücretim ${money(old)} seviyesinden ${money(p!.salary)} seviyesine çıktı.`, 8, 'raise');
          return result(T, 'Zam talebi kabul edildi', `${N(p)} yeni sözleşme şartlarından çok memnun. Bağlılığı arttı; ancak haftalık gider de yükseldi.`, 'good', [`Haftalık ücret ${money(old)} → ${money(p!.salary)}`, 'Moral +8', 'Güven +8']);
        },
      },
      {
        id: 'reject', label: 'Talebi reddet', hint: 'Güven düşer · Tepki kişiliğe bağlı · Gelecekte gündeme gelebilir',
        resolve: (s, e) => {
          const T = 'Maaş artışı talebi'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Konu kapandı.', 'neutral');
          addMemory(s, p!, `Maaş artışı talebim reddedildi; haftalık ${money(p!.salary)} ile devam ediyorum.`, -7, 'raise_denied');
          if (p!.personality.professionalism >= 65 && p!.personality.ambition < 75) {
            setMorale(p!, -3);
            return result(T, 'Oyuncu profesyonelce kabul etti', `${N(p)} kararına saygı duyduğunu söyledi ama hayal kırıklığını gizleyemedi. Bu olayı gelecekte hatırlayacak.`, 'neutral', ['Güven -7', 'Moral -3']);
          }
          setMorale(p!, -8);
          let later = '';
          if (p!.personality.ambition >= 62 || p!.careerGoal === 'money') {
            if (chance(0.45)) { schedule(s, 'transferRequest', rint(9, 18), { playerId: p!.id }); later = ' Menajeri başka kulüplerle görüşmeye başladı.'; }
          }
          return result(T, 'Oyuncu talebine karşılık bulamadı', `${N(p)} görüşmeyi soğuk bir tonda bitirdi.${later}`, 'bad', ['Güven -7', 'Moral -8']);
        },
      },
      {
        id: 'bonus', label: 'Performans primi öner (ikramiye maç başına)', hint: 'Sabit maaş artmaz · Hırslı oyuncu kabul edebilir',
        resolve: (s, e) => {
          const T = 'Maaş artışı talebi'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Konu kapandı.', 'neutral');
          if (p!.personality.ambition >= 58 && p!.form >= 58) {
            setMorale(p!, 3); addMemory(s, p!, 'Maaş zammı yerine performans primi anlaşması yaptık; kendimi kanıtlayacağım.', 2, 'bonus_deal');
            return result(T, 'Prim anlaşması yapıldı', `${N(p)} "Kendimi kanıtlayayım, sonra yine konuşuruz" dedi. Sabit maaş artmadı; oyuncu moral buldu.`, 'neutral', ['Moral +3', 'Güven +2']);
          }
          setMorale(p!, -2); addMemory(s, p!, 'Maaş zammı yerine prim önerildi; bunu yeterli bulmadım.', -3, 'bonus_rejected');
          return result(T, 'Prim teklifi yetersiz bulundu', `${N(p)} "Ben düzenli gelir istiyorum, bahşiş değil" diyerek teklifi geri çevirdi.`, 'bad', ['Güven -3', 'Moral -2']);
        },
      },
    ],
  },
  {
    id: 'poachAttempt', category: 'Transfer', icon: EVENT_ICONS.agent, weight: 0.95, cooldown: 22,
    select: (s) => {
      const p = randomPlayer(s, (x) => !x.loanOwnerId && (x.morale < 56 || x.trust < 50));
      if (!p) return null;
      const buyers = s.teams.filter((t) => !t.isUser && t.transferBudget > p.value * 0.75 && t.reputation >= Math.max(35, getUserTeam(s).reputation - 4));
      return buyers.length ? { playerId: p.id, rivalTeamId: pick(buyers).id } : null;
    },
    condition: (s) => s.day >= 10,
    title: (s, e) => `${getTeam(s, e.rivalTeamId as string)?.name ?? 'Rakip kulüp'}, ${N(pOf(s, e.playerId))} için nabız yokluyor`,
    body: (s, e) => { const p = pOf(s, e.playerId); const r = e.rivalTeamId ? getTeam(s, e.rivalTeamId) : null; if (!p || !r) return ''; return `${N(p)} takımda mutlu olmadığını hissettiriyor. ${r.name} menajeri aracılığıyla oyuncuya "Seni daha iyi bir projede bekliyoruz" mesajı göndermiş. Ortada henüz resmi teklif yok ama rüzgârı tersine çevirmek senin elinde.`; },
    choices: [
      {
        id: 'raise', label: 'Maaşını artır (%15) ve kalmasını iste', hint: (s, e) => { const p = pOf(s, e.playerId); return p ? `Yeni haftalık ücret: ${money(round50(p.salary * 1.15))}` : ''; },
        resolve: (s, e) => {
          const T = 'Rakip kulüp ilgisi'; const p = pOf(s, e.playerId); const r = e.rivalTeamId ? getTeam(s, e.rivalTeamId) : null;
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Konu kapandı.', 'neutral');
          const old = p!.salary; p!.salary = round50(p!.salary * 1.15); setMorale(p!, 8);
          addMemory(s, p!, `${r?.name ?? 'Rakip kulüp'} benimle ilgilendi; yönetim maaşımı artırıp beni tuttu.`, 6, 'raise');
          return result(T, 'Oyuncu kulüpte kaldı', `${N(p)} teklifi geri çevirdi ve ${money(old)} olan haftalık ücreti ${money(p!.salary)} seviyesine çıktı. ${r?.name ?? 'Rakip'} şimdilik geri çekildi.`, 'good', [`Haftalık ücret ${money(old)} → ${money(p!.salary)}`, 'Moral +8', 'Güven +6']);
        },
      },
      {
        id: 'promise', label: 'Kariyer planı sun, forma sözü ver', hint: 'Söz verilmiş olur · Riskli',
        resolve: (s, e) => {
          const T = 'Rakip kulüp ilgisi'; const p = pOf(s, e.playerId); const r = e.rivalTeamId ? getTeam(s, e.rivalTeamId) : null;
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulübpte değil', 'Konu kapandı.', 'neutral');
          schedule(s, 'rotationPromise', rint(8, 13), { playerId: p!.id });
          setMorale(p!, 3); addMemory(s, p!, `${r?.name ?? 'Rakip kulüp'} ilgisine rağmen yönetimin kariyer planına güvenip kaldım.`, 2, 'promise');
          return result(T, 'Oyuncu bir şans daha vermeyi kabul etti', `${N(p)} "Anlattıkların mantıklı, bir kez daha deneyeyim" dedi. ${r?.name ?? 'Rakip kulüp'} kapıyı tamamen kapatmadı.`, 'neutral', ['Moral +3', 'Güven +2', 'Verilen sözler takip edilecek']);
        },
      },
      {
        id: 'ignore', label: 'İlgilenme, oyuncu kararını kendi versin', hint: 'Sonuç oyuncunun karakterine bağlı',
        resolve: (s, e) => {
          const T = 'Rakip kulüp ilgisi'; const p = pOf(s, e.playerId); const r = e.rivalTeamId ? getTeam(s, e.rivalTeamId) : null;
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Konu kapandı.', 'neutral');
          if (p!.personality.loyalty >= 62 && p!.personality.professionalism >= 55) {
            setMorale(p!, 2); addMemory(s, p!, 'Rakip kulübün ilgisine rağmen kulübüme sadık kaldım.', 2, 'loyal');
            return result(T, 'Oyuncu sadakatini gösterdi', `${N(p)} "Burada sözleşmem var, kafamı karıştırmayın" diyerek ${r?.name ?? 'rakibi'} geri çevirdi.`, 'good', ['Moral +2', 'Güven +2']);
          }
          setMorale(p!, -6); addMemory(s, p!, 'Rakip kulübün ilgisine yönetim kayıtsız kaldı; kendimi değersiz hissettim.', -5, 'ignored');
          schedule(s, 'transferRequest', rint(5, 10), { playerId: p!.id });
          return result(T, 'Oyuncu kendini değersiz hissetti', `${N(p)} "Yönetim benimle hiç ilgilenmedi" diyerek ${r?.name ?? 'rakiple'} görüşmeleri ilerletti.`, 'bad', ['Moral -6', 'Güven -5']);
        },
      },
    ],
  },
  {
    id: 'streamOffer', category: 'Sponsorluk', icon: EVENT_ICONS.stream, weight: 0.8, cooldown: 26,
    select: (s) => { const p = randomPlayer(s, (x) => x.popularity >= 35); return p ? { playerId: p.id } : null; },
    condition: (s) => s.day >= 6,
    title: (s, e) => `Yayın platformu ${N(pOf(s, e.playerId))} için teklif getirdi`,
    body: (s, e) => { const p = pOf(s, e.playerId); if (!p) return ''; return `Büyük bir yayın platformu, ${N(p)}'e özel bir yayın sözleşmesi öneriyor: ayda ${money(6000)} ek gelir. Ancak düzenli yayınlar antrenman ve dinlenme saatlerini işgal edecek. Oyuncu heyecanlı; kararı kulüp verecek.`; },
    choices: [
      {
        id: 'allow', label: 'İzin ver, gelirin bir kısmı kulübe gelsin', hint: '~4 haftada $4.000 gelir · Yorgunluk ve antrenman riski',
        resolve: (s, e) => {
          const T = 'Yayın sözleşmesi'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulübpte değil', 'Konu kapandı.', 'neutral');
          addLedger(s, 'Yayın geliri payı', 4000, 'income');
          setFatigue(p!, 8); setMorale(p!, 5);
          if (chance(0.35)) { p!.attrs.mechanics = clamp(p!.attrs.mechanics - rnd(0.5, 1.3), 20, 97); addMemory(s, p!, 'Yayınlar antrenmanlarımdan çaldı; mekanik olarak biraz geriledim.', -1, 'stream'); return result(T, 'Yayınlar oyuncuyu yordu', `${N(p)} ek gelirden memnun ama uykusuzluk ve düzensiz antrenman performansına yansıdı.`, 'neutral', ['Kasaya +$4.000', 'Moral +5', 'Yorgunluk +8', 'Mekanik -1']); }
          addMemory(s, p!, 'Yayın sözleşmesi yaptım; kulüp gelirin bir kısmını aldı, ben de motive oldum.', 2, 'stream');
          return result(T, 'Yayın anlaşması kazançlı çıktı', `${N(p)} yayınlarını antrenman düzenini bozmadan sürdürüyor. Kulüp ek gelir elde etti, oyuncu mutlu.`, 'good', ['Kasaya +$4.000', 'Moral +5', 'Yorgunluk +8']);
        },
      },
      {
        id: 'limited', label: 'Sınırlı izin ver: haftada en fazla 2 yayın', hint: 'Daha az gelir · Düşük risk',
        resolve: (s, e) => {
          const T = 'Yayın sözleşmesi'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Konu kapandı.', 'neutral');
          addLedger(s, 'Yayın geliri payı', 1500, 'income'); setMorale(p!, 2); setFatigue(p!, 2);
          return result(T, 'Dengeli bir anlaşma yapıldı', `${N(p)} haftada iki yayınla sınırlı kalmayı kabul etti. Gelir daha az ama antrenman düzeni korunuyor.`, 'good', ['Kasaya +$1.500', 'Moral +2']);
        },
      },
      {
        id: 'deny', label: 'Reddet: odak tamamen oyunda kalsın', hint: 'Disiplin korunur · Moral düşebilir',
        resolve: (s, e) => {
          const T = 'Yayın sözleşmesi'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Konu kapandı.', 'neutral');
          if (p!.personality.professionalism >= 60) { setMorale(p!, -1); return result(T, 'Oyuncu kararı anlayışla karşıladı', `${N(p)} biraz üzüldü ama takım hedeflerine odaklanmanın daha önemli olduğunu kabul etti.`, 'neutral', ['Moral -1']); }
          setMorale(p!, -5); addMemory(s, p!, 'Yayın sözleşmesi teklifim kulüp tarafından reddedildi; ek gelir fırsatını kaçırdım.', -3, 'stream_denied');
          return result(T, 'Oyuncu fırsatı kaçırdı', `${N(p)} teklifin reddedilmesine üzüldü. "Bu parayı başka yerde kazanabilirim" dedi.`, 'bad', ['Moral -5', 'Güven -3']);
        },
      },
    ],
  },
  {
    id: 'burnout', category: 'Sağlık', icon: EVENT_ICONS.injury, weight: 1.0, cooldown: 16,
    select: (s) => { const p = randomPlayer(s, (x) => x.fatigue >= 64 || x.morale <= 38); return p ? { playerId: p.id } : null; },
    condition: (s) => s.day >= 6,
    title: (s, e) => `${N(pOf(s, e.playerId))} tükenmişlik belirtileri gösteriyor`,
    body: (s, e) => { const p = pOf(s, e.playerId); if (!p) return ''; return `Performans ekibi ${N(p)}'te ciddi yorgunluk ve isteksizlik belirtileri görüyor. Oyuncu son günlerde antrenmanlarda durgun, ekran başında dalgın. Devam ederse sakatlık ya da ciddi form kaybı riski var.`; },
    choices: [
      {
        id: 'rest', label: '2 gün zorunlu dinlenme ver', hint: 'Yorgunluk azalır · Kısa süreli antrenman kaybı',
        resolve: (s, e) => {
          const T = 'Tükenmişlik'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Konu kapandı.', 'neutral');
          s.training.playerIntensity[p!.id] = 'rest';
          setFatigue(p!, -22); setMorale(p!, 5);
          addMemory(s, p!, 'Tükenmişlik belirtilerim görüldü ve dinlenmem sağlandı; kendimi toparladım.', 4, 'rest');
          return result(T, 'Oyuncu dinlenmeye alındı', `${N(p)} iki gün boyunca antrenmandan uzak kaldı; plana göre dinlenme olarak işaretlendi. Yorgunluğu belirgin azaldı.`, 'good', ['Yorgunluk -22', 'Moral +5', 'Antrenman planında "Dinlenme" olarak işaretlendi']);
        },
      },
      {
        id: 'push', label: 'Devam et: takımın sana ihtiyacı var', hint: 'Riskli · Karakterine bağlı',
        resolve: (s, e) => {
          const T = 'Tükenmişlik'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Konu kapandı.', 'neutral');
          if (p!.personality.professionalism >= 65 && p!.fatigue < 82) {
            setMorale(p!, -2); setFatigue(p!, 4);
            return result(T, 'Oyuncu dişini sıktı', `${N(p)} "Takım için devam ederim" dedi ve antrenmana çıktı. Performansı şimdilik ayakta ama risk geçmedi.`, 'neutral', ['Moral -2', 'Yorgunluk +4']);
          }
          const injured = p!.fatigue >= 78 || chance(0.4);
          if (injured) {
            p!.injuryWeeks = rint(1, 3); setFatigue(p!, -8); setMorale(p!, -3);
            addNews(s, 'Sağlık', `${N(p)} sakatlandı`, `Tükenmişlik göz ardı edildi; oyuncu ${p!.injuryWeeks} hafta sahalardan uzak kalacak.`, 'bad');
            return result(T, 'Risk gerçeğe dönüştü: sakatlık', `${N(p)} antrenmanda zorlanırken sakatlandı. Sağlık ekibi ${p!.injuryWeeks} haftalık istirahat raporu verdi; ilk beşte yeri boş kaldı.`, 'bad', [`Sakatlık: ${p!.injuryWeeks} hafta`, 'Moral -3']);
          }
          setMorale(p!, -5); setForm(p!, -4);
          return result(T, 'Oyuncu tükenmiş halde devam ediyor', `${N(p)} antrenmanı tamamladı ama performansı düştü. Bu şekilde devam ederse sakatlık kapıda.`, 'bad', ['Moral -5', 'Form -4']);
        },
      },
      {
        id: 'psych', label: 'Psikolog ve fizyoterapist ile özel program', hint: 'Maliyet: $800 · Uzun vadeli toparlanma',
        resolve: (s, e) => {
          const T = 'Tükenmişlik'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Konu kapandı.', 'neutral');
          if (s.budget < 800) return result(T, 'Bütçe yetersiz', 'Özel program için bütçe ayrılamadı. Sağlık ekibi mevcut imkânlarla yetinmek zorunda.', 'bad');
          addLedger(s, `Özel sağlık programı: ${p!.name}`, -800, 'other');
          setFatigue(p!, -14); setMorale(p!, 7);
          p!.personality.stressTolerance = clamp(p!.personality.stressTolerance + 3, 0, 99);
          addMemory(s, p!, 'Tükenmişliğim için kulüp özel bir toparlanma programı hazırladı; kendimi yeniden iyi hissediyorum.', 6, 'recovery');
          return result(T, 'Özel toparlanma programı başladı', `${N(p)} fizyoterapist ve psikolog eşliğinde kişiye özel bir programa başladı. Hem fiziksel hem zihinsel olarak toparlanıyor.`, 'good', ['Yorgunluk -14', 'Moral +7', 'Stres Toleransı +3', 'Bütçe -$800']);
        },
      },
    ],
  },
  {
    id: 'mentor', category: 'Oyuncu Gelişimi', icon: EVENT_ICONS.mentor, weight: 0.85, cooldown: 24,
    select: (s) => {
      const ps = rosterAll(s);
      const young = ps.filter((p) => p.age <= 21).sort((a, b) => overall(a) - overall(b))[0];
      const vets = ps.filter((p) => p.age >= 26 && p.id !== young?.id && p.personality.leadership >= 45);
      return young && vets.length ? { playerId: young.id, otherPlayerId: pick(vets).id } : null;
    },
    title: (s, e) => `${N(pOf(s, e.playerId))}, ${N(pOf(s, e.otherPlayerId))} ile duo antrenman yapmak istiyor`,
    body: (s, e) => { const y = pOf(s, e.playerId), v = pOf(s, e.otherPlayerId); if (!y || !v) return ''; return `Genç yetenek ${N(y)}, deneyimli takım arkadaşı ${N(v)}'i örnek alıyor. Birlikte duo antrenman yapmak istiyorlar. Bu birliktelik genç oyuncunun gelişimini hızlandırabilir, aynı zamanda ikili arasındaki bağı güçlendirebilir.`; },
    choices: [
      {
        id: 'duo', label: 'Birlikte çalışmalarına izin ver', hint: 'Genç oyuncu gelişir · İlişki güçlenir',
        resolve: (s, e) => {
          const T = 'Mentorluk'; const y = pOf(s, e.playerId), v = pOf(s, e.otherPlayerId);
          if (!onUserTeam(s, y) || !onUserTeam(s, v)) return result(T, 'Oyuncular artık kulüpte değil', 'Konu kapandı.', 'neutral');
          const keys: (keyof Player['attrs'])[] = ['macro', 'decision', 'laning', 'mechanics'];
          const k1 = pick(keys), k2 = pick(keys.filter((k) => k !== k1));
          y!.attrs[k1] = clamp(y!.attrs[k1] + rnd(0.8, 1.8), 20, 97); y!.attrs[k2] = clamp(y!.attrs[k2] + rnd(0.5, 1.4), 20, 97);
          changeRelation(s, y!.id, v!.id, 10); setMorale(y!, 4); setMorale(v!, 2);
          addMemory(s, y!, `${N(v)} ile duo antrenman yapmak bana çok şey kattı.`, 3, 'mentor');
          addMemory(s, v!, `${N(y)}'e mentorluk yapmak beni de motive etti.`, 1, 'mentor');
          return result(T, 'Mentorluk meyvesini verdi', `${N(v)}, ${N(y)}'e harita okuma ve karar alma konusunda yol gösterdi. Genç oyuncu belirgin şekilde gelişti; ikili arasındaki bağ güçlendi.`, 'good', ['Genç oyuncu gelişti (+1-2 özellik)', 'İlişki +10', 'Moral +4 / +2']);
        },
      },
      {
        id: 'individual', label: 'Bireysel antrenmana devam etsinler', hint: 'Değişiklik yok',
        resolve: () => result('Mentorluk', 'Plan değişmedi', 'İkili bireysel programlarına devam etti. Genç oyuncu biraz hayal kırıklığına uğradı ama sorun çıkarmadı.', 'neutral', []),
      },
    ],
  },
  {
    id: 'analystReport', category: 'Analiz', icon: EVENT_ICONS.analyst, weight: 0.85, cooldown: 18,
    condition: (s) => !!s.staff.find((x) => x.role === 'ANALYST'),
    title: () => 'Analist ekibi rakip takımın zayıflığını buldu',
    body: (s) => `Analist ekibin saatler süren VOD çalışmasının sonunda rakiplerin erken oyun düzeninde tekrarlayan bir açık buldu. Rapor, doğru hazırlanılırsa sonraki maçta ciddi avantaj sağlayabilir. Ancak bu bilgiyi sahaya yansıtmak için oyunculara ekstra taktik çalışması yaptırmak gerekiyor.`,
    choices: [
      {
        id: 'prepare', label: 'Rapora göre özel hazırlık yaptır', hint: 'Sonraki maçta +%2,5 güç · Yorgunluk +4',
        resolve: (s) => {
          const T = 'Rakip analizi'; s.flags.prepBonus = Math.max(s.flags.prepBonus, 0.025);
          for (const p of userMain(s)) setFatigue(p, 2);
          return result(T, 'Özel taktik hazırlığı tamamlandı', 'Oyuncular rakip açığını kapatmak için özel senaryolar çalıştı. Bu hazırlık sonraki resmi maçta avantaj sağlayacak.', 'good', ['Sonraki maç gücü +%2,5', 'Takım yorgunluğu hafif arttı']);
        },
      },
      {
        id: 'archive', label: 'Raporu arşivle, normal düzende devam et', hint: 'Yorgunluk yok · Ekstra avantaj yok',
        resolve: () => result('Rakip analizi', 'Rapor arşivlendi', 'Analist ekibinin raporu dosyalandı. Takım olağan antrenman düzenine devam etti.', 'neutral', []),
      },
    ],
  },
  {
    id: 'charityEvent', category: 'Etkinlik', icon: EVENT_ICONS.charity, weight: 0.75, cooldown: 24,
    condition: (s) => s.day >= 10,
    title: () => 'Yerel gençlik vakfından etkinlik daveti',
    body: (s) => 'Şehirdeki gençlik vakfı, dezavantajlı çocuklar için düzenlediği oyun festivaline takımımızı davet ediyor. Etkinlikte imza günü ve gösteri maçı var. Gelir doğrudan vakfa gidecek; katılım kulübün toplum nezdindeki itibarını etkileyecek.',
    choices: [
      {
        id: 'attend', label: 'Takım olarak katıl', hint: 'İtibar ve taraftar artar · Yorgunluk +5',
        resolve: (s) => {
          const T = 'Gençlik festivali'; s.fans = Math.round(s.fans * 1.02);
          getUserTeam(s).reputation = clamp(getUserTeam(s).reputation + 1, 10, 98);
          for (const p of userMain(s)) { setFatigue(p, 2); setMorale(p, 3); }
          return result(T, 'Festival büyük ilgi gördü', 'Oyuncular çocuklarla oyun oynadı, imza dağıttı. Etkinlik yerel basında geniş yer buldu; kulübün itibarı ve taraftar kitlesi arttı.', 'good', ['İtibar +1', 'Taraftar +2%', 'Moral +3 (tüm takım)', 'Yorgunluk hafif arttı']);
        },
      },
      {
        id: 'donate', label: 'Katılama ama bağış yap', hint: 'Maliyet: $2.000 · İtibar artar',
        resolve: (s) => {
          const T = 'Gençlik festivali';
          if (s.budget < 2000) return result(T, 'Bağış yapılamadı', 'Bütçe yetersiz olduğu için vakfa bağış yapılamadı; vakıf anlayışla karşıladı.', 'neutral');
          addLedger(s, 'Vakıf bağışı', -2000, 'other'); getUserTeam(s).reputation = clamp(getUserTeam(s).reputation + 1, 10, 98);
          return result(T, 'Bağış takdir topladı', 'Takım etkinliğe katılamadı ama kulüp adına $2.000 bağış yapıldı. Vakıf teşekkür mesajı yayımladı.', 'good', ['İtibar +1', 'Bütçe -$2.000']);
        },
      },
      { id: 'decline', label: 'Nazikçe reddet', resolve: () => result('Gençlik festivali', 'Davet geri çevrildi', 'Yoğun maç takvimi gerekçe gösterilerek davet nazikçe reddedildi. Kayda değer bir etki oluşmadı.', 'neutral', []) },
    ],
  },
  {
    id: 'facilityProblem', category: 'Tesis', icon: EVENT_ICONS.facility, weight: 0.75, cooldown: 28,
    condition: (s) => s.day >= 8,
    title: () => 'Gaming house\'ta teknik arıza',
    body: (s) => 'Gece elektrik dalgalanması sonrası antrenman alanındaki birkaç istasyon ve soğutma sistemi arızalandı. Sabah antrenmanı risk altında. Teknik servis acil müdahale için iki fiyat verdi: kalıcı onarım ya da geçici çözüm.',
    choices: [
      {
        id: 'full', label: 'Kalıcı onarım yaptır', hint: 'Maliyet: $2.400 · Sorun tamamen çözülür',
        resolve: (s) => {
          const T = 'Teknik arıza';
          if (s.budget < 2400) return result(T, 'Bütçe yetersiz', 'Kalıcı onarım için bütçe bulunamadı. Ekip geçici çözümle idare etmek zorunda kaldı.', 'bad');
          addLedger(s, 'Gaming house acil onarım', -2400, 'expense');
          return result(T, 'Sistemler yenilendi', 'Teknik servis tüm arızalı istasyonları ve soğutmayı onardı. Antrenman düzeni kesintisiz devam ediyor.', 'good', ['Bütçe -$2.400']);
        },
      },
      {
        id: 'temp', label: 'Geçici çözümle devam et', hint: 'Maliyet: $600 · Antrenman verimi bir süre düşer',
        resolve: (s) => {
          const T = 'Teknik arıza';
          if (s.budget < 600) return result(T, 'Bütçe yetersiz', 'Geçici çözüm için bile para yok. Ekip iki gün elle idare etti; oyuncuların morali bozuldu.', 'bad', ['Moral -2 (tüm takım)']);
          addLedger(s, 'Geçici teknik çözüm', -600, 'expense');
          for (const p of userMain(s)) { setMorale(p, -1); setFatigue(p, 2); }
          return result(T, 'Geçici çözümle idare ediliyor', 'Birkaç istasyon hâlâ arızalı. Takım sırayla çalışıyor; antrenman bir süre daha yavaş ilerleyecek.', 'neutral', ['Bütçe -$600', 'Moral -1 (tüm takım)']);
        },
      },
    ],
  },
  {
    id: 'bootcampOffer', category: 'Antrenman', icon: EVENT_ICONS.bootcamp, weight: 0.7, cooldown: 32,
    condition: (s) => s.day >= 10 && s.day <= 55,
    title: () => 'Yurt dışında 10 günlük bootcamp fırsatı',
    body: (s) => 'Güney Kore\'deki bir espor merkezi, takımımıza 10 günlük yoğun bootcamp için özel fiyat teklif etti: ulaşım ve konaklama dahil $12.000. Orada üst düzey takımlarla scrim yapma imkânı var. Döndüğünüzde antrenman veriminiz bir süre artacak.',
    choices: [
      {
        id: 'go', label: 'Bootcamp\'e git', hint: 'Maliyet: $12.000 · 10 gün +%22 antrenman verimi',
        resolve: (s) => {
          const T = 'Bootcamp teklifi';
          if (s.budget < 12000) return result(T, 'Bütçe yetersiz', 'Bootcamp için gereken $12.000 bulunamadı; teklif geri çevrildi.', 'bad');
          addLedger(s, 'Kore bootcamp programı', -12000, 'investment');
          s.flags.bootcampDays = 10;
          for (const p of userMain(s)) { setMorale(p, 5); addMemory(s, p, 'Kulüp bizim için yurt dışı bootcamp fırsatı yarattı; kendimi gelişime adadım.', 3, 'bootcamp'); }
          return result(T, 'Bootcamp planı onaylandı', 'Takım 10 gün boyunca üst düzey rakiplerle scrim yapacak. Bu dönemde tüm antrenmanlar %22 daha verimli olacak.', 'good', ['Bütçe -$12.000', '10 gün antrenman verimi +%22', 'Moral +5 (tüm takım)']);
        },
      },
      { id: 'skip', label: 'Şimdilik gerek yok', resolve: () => result('Bootcamp teklifi', 'Teklif ertelendi', 'Bootcamp bu dönem için uygun görülmedi. Merkez ileride tekrar görüşmek üzere kapıyı açık bıraktı.', 'neutral', []) },
    ],
  },
  {
    id: 'mediaInterview', category: 'Medya', icon: EVENT_ICONS.interview, weight: 0.85, cooldown: 16,
    condition: (s) => s.fixtures.some((f) => f.season === s.season && f.played && (f.homeId === s.userTeamId || f.awayId === s.userTeamId)),
    select: (s) => { const p = randomPlayer(s, () => true); return p ? { playerId: p.id } : null; },
    title: (s, e) => `Önemli bir yayın kuruluşu ${N(pOf(s, e.playerId))} ile röportaj istiyor`,
    body: (s, e) => { const p = pOf(s, e.playerId); if (!p) return ''; return `Ülkenin en çok izlenen espor programı, ${N(p)} ile özel bir röportaj yapmak istiyor. Konu başlıkları: takımın sezon hedefleri, soyunma odası atmosferi ve rakip takımlar. Röportajın nasıl geçeceği oyuncunun iletişim becerisine ve ruh haline bağlı.`; },
    choices: [
      {
        id: 'send', label: 'Seçilen oyuncu röportajı yapsın', hint: 'İletişim ve morale bağlı',
        resolve: (s, e) => {
          const T = 'Medya röportajı'; const p = pOf(s, e.playerId);
          if (!onUserTeam(s, p)) return result(T, 'Oyuncu artık kulüpte değil', 'Röportaj iptal edildi.', 'neutral');
          if (p!.attrs.communication + p!.morale / 2 >= 80 && p!.morale >= 50) {
            s.fans = Math.round(s.fans * 1.012); setMorale(p!, 4); addMemory(s, p!, 'Yaptığım röportaj taraftarlar tarafından çok beğenildi.', 2, 'interview');
            return result(T, 'Röportaj çok iyi geçti', `${N(p)} takımı ve kulübü örnek bir dille anlattı. Klipler sosyal medyada yayıldı; taraftar ilgisi arttı.`, 'good', ['Taraftar +1,2%', 'Moral +4']);
          }
          setMorale(p!, -3); addMemory(s, p!, 'Röportajda ağzımdan kötü bir cümle çıktı; ortam gerildi.', -2, 'interview_bad');
          return result(T, 'Röportajda talihsiz bir cümle', `${N(p)} rakip takım hakkında düşünmeden konuştu. Sözleri manşet oldu; rakip teknik ekip bunu motivasyon malzemesi yaptı.`, 'bad', ['Moral -3', 'Rakip motivasyonu arttı']);
        },
      },
      {
        id: 'coach', label: 'Röportajı koç yapsın', hint: 'Risk düşük · Küçük taraftar artışı',
        resolve: (s) => {
          const T = 'Medya röportajı'; const hc = s.staff.find((x) => x.role === 'HEAD_COACH');
          if (!hc) return result(T, 'Uygun konuşmacı yok', 'Baş antrenör olmadığı için röportaj iptal edildi.', 'neutral');
          s.fans = Math.round(s.fans * 1.005);
          return result(T, 'Röportaj profesyonel geçti', `${hc.name} takımın hedeflerini ve oyunculara olan güvenini anlattı. Kayda değer bir kriz çıkmadı.`, 'good', ['Taraftar +0,5%']);
        },
      },
      { id: 'cancel', label: 'Röportajı iptal et', resolve: () => result('Medya röportajı', 'Röportaj iptal edildi', 'Program yetkilileri iptal kararını olgunlukla karşıladı. Basınla ilişkilerde bir değişiklik olmadı.', 'neutral', []) },
    ],
  },
  {
    id: 'starBid', category: 'Transfer', icon: EVENT_ICONS.transfer, weight: 1.0, cooldown: 20,
    condition: (s) => s.day >= 12 && rosterAll(s).some((p) => overall(p) >= 64 && !p.loanOwnerId),
    select: (s) => {
      const candidates = rosterAll(s).filter((p) => overall(p) >= 64 && !p.loanOwnerId).sort((a, b) => overall(b) - overall(a));
      const p = pick(candidates.slice(0, 3));
      const buyers = s.teams.filter((t) => !t.isUser && t.transferBudget > p.value * 0.9 && t.playerIds.length >= 5).sort((a, b) => b.reputation - a.reputation).slice(0, 5);
      return p && buyers.length ? { playerId: p.id, rivalTeamId: pick(buyers).id } : null;
    },
    title: (s, e) => `${getTeam(s, e.rivalTeamId as string)?.name ?? 'Rakip kulüp'}, ${N(pOf(s, e.playerId))} için rekor teklif yaptı`,
    body: (s, e) => {
      const p = pOf(s, e.playerId); const r = e.rivalTeamId ? getTeam(s, e.rivalTeamId) : null;
      if (!p || !r) return '';
      const fee = starBidFee(s, p, r);
      return `${r.name} yönetimi, ${N(p)} için ${money(fee)} değerinde resmi bir teklif sundu. Bu, kulüp tarihimizin en yüksek teklifi olabilir. Oyuncu takımda kalmaktan yana ama kariyeri için büyük bir adım da olabilir. Karar anı: para mı, saha içi güç mü?`;
    },
    choices: [
      {
        id: 'accept', label: 'Teklifi kabul et', hint: 'Yüksek gelir · Yıldız oyuncu gider',
        resolve: (s, e) => {
          const T = 'Rekor transfer teklifi'; const p = pOf(s, e.playerId); const r = e.rivalTeamId ? getTeam(s, e.rivalTeamId) : null; const user = getUserTeam(s);
          if (!p || !r || !user.playerIds.includes(p.id)) return result(T, 'Teklif geçersiz', 'Oyuncu artık kadronuzda değil.', 'neutral');
          if (p.loanOwnerId) return result(T, 'Kiralık oyuncu satılamaz', 'Kiralık gelen oyuncu için satış kararı veremezsin.', 'bad');
          const fee = starBidFee(s, p, r);
          if (r.transferBudget < fee) return result(T, 'Alıcı finansmanı yetmedi', `${r.name} teklifi geri çekti; bütçeleri yetmiyor.`, 'neutral');
          user.playerIds = user.playerIds.filter((id) => id !== p.id);
          p.teamId = r.id; p.loanOwnerId = null; p.loanEndSeason = null; p.contractUntil = s.season + rint(2, 3);
          p.salary = Math.max(round50(p.salary * 1.25), calcSalary(p)); p.previousTeams.unshift(user.name);
          addMemory(s, p, `${user.name} beni ${r.name} kulübüne sattı; kariyerim için büyük bir adım.`, -2, 'transfer_out');
          r.playerIds.push(p.id); r.transferBudget -= fee;
          addLedger(s, `Rekor transfer geliri: ${p.name}`, fee, 'transfer');
          if (!s.archivePlayerIds.includes(p.id)) s.archivePlayerIds.push(p.id);
          ensureRelations(s); fillLineup(s); ensureUserRoster(s);
          addNews(s, 'Transfer', `${N(p)} rekor bedelle ${r.name} yolunda`, `Kulübümüz ${money(fee)} karşılığında oyuncuyu sattı. Taraftarlar kararı tartışıyor.`, 'neutral');
          addHistory(s, 'transfer', `${N(p)} rekor bedelle satıldı`, `${r.name} kulübüne ${money(fee)} karşılığında transfer oldu.`, 'neutral');
          return result(T, 'Teklif kabul edildi', `${N(p)} ${r.name} kulübüne transfer oldu. Kasaya ${money(fee)} girdi; ancak sahadaki en önemli kozlarından birini kaybettin.`, 'neutral', [`Kasaya +${money(fee)}`, `Kadrodan ayrıldı: ${N(p)}`, 'Yerine oyuncu bakılmalı']);
        },
      },
      {
        id: 'reject', label: 'Teklifi reddet: oyuncu bizimle kalacak', hint: 'Sadakati artabilir · Oyuncu kıskanabilir',
        resolve: (s, e) => {
          const T = 'Rekor transfer teklifi'; const p = pOf(s, e.playerId); const r = e.rivalTeamId ? getTeam(s, e.rivalTeamId) : null;
          if (!onUserTeam(s, p)) return result(T, 'Teklif geçersiz', 'Oyuncu artık kadronuzda değil.', 'neutral');
          if (p!.personality.loyalty >= 55 || p!.careerGoal !== 'money') {
            setMorale(p!, 8); addMemory(s, p!, `${r?.name ?? 'Rakip kulüp'} beni istedi ama yönetim beni bırakmadı; bu güveni unutmayacağım.`, 8, 'bid_rejected');
            return result(T, 'Oyuncu kararına gurur duydu', `${N(p)} "Beni istemeyen bir yerde olmak istemem" diyerek takımda kaldı. Yönetime güveni arttı.`, 'good', ['Moral +8', 'Güven +8']);
          }
          setMorale(p!, -5); addMemory(s, p!, `${r?.name ?? 'Rakip kulüp'} beni istedi ama yönetim teklifi reddetti; kariyerim için büyük fırsattı.`, -5, 'bid_rejected');
          schedule(s, 'transferRequest', rint(6, 12), { playerId: p!.id });
          return result(T, 'Oyuncu teklifi reddedilmesine üzüldü', `${N(p)} "Hayatımın teklifi olabilirdi" dedi. Takımda kaldı ama kafası karışık.`, 'neutral', ['Moral -5', 'Güven -5']);
        },
      },
      {
        id: 'counter', label: 'Karşı teklif yap: bedeli %25 artır', hint: 'Riskli · Daha yüksek gelir ya da teklifin kaybı',
        resolve: (s, e) => {
          const T = 'Rekor transfer teklifi'; const p = pOf(s, e.playerId); const r = e.rivalTeamId ? getTeam(s, e.rivalTeamId) : null;
          if (!p || !r || !getUserTeam(s).playerIds.includes(p.id)) return result(T, 'Teklif geçersiz', 'Oyuncu artık kadronuzda değil.', 'neutral');
          const fee = round500(starBidFee(s, p, r) * 1.25);
          if (r.transferBudget < fee || !chance(0.55)) {
            addNews(s, 'Transfer', `${r.name} karşı teklifi reddetti`, `${N(p)} için artırılan bedel masada kaldı; görüşmeler sona erdi.`, 'neutral');
            return result(T, 'Karşı teklif reddedildi', `${r.name} ${money(fee)} bedelini fazla buldu ve görüşmelerden çekildi. ${N(p)} takımda kaldı.`, 'neutral', ['Oyuncu kadroda kaldı', 'Gelir yok']);
          }
          const user = getUserTeam(s);
          user.playerIds = user.playerIds.filter((id) => id !== p.id);
          p.teamId = r.id; p.loanOwnerId = null; p.loanEndSeason = null; p.contractUntil = s.season + rint(2, 3);
          p.salary = Math.max(round50(p.salary * 1.3), calcSalary(p)); p.previousTeams.unshift(user.name);
          addMemory(s, p, `${user.name} beni ${r.name} kulübüne sattı; kariyerim için büyük bir adım.`, -2, 'transfer_out');
          r.playerIds.push(p.id); r.transferBudget -= fee;
          addLedger(s, `Rekor transfer geliri: ${p.name}`, fee, 'transfer');
          if (!s.archivePlayerIds.includes(p.id)) s.archivePlayerIds.push(p.id);
          ensureRelations(s); fillLineup(s); ensureUserRoster(s);
          addNews(s, 'Transfer', `${N(p)} rekor bedelle ${r.name} yolunda`, `Karşı teklifin ardından anlaşma sağlandı: ${money(fee)}.`, 'neutral');
          addHistory(s, 'transfer', `${N(p)} rekor bedelle satıldı`, `${r.name} kulübüne ${money(fee)} karşılığında transfer oldu.`, 'neutral');
          return result(T, 'Karşı teklif kabul edildi', `${r.name} artırılan bedeli kabul etti. ${N(p)} kulüpten ayrılıyor; kasaya ${money(fee)} giriyor.`, 'neutral', [`Kasaya +${money(fee)}`, `Kadrodan ayrıldı: ${N(p)}`]);
        },
      },
    ],
  },
  {
    id: 'academyStar', category: 'Akademi', icon: EVENT_ICONS.academy, weight: 0.8, cooldown: 24,
    condition: (s) => getAcademyPlayers(s).length > 0 && s.day >= 12,
    select: (s) => { const ps = getAcademyPlayers(s); if (!ps.length) return null; ps.sort((a, b) => b.potential - a.potential); return { playerId: pick(ps.slice(0, 2)).id }; },
    title: (s, e) => `Akademi hocası ${N(pOf(s, e.playerId))} için A takım çağrısı yapıyor`,
    body: (s, e) => { const p = pOf(s, e.playerId); if (!p) return ''; return `Akademi antrenörleri ${N(p)}'in gelişiminden çok memnun: "${ROLE_LABEL[p.role]} pozisyonunda A takım temposunu kaldırabilir." Genç oyuncu da artık üst seviyede oynamak istiyor. Onu A takıma almak ya da akademide tutmak arasında seçim yapmalısın.`; },
    choices: [
      {
        id: 'promote', label: 'A takıma yükselt', hint: 'Genç yetenek A takımda · Maaş artar',
        resolve: (s, e) => {
          const T = 'Akademi çağrısı'; const p = pOf(s, e.playerId); const user = getUserTeam(s);
          if (!p || !user.academyIds.includes(p.id)) return result(T, 'Oyuncu akademide değil', 'Konu kapandı.', 'neutral');
          if (user.playerIds.length >= 10) return result(T, 'Kadro kontenjanı dolu', 'A takımda yer yok; oyuncu akademide kaldı ve biraz hayal kırıklığı yaşadı.', 'neutral', ['Moral -3']);
          const old = p.salary;
          user.academyIds = user.academyIds.filter((id) => id !== p.id);
          p.isAcademy = false; p.academyOf = null; p.teamId = user.id;
          p.salary = Math.max(500, calcSalary(p)); p.contractUntil = s.season + 2; p.knowledge = Math.max(95, p.knowledge);
          p.previousTeams = ['Akademi', ...p.previousTeams.filter((t) => t !== 'Akademi')];
          user.playerIds.push(p.id); ensureRelations(s, p.id); fillLineup(s);
          addMemory(s, p, 'Akademiden A takımına yükseldim; bu fırsatı verenlere minnettarım.', 8, 'promotion'); setMorale(p, 12);
          addNews(s, 'Akademi', `Akademi yıldızı ${N(p)} A takımda`, `${p.name} (${p.age}) A takım sözleşmesi imzaladı. Haftalık ${money(p.salary)}.`, 'good');
          addHistory(s, 'academy', `${N(p)} A takımına yükseldi`, `Akademi performansıyla A takıma yükseldi.`, 'good');
          schedule(s, 'benchUnhappy', rint(7, 13), { playerId: p.id });
          return result(T, 'Genç yetenek A takıma yükseldi', `${N(p)} artık A takımda. Akademideki gelişimi ödüllendirildi; forma için rekabet başlıyor.`, 'good', ['A takıma yükseldi', `Haftalık ücret ${money(old)} → ${money(p.salary)}`, 'Moral +12', 'Güven +8']);
        },
      },
      {
        id: 'loan', label: 'Akademide kalsın, gelişimi tamamlansın', hint: 'Potansiyel korunur · Moral hafif düşer',
        resolve: (s, e) => {
          const T = 'Akademi çağrısı'; const p = pOf(s, e.playerId);
          if (!p) return result(T, 'Oyuncu bulunamadı', 'Konu kapandı.', 'neutral');
          p.potential = clamp(p.potential, overall(p) + 4, 97); setMorale(p, -3);
          addMemory(s, p, 'A takıma çağrıldım ama gelişimimi akademide tamamlamam istendi.', -1, 'academy_wait');
          return result(T, 'Gelişim planı ertelendi', `${N(p)} biraz üzüldü ama gelişimine akademide devam edecek. Teknik ekip bu kararı doğru buluyor.`, 'neutral', ['Moral -3', 'Güven -1']);
        },
      },
    ],
  },
  {
    id: 'fanMeetup', category: 'Taraftar', icon: EVENT_ICONS.fan, weight: 0.75, cooldown: 22,
    condition: (s) => s.day >= 9 && s.fans >= 3000,
    title: () => 'Taraftar derneği imza günü düzenlemek istiyor',
    body: (s) => 'Taraftar dernemiz hafta sonu için bir imza günü ve soru-cevap etkinliği planladı. Katılım taraftar bağlılığını güçlendirebilir; ancak yoğun maç takviminde oyuncuların dinlenmesini de etkileyebilir.',
    choices: [
      {
        id: 'join', label: 'Tüm takım katılsın', hint: 'Taraftar artar · Yorgunluk +4',
        resolve: (s) => {
          const T = 'Taraftar etkinliği'; s.fans = Math.round(s.fans * 1.025);
          for (const p of userMain(s)) { setFatigue(p, 2); setMorale(p, 2); }
          return result(T, 'İmza günü coşkulu geçti', 'Yüzlerce taraftar salona akın etti. Oyuncular fotoğraf çektirdi, soruları yanıtladı. Kulüple taraftar arasındaki bağ güçlendi.', 'good', ['Taraftar +2,5%', 'Moral +2 (tüm takım)', 'Yorgunluk hafif arttı']);
        },
      },
      {
        id: 'captain', label: 'Sadece kaptan ve birkaç oyuncu gitsin', hint: 'Dengeli · Küçük taraftar artışı',
        resolve: (s) => {
          const T = 'Taraftar etkinliği'; s.fans = Math.round(s.fans * 1.012);
          const ps = [...userMain(s)].sort((a, b) => (b.personality.leadership + b.popularity) - (a.personality.leadership + a.popularity)).slice(0, 2);
          for (const p of ps) { setMorale(p, 2); setFatigue(p, 1); }
          return result(T, 'Temsili katılım yeterli oldu', 'Takımın popüler isimleri etkinliğe katıldı. Taraftarlar memnun ayrıldı; diğer oyuncular dinlendi.', 'good', ['Taraftar +1,2%', 'Moral +2 (katılanlar)']);
        },
      },
      { id: 'no', label: 'Bu hafta olmaz', resolve: () => result('Taraftar etkinliği', 'Etkinlik ertelendi', 'Taraftar derneği etkinliği ileri bir tarihe erteledi. Küçük bir hayal kırıklığı oluştu ama büyümedi.', 'neutral', []) },
    ],
  },
  {
    id: 'rareLegend', category: 'Nadir Olay', icon: EVENT_ICONS.rare, weight: 0.25, cooldown: 55, once: true,
    condition: (s) => s.day >= 25,
    title: () => 'Efsanevi bir isim kapını çaldı',
    body: (s) => 'Dünya şampiyonu olmuş, kariyerini noktalamış efsanevi bir koç kapına geldi. "Bir süre dinlendim. Şimdi genç bir takımı sıfırdan zirveye taşımak istiyorum. Sizinle çalışmak isterim" diyor. Ama bir şartı var: antrenmanlarda tam yetki ve sembolik bir danışmanlık ücreti.',
    choices: [
      {
        id: 'accept', label: 'Danışman olarak ekibe kat', hint: 'Maliyet: $8.000 · Antrenman ve draft kalitesi kalıcı artar',
        resolve: (s) => {
          const T = 'Efsanevi danışman';
          if (s.budget < 8000) return result(T, 'Bütçe yetersiz', 'Efsanevi isim teklifini geri çevirdi; "Doğru zaman gelince tekrar konuşuruz" dedi.', 'bad');
          addLedger(s, 'Efsanevi danışmanlık ücreti', -8000, 'investment');
          const hc = s.staff.find((x) => x.role === 'HEAD_COACH');
          if (hc) { hc.quality = clamp(hc.quality + 8, 30, 97); }
          const asst = s.staff.find((x) => x.role === 'ASSISTANT');
          if (asst) { asst.quality = clamp(asst.quality + 4, 30, 95); } else { s.staff.push({ id: uid(s, 'st'), name: 'Efsanevi Danışman', role: 'ASSISTANT', quality: 82, salary: 0, specialty: 'Makro', age: 47 }); }
          s.facilities.coachRoom = Math.min(3, s.facilities.coachRoom + 1);
          s.fans = Math.round(s.fans * 1.04); getUserTeam(s).reputation = clamp(getUserTeam(s).reputation + 3, 10, 98);
          addHistory(s, 'legend', 'Efsanevi koç kulübe katıldı', 'Dünya şampiyonu koç danışman olarak ekibe dahil oldu; teknik ekip ve tesis güçlendi.', 'epic');
          addNews(s, 'Kulüp', 'Efsanevi isim kulübümüzde', 'Dünya şampiyonu koç, danışmanlık görevini üstlendi. Bu hamle espor dünyasında büyük yankı uyandırdı.', 'epic');
          return result(T, 'Tarihi imza atıldı', 'Efsanevi koç kulübe katıldı. Antrenman kalitesi ve draft zekâsı kalıcı olarak arttı; medya ve taraftarların ilgisi zirveye çıktı.', 'epic', ['Teknik ekip kalitesi arttı', 'Koç Odası +1 seviye', 'İtibar +3', 'Taraftar +4%', 'Bütçe -$8.000']);
        },
      },
      { id: 'decline', label: 'Teklifi nazikçe reddet', hint: 'Maliyet yok · Fırsat kaçar', resolve: () => result('Efsanevi danışman', 'Fırsat kaçtı', 'Efsanevi koç teklifini başka bir kulübe götürdü. Belki yıllar sonra yollarınız yeniden kesişir.', 'neutral', []) },
    ],
  },
  {
    id: 'rivalDrama', category: 'Rakip Kulüpler', icon: EVENT_ICONS.rival, weight: 0.7, cooldown: 18,
    condition: (s) => s.day >= 6,
    select: (s) => { const t = pick(s.teams.filter((x) => !x.isUser)); return { rivalTeamId: t.id }; },
    title: (s, e) => `${getTeam(s, e.rivalTeamId as string)?.name ?? 'Rakip'} içeride karıştı`,
    body: (s, e) => { const r = getTeam(s, e.rivalTeamId as string); if (!r) return ''; return `${r.name} soyunma odasından sızan haberlere göre takım içinde ciddi bir anlaşmazlık var. Yıldız oyuncu, koçun taktiklerini kamuya açık biçimde eleştirdi. Rakipler bu durumdan faydalanmaya çalışıyor.`; },
    choices: [
      {
        id: 'exploit', label: 'Bu durumu basına sızdır, rakip üzerinde baskı kur', hint: 'Rakip itibarı düşer · Etik risk',
        resolve: (s, e) => {
          const T = 'Rakip krizi'; const r = getTeam(s, e.rivalTeamId as string); if (!r) return result(T, 'Rakip bulunamadı', 'Haber kaynağı belirsiz kaldı.', 'neutral');
          r.reputation = clamp(r.reputation - 2, 10, 98); r.coachQuality = clamp(r.coachQuality - 2, 35, 95);
          return result(T, 'Rakip kamuoyu baskısı altında', `${r.name} krizi büyüdü; yönetim açıklama yapmak zorunda kaldı. Sızdırılan bilgiler takımın havasını daha da bozdu.`, 'neutral', [`${r.short} itibar -2`, `${r.short} koç kalitesi -2`]);
        },
      },
      {
        id: 'ignore', label: 'Kendi işimize bakalım', hint: 'Rakip kendi içinde toparlanabilir',
        resolve: (s, e) => {
          const T = 'Rakip krizi'; const r = getTeam(s, e.rivalTeamId as string); if (!r) return result(T, 'Rakip bulunamadı', 'Haber kaynağı belirsiz kaldı.', 'neutral');
          if (chance(0.45)) return result(T, 'Rakip krizi büyüdü', `${r.name} iç sorunları çözemedi; koç ve yıldız oyuncu arasındaki gerginlik sürüyor.`, 'good', [`${r.short} itibar -1`, `${r.short} koç kalitesi -1`]);
          r.coachQuality = clamp(r.coachQuality + 1, 35, 95);
          return result(T, 'Rakip krizi atlattı', `${r.name} iç toplantı yaparak sorunu kapattı. Takım yeniden odaklandı.`, 'neutral', []);
        },
      },
      { id: 'sign', label: 'Mutsuz oyuncuyu transfer etmeyi dene', hint: 'Piyasada fırsat doğar', resolve: (s, e) => {
        const T = 'Rakip krizi'; const r = getTeam(s, e.rivalTeamId as string); if (!r) return result(T, 'Rakip bulunamadı', 'Fırsat kalmadı.', 'neutral');
        const ps = getMainPlayers(s, r.id).sort((a, b) => b.personality.ego - a.personality.ego);
        const p = ps[0];
        if (!p || s.incomingOffers.some((o) => o.playerId === p.id)) return result(T, 'Uygun oyuncu bulunamadı', 'Rakibin mutsuz yıldızı için şartlar oluşmadı.', 'neutral');
        p.knowledge = Math.min(80, p.knowledge);
        s.shortlist.push(p.id);
        const fee = transferSellThreshold(s, p, 'buy');
        return result(T, 'Fırsat penceresi açıldı', `${p.nickname} (${ROLE_LABEL[p.role]}, ${Math.round(overall(p))}) kısa listene eklendi. ${r.name}'nin isteyeceği tahmini bedel: ${money(fee)}. Transfer penceresinde teklif verebilirsin.`, 'good', [`Kısa liste: +${p.nickname}`, `Tahmini bonservis: ${money(fee)}`]);
      } },
    ],
  },
];

export const EVENT_MAP: Record<string, EventDef> = Object.fromEntries(EVENTS.map((e) => [e.id, e]));
export const EVENT_COUNT = EVENTS.length;

function selectFor(state: GameState, def: EventDef): EventSelection | null {
  if (def.select) return def.select(state);
  return {};
}
function eligibleRandom(state: GameState, def: EventDef): EventSelection | null {
  if (def.storyOnly || def.weight <= 0) return null;
  const abs = absDay(state);
  if ((state.cooldowns[def.id] ?? 0) > abs) return null;
  if (def.once && (state.seenEvents[def.id] ?? 0) > 0) return null;
  if (def.condition && !def.condition(state)) return null;
  return selectFor(state, def);
}
function triggerEvent(state: GameState, def: EventDef, sel: EventSelection, scheduled = false): EventInstance {
  const ev: EventInstance = { id: uid(state, 'ev'), templateId: def.id, createdDay: state.day, ...sel };
  state.pendingEvents.push(ev);
  state.seenEvents[def.id] = (state.seenEvents[def.id] ?? 0) + 1;
  if (!scheduled) state.cooldowns[def.id] = absDay(state) + def.cooldown;
  return ev;
}

/** Gün sonunda bekleyen planlı olayları ve rastgele olayı işler. */
export function processDayEvents(state: GameState): void {
  // Planlanan hikâye olayları
  const due = state.scheduledEvents.filter((e) => e.triggerDay <= state.day && state.day < 100).sort((a, b) => a.triggerDay - b.triggerDay);
  if (due.length) {
    state.scheduledEvents = state.scheduledEvents.filter((e) => !(e.triggerDay <= state.day));
    for (const s of due) {
      const def = EVENT_MAP[s.templateId];
      if (!def) continue;
      state.pendingEvents.push({ id: uid(state, 'ev'), templateId: s.templateId, playerId: s.playerId, otherPlayerId: s.otherPlayerId, rivalTeamId: s.rivalTeamId, meta: s.meta, createdDay: state.day });
    }
  }
  if (state.pendingEvents.length > 0 || state.pendingMatchId || state.matchSession) return;
  // Rastgele olay seçimi
  const rate = 0.2 + Math.min(0.22, state.eventsSinceMajor * 0.018);
  if (chance(rate)) {
    const options: { def: EventDef; sel: EventSelection }[] = [];
    for (const def of EVENTS) {
      const sel = eligibleRandom(state, def);
      if (sel) options.push({ def, sel });
    }
    if (options.length) {
      const total = options.reduce((sum, o) => sum + o.def.weight, 0);
      let roll = Math.random() * total;
      let chosen = options[0];
      for (const o of options) { roll -= o.def.weight; if (roll <= 0) { chosen = o; break; } }
      triggerEvent(state, chosen.def, chosen.sel);
      state.eventsSinceMajor = 0;
      return;
    }
  }
  state.eventsSinceMajor += 1;
}

/** Kullanıcı maçı bittikten sonra yedek kalan oyunculara göre hikâye tetikler. */
export function afterUserMatchEvents(state: GameState, fixtureId: string): void {
  const fixture = state.fixtures.find((f) => f.id === fixtureId);
  if (!fixture || !fixture.played) return;
  const user = getUserTeam(state);
  const playedIds = new Set<string>();
  for (const g of fixture.games) for (const id of Object.keys(g.playerStats)) playedIds.add(id);
  const skipped = getMainPlayers(state, user.id).filter((p) => !playedIds.has(p.id) && !p.injuryWeeks && !p.retired);
  for (const p of skipped) {
    const cares = p.personality.ego >= 64 || p.personality.ambition >= 68 || p.careerGoal === 'starter';
    if (!cares) continue;
    if (state.scheduledEvents.some((s) => s.templateId === 'benchUnhappy' && s.playerId === p.id)) continue;
    addMemory(state, p, 'Önemli bir maçta yedek kaldım; bu durum kariyerim açısından endişe verici.', -3, 'bench');
    schedule(state, 'benchUnhappy', rint(1, 3), { playerId: p.id });
  }
}

/** Bekleyen ilk olayı çözer ve sonucu döndürür. */
export function resolvePendingEvent(state: GameState, eventId: string, choiceId: string): EventResult | null {
  const ev = state.pendingEvents.find((e) => e.id === eventId);
  if (!ev) return null;
  const def = EVENT_MAP[ev.templateId];
  if (!def) { state.pendingEvents = state.pendingEvents.filter((e) => e.id !== eventId); return null; }
  const choice = def.choices.find((c) => c.id === choiceId);
  if (!choice) return null;
  let title = '';
  try { title = def.title(state, ev); } catch { title = def.category; }
  let out: EventResult;
  try {
    out = choice.resolve(state, ev);
  } catch (err) {
    out = result(title, 'Beklenmeyen bir sorun oluştu', 'Karar kaydedilemedi; olay sonuçsuz kapandı.', 'neutral');
  }
  state.pendingEvents = state.pendingEvents.filter((e) => e.id !== eventId);
  const eventResult: EventResult = { ...out, eventTitle: title, title: out.title || title };
  state.eventResult = eventResult;
  addNews(state, def.category, `${def.category}: ${eventResult.title}`, eventResult.text, eventResult.tone);
  state.eventsSinceMajor = 0;
  return eventResult;
}

/** Maç öncesi gösterilecek olay özeti (başlık, gövde, oyuncu) */
export function describePendingEvent(state: GameState, ev: EventInstance): { def: EventDef; title: string; body: string; playerId?: string; otherPlayerId?: string; rivalTeamId?: string } | null {
  const def = EVENT_MAP[ev.templateId];
  if (!def) return null;
  let title = def.category, body = '';
  try { title = def.title(state, ev); body = def.body(state, ev); } catch { /* güvenli geri dönüş */ }
  return { def, title, body, playerId: ev.playerId, otherPlayerId: ev.otherPlayerId, rivalTeamId: ev.rivalTeamId };
}

export { EVENTS };
