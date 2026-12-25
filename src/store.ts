import { create } from 'zustand';
import type {
  DIFFICULTY, EquipmentKey, FacilityKey, GameState, Intensity, Role, StaffRole, TacticStyle, Tone, TrainingProgram,
} from './types';
import { DIFFICULTY_SETTINGS, SEASON_ROLLOVER_DAY, isTransferWindow, money } from './game/data';
import {
  getMainPlayers, getAcademyPlayers, getNextUserFixture, getTeam, getUserTeam, refreshSponsorOffers,
} from './game/core';
import { rolloverSeason, ensureBrackets } from './game/world';
import {
  acceptSponsorOffer, declineSponsorOffer, hireStaff, fireStaff, upgradeFacility, upgradeEquipment, renewContract,
  releaseUserPlayer, scoutAcademyProspect, promoteAcademyPlayer, releaseAcademyPlayer, evaluateTransferOffer,
  respondIncomingOffer, freeAgentDemand, contractDemand, ensureUserRoster,
} from './game/world';
import { draftScores, isUserDraftTurn, openMatchSession, simulateSessionNextGame, submitDraft, userDraftAction } from './game/match';
import { afterUserMatchEvents, processDayEvents, resolvePendingEvent } from './game/events';
import { advanceDay } from './game/match';
import { newGame, type NewGameConfig } from './game/newGame';

export type ScreenId =
  | 'dashboard' | 'squad' | 'transfers' | 'tactics' | 'training' | 'house' | 'equipment' | 'staff'
  | 'competitions' | 'finances' | 'sponsors' | 'events' | 'rankings' | 'history' | 'academy';

export interface Toast { id: number; text: string; tone: Tone }
export interface SaveInfo { slot: number; teamName: string; managerName: string; season: number; day: number; savedAt: number; difficulty: DIFFICULTY }

const AUTOSAVE_KEY = 'rift-dynasty-autosave-v1';
const SAVE_PREFIX = 'rift-dynasty-save-v1-';
const SAVE_SLOTS = [1, 2, 3];

function readJson<T>(key: string): T | null {
  try { const raw = localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : null; } catch { return null; }
}
function writeJson(key: string, value: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* depolama dolu ya da kapalı */ }
}
function autosaveGame(game: GameState): void { writeJson(AUTOSAVE_KEY, game); }
function readSaveInfos(): SaveInfo[] {
  const out: SaveInfo[] = [];
  for (const slot of SAVE_SLOTS) {
    const g = readJson<GameState>(`${SAVE_PREFIX}${slot}`);
    if (g && g.teams && g.userTeamId) {
      out.push({
        slot, teamName: getTeam(g, g.userTeamId)?.name ?? 'Bilinmeyen takım', managerName: g.managerName,
        season: g.season, day: g.day, savedAt: (g as unknown as { savedAt?: number }).savedAt ?? Date.now(), difficulty: g.difficulty,
      });
    }
  }
  return out.sort((a, b) => a.slot - b.slot);
}
function normalizeLoaded(g: GameState): GameState {
  // Eski/eksik alanlara karşı güvenli geri dönüş
  g.eventResult = null;
  if (!g.pendingEvents) g.pendingEvents = [];
  if (!g.flags) g.flags = { prepBonus: 0, bootcampDays: 0, winsStreak: 0, lossesStreak: 0, boardWarnings: 0 };
  return g;
}

export interface AppStore {
  game: GameState | null;
  screen: ScreenId;
  selectedPlayerId: string | null;
  toasts: Toast[];
  saves: SaveInfo[];
  booted: boolean;
  init: () => void;
  newCareer: (config: NewGameConfig) => void;
  continueCareer: () => void;
  go: (screen: ScreenId) => void;
  openPlayer: (id: string | null) => void;
  notify: (text: string, tone?: Tone) => void;
  dismissToast: (id: number) => void;
  advance: (days: number) => void;
  saveToSlot: (slot: number) => void;
  loadSlot: (slot: number) => void;
  deleteSlot: (slot: number) => void;
  exitToTitle: () => void;
  refreshSaves: () => void;
  // antrenman & taktik
  setProgram: (program: TrainingProgram) => void;
  setIntensity: (intensity: Intensity) => void;
  setPlayerIntensity: (playerId: string, intensity: Intensity | null) => void;
  setStyle: (style: TacticStyle) => void;
  setStarter: (role: Role, playerId: string) => void;
  // tesis, ekipman, personel, sponsor
  upgradeFacilityAction: (key: FacilityKey) => void;
  upgradeEquipmentAction: (key: EquipmentKey) => void;
  hireStaffAction: (id: string) => void;
  fireStaffAction: (id: string) => void;
  acceptSponsor: (id: string) => void;
  declineSponsor: (id: string) => void;
  // sözleşme & transfer
  renewContractAction: (playerId: string, years: number, generosity: number) => { ok: boolean; message: string };
  releasePlayerAction: (playerId: string) => void;
  toggleShortlist: (playerId: string) => void;
  makeTransferOffer: (offer: { playerId: string; type: 'buy' | 'swap' | 'loan'; fee: number; wage: number; years: number; swapPlayerId?: string | null }) => { ok: boolean; message: string };
  respondOffer: (offerId: string, action: 'accept' | 'reject' | 'counter') => void;
  // akademi
  scoutAcademy: () => void;
  promoteAcademy: (playerId: string) => void;
  releaseAcademy: (playerId: string) => void;
  // olaylar
  resolveEvent: (eventId: string, choiceId: string) => void;
  dismissEventResult: () => void;
  // maç
  startPendingMatch: () => void;
  startMatchById: (fixtureId: string) => void;
  draftPick: (champId: string) => void;
  confirmDraft: () => void;
  setSeriesTactic: (style: TacticStyle) => void;
  nextGame: () => void;
  closeMatch: () => void;
  dismissSeasonReport: () => void;
}

export const useGame = create<AppStore>((set, get) => {
  const toast = (text: string, tone: Tone = 'neutral') => {
    const id = Date.now() + Math.random();
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, tone }] }));
    window.setTimeout(() => { set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })); }, 4200);
  };
  const commit = (mutator: (g: GameState) => void, after?: (g: GameState) => void) => {
    const cur = get().game;
    if (!cur) return;
    const g = structuredClone(cur);
    mutator(g);
    autosaveGame(g);
    set({ game: g });
    if (after) after(g);
  };
  const finishIfRolloverDue = (g: GameState): boolean => {
    if (g.day >= SEASON_ROLLOVER_DAY && !g.pendingEvents.length && !g.eventResult && !g.matchSession) {
      rolloverSeason(g);
      return true;
    }
    return false;
  };
  const blocked = (): boolean => {
    const g = get().game;
    if (!g) return true;
    if (g.pendingEvents.length || g.eventResult || g.matchSession || g.seasonReport) return true;
    return false;
  };

  return {
    game: null, screen: 'dashboard', selectedPlayerId: null, toasts: [], saves: [], booted: false,

    init: () => {
      const g = readJson<GameState>(AUTOSAVE_KEY);
      const saves = readSaveInfos();
      if (g && g.teams && g.players && g.userTeamId) set({ game: normalizeLoaded(g), saves, booted: true });
      else set({ saves, booted: true });
    },
    newCareer: (config) => {
      const g = newGame(config);
      autosaveGame(g);
      set({ game: g, screen: 'dashboard', selectedPlayerId: null, saves: readSaveInfos() });
      toast('Yeni kariyer başladı. Hoş geldin, ' + g.managerName + '!', 'epic');
    },
    continueCareer: () => {
      const g = readJson<GameState>(AUTOSAVE_KEY);
      if (!g || !g.teams) { get().notify('Otomatik kayıt bulunamadı.', 'bad'); return; }
      set({ game: normalizeLoaded(g), screen: 'dashboard', selectedPlayerId: null });
    },
    go: (screen) => set({ screen, selectedPlayerId: null }),
    openPlayer: (id) => set({ selectedPlayerId: id }),
    notify: (text, tone = 'neutral') => toast(text, tone),
    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    advance: (days) => {
      const cur = get().game;
      if (!cur) return;
      if (cur.eventResult || cur.pendingEvents.length) { toast('Önce bekleyen kararı çözmelisin.', 'bad'); return; }
      if (cur.matchSession) { toast('Devam eden bir maç var. Maçı tamamla.', 'bad'); return; }
      if (cur.seasonReport) { toast('Sezon raporunu kapatmadan ilerleyemezsin.', 'bad'); return; }
      if (cur.pendingMatchId) { toast('Maç günü! Önce maçını oynamalısın.', 'bad'); return; }
      let g = structuredClone(cur);
      if (finishIfRolloverDue(g)) {
        autosaveGame(g); set({ game: g, screen: 'dashboard' });
        return;
      }
      let moved = 0;
      for (let i = 0; i < days; i++) {
        if (g.pendingMatchId || g.pendingEvents.length || g.seasonReport) break;
        advanceDay(g);
        processDayEvents(g);
        moved++;
        if (finishIfRolloverDue(g)) break;
        if (g.pendingEvents.length || g.pendingMatchId || g.seasonReport) break;
      }
      autosaveGame(g);
      set({ game: g });
      if (g.seasonReport) { toast('Sezon tamamlandı! Sezon raporunu incele.', 'epic'); return; }
      if (g.pendingMatchId) { toast('Maç günü geldi. Kadronu hazırla ve drafta çık!', 'good'); return; }
      if (moved > 0 && !g.pendingEvents.length) toast(days > 1 ? `${moved} gün ilerledi.` : 'Gün ilerledi.', 'neutral');
    },

    refreshSaves: () => set({ saves: readSaveInfos() }),
    saveToSlot: (slot) => {
      const g = get().game; if (!g) return;
      const withStamp = { ...g, savedAt: Date.now() } as GameState;
      writeJson(`${SAVE_PREFIX}${slot}`, withStamp);
      set({ saves: readSaveInfos() });
      toast(`Oyun ${slot}. yuvaya kaydedildi.`, 'good');
    },
    loadSlot: (slot) => {
      const g = readJson<GameState>(`${SAVE_PREFIX}${slot}`);
      if (!g || !g.teams) { toast('Bu yuvada geçerli bir kayıt bulunamadı.', 'bad'); return; }
      const loaded = normalizeLoaded(g);
      autosaveGame(loaded);
      set({ game: loaded, screen: 'dashboard', selectedPlayerId: null, saves: readSaveInfos() });
      toast(`${slot}. yuvadaki kariyer yüklendi.`, 'good');
    },
    deleteSlot: (slot) => {
      try { localStorage.removeItem(`${SAVE_PREFIX}${slot}`); } catch { /* yoksay */ }
      set({ saves: readSaveInfos() });
      toast(`${slot}. yuva silindi.`, 'neutral');
    },
    exitToTitle: () => { const g = get().game; if (g) autosaveGame(g); set({ game: null, selectedPlayerId: null, screen: 'dashboard', saves: readSaveInfos() }); },

    /* ---------------- Antrenman & taktik ---------------- */
    setProgram: (program) => commit((g) => { g.training.program = program; }),
    setIntensity: (intensity) => commit((g) => { g.training.intensity = intensity; }),
    setPlayerIntensity: (playerId, intensity) => commit((g) => {
      if (intensity === null) delete g.training.playerIntensity[playerId];
      else g.training.playerIntensity[playerId] = intensity;
    }),
    setStyle: (style) => commit((g) => { getUserTeam(g).style = style; toast(`Oyun tarzı: ${style} olarak güncellendi.`, 'good'); }),
    setStarter: (role, playerId) => commit((g) => {
      const user = getUserTeam(g); const p = g.players[playerId];
      if (!p || !user.playerIds.includes(playerId)) return;
      if (p.role !== role) { toast(`${p.nickname} doğal olarak ${p.role} oynuyor; bu slota yerleştirilemez.`, 'bad'); return; }
      if (p.injuryWeeks > 0) { toast(`${p.nickname} sakat; ilk beşe yazılamaz.`, 'bad'); return; }
      g.lineup[role] = playerId;
      // aynı oyuncu başka slotta idiyse boşalt
      for (const r of Object.keys(g.lineup) as Role[]) if (r !== role && g.lineup[r] === playerId) g.lineup[r] = null;
    }),

    /* ---------------- Tesis, ekipman, personel, sponsor ---------------- */
    upgradeFacilityAction: (key) => {
      let msg: { ok: boolean; message: string } = { ok: false, message: '' };
      commit((g) => { msg = upgradeFacility(g, key); }, () => toast(msg.message, msg.ok ? 'good' : 'bad'));
    },
    upgradeEquipmentAction: (key) => {
      let msg: { ok: boolean; message: string } = { ok: false, message: '' };
      commit((g) => { msg = upgradeEquipment(g, key); }, () => toast(msg.message, msg.ok ? 'good' : 'bad'));
    },
    hireStaffAction: (id) => {
      let msg: { ok: boolean; message: string } = { ok: false, message: '' };
      commit((g) => { msg = hireStaff(g, id); }, () => toast(msg.message, msg.ok ? 'good' : 'bad'));
    },
    fireStaffAction: (id) => {
      let msg: { ok: boolean; message: string } = { ok: false, message: '' };
      commit((g) => { msg = fireStaff(g, id); }, () => toast(msg.message, msg.ok ? 'good' : 'bad'));
    },
    acceptSponsor: (id) => {
      let msg: { ok: boolean; message: string } = { ok: false, message: '' };
      commit((g) => { msg = acceptSponsorOffer(g, id); }, () => toast(msg.message, msg.ok ? 'good' : 'bad'));
    },
    declineSponsor: (id) => commit((g) => { declineSponsorOffer(g, id); }, () => toast('Sponsor teklifi reddedildi.', 'neutral')),

    /* ---------------- Sözleşme & transfer ---------------- */
    renewContractAction: (playerId, years, generosity) => {
      let result = { ok: false, message: '' };
      commit((g) => { result = renewContract(g, playerId, years, generosity); }, () => { if (result.message) toast(result.message, result.ok ? 'good' : 'bad'); });
      return result;
    },
    releasePlayerAction: (playerId) => {
      let msg: { ok: boolean; message: string } = { ok: false, message: '' };
      commit((g) => { msg = releaseUserPlayer(g, playerId); }, () => toast(msg.message, msg.ok ? 'good' : 'bad'));
    },
    toggleShortlist: (playerId) => commit((g) => {
      if (g.shortlist.includes(playerId)) { g.shortlist = g.shortlist.filter((id) => id !== playerId); toast('Oyuncu kısa listeden çıkarıldı.', 'neutral'); }
      else { g.shortlist.push(playerId); toast('Oyuncu kısa listeye eklendi.', 'good'); }
    }),
    makeTransferOffer: (offer) => {
      let result = { ok: false, message: '' };
      commit((g) => { result = evaluateTransferOffer(g, offer); }, () => { if (result.message) toast(result.message, result.ok ? 'good' : 'bad'); });
      return result;
    },
    respondOffer: (offerId, action) => {
      let result = { ok: false, message: '' };
      commit((g) => { result = respondIncomingOffer(g, offerId, action); }, () => { if (result.message) toast(result.message, result.ok ? 'good' : 'bad'); });
    },

    /* ---------------- Akademi ---------------- */
    scoutAcademy: () => {
      let msg: { ok: boolean; message: string } = { ok: false, message: '' };
      commit((g) => { msg = scoutAcademyProspect(g); }, () => toast(msg.message, msg.ok ? 'good' : 'bad'));
    },
    promoteAcademy: (playerId) => {
      let msg: { ok: boolean; message: string } = { ok: false, message: '' };
      commit((g) => { msg = promoteAcademyPlayer(g, playerId); }, () => toast(msg.message, msg.ok ? 'good' : 'bad'));
    },
    releaseAcademy: (playerId) => {
      let msg: { ok: boolean; message: string } = { ok: false, message: '' };
      commit((g) => { msg = releaseAcademyPlayer(g, playerId); }, () => toast(msg.message, msg.ok ? 'good' : 'bad'));
    },

    /* ---------------- Olaylar ---------------- */
    resolveEvent: (eventId, choiceId) => {
      commit((g) => { resolvePendingEvent(g, eventId, choiceId); });
    },
    dismissEventResult: () => {
      commit((g) => {
        g.eventResult = null;
        finishIfRolloverDue(g);
      }, (g) => {
        if (g.seasonReport) toast('Sezon tamamlandı! Sezon raporunu incele.', 'epic');
        else if (g.pendingMatchId) toast('Sıradaki durak: maç günü!', 'good');
      });
    },

    /* ---------------- Maç ---------------- */
    startPendingMatch: () => {
      const g = get().game; if (!g || !g.pendingMatchId) { toast('Şu anda oynanacak bir maç yok.', 'bad'); return; }
      get().startMatchById(g.pendingMatchId);
    },
    startMatchById: (fixtureId) => {
      const cur = get().game; if (!cur) return;
      const f = cur.fixtures.find((x) => x.id === fixtureId);
      if (!f) return;
      if (f.day > cur.day) { toast(`Bu maç ${f.day}. günde. Önce takvimi ilerlet.`, 'bad'); return; }
      if (cur.pendingEvents.length || cur.eventResult) { toast('Önce bekleyen kararı çözmelisin.', 'bad'); return; }
      const g = structuredClone(cur);
      const res = openMatchSession(g, fixtureId);
      if (!res.ok) { toast(res.message ?? 'Maç başlatılamadı.', 'bad'); return; }
      autosaveGame(g); set({ game: g, selectedPlayerId: null });
    },
    draftPick: (champId) => {
      const cur = get().game; if (!cur?.matchSession?.draft) return;
      const g = structuredClone(cur); const session = g.matchSession!; const draft = session.draft!;
      if (!isUserDraftTurn(draft)) return;
      const res = userDraftAction(g, draft, champId);
      if (!res.ok) { if (res.message) toast(res.message, 'bad'); return; }
      if (draft.complete) session.draftModifier = { home: 0, away: 0, notes: [] };
      autosaveGame(g); set({ game: g });
    },
    confirmDraft: () => {
      const cur = get().game; if (!cur?.matchSession?.draft) return;
      const g = structuredClone(cur); const res = submitDraft(g, g.matchSession!);
      if (!res.ok) { toast(res.message ?? 'Draft tamamlanamadı.', 'bad'); return; }
      autosaveGame(g); set({ game: g });
    },
    setSeriesTactic: (style) => {
      const cur = get().game; if (!cur?.matchSession) return;
      const g = structuredClone(cur); g.matchSession!.tacticOverride = style;
      autosaveGame(g); set({ game: g });
    },
    nextGame: () => {
      const cur = get().game; if (!cur?.matchSession) return;
      const g = structuredClone(cur); const session = g.matchSession!;
      const wasResult = session.stage === 'result';
      if (wasResult) return;
      simulateSessionNextGame(g, session);
      if (session.stage === 'result') afterUserMatchEvents(g, session.fixtureId);
      autosaveGame(g); set({ game: g });
    },
    closeMatch: () => {
      const cur = get().game; if (!cur?.matchSession) return;
      if (cur.matchSession.stage !== 'result') { toast('Maç tamamlanmadan kapatılamaz.', 'bad'); return; }
      const g = structuredClone(cur); g.matchSession = null; g.pendingMatchId = null;
      ensureBrackets(g);
      autosaveGame(g); set({ game: g, screen: 'competitions' });
      toast('Maç tamamlandı. Detaylı analizler Competitions ekranında.', 'good');
    },
    dismissSeasonReport: () => {
      commit((g) => { g.seasonReport = null; }, () => {
        const g = get().game;
        if (g && isTransferWindow(g.day)) toast('Yeni sezon başladı. Transfer penceresi açık!', 'good');
      });
    },
  };
});

/* Yardımcı seçiciler */
export const selectPendingEvent = () => {
  const g = useGame.getState().game;
  if (!g || !g.pendingEvents.length) return null;
  return g.pendingEvents[0];
};
export const selectDraftInfo = () => {
  const g = useGame.getState().game;
  if (!g?.matchSession?.draft) return null;
  return { draft: g.matchSession.draft, scores: draftScores(g, g.matchSession.draft), canPick: isUserDraftTurn(g.matchSession.draft) };
};
export { getMainPlayers, getAcademyPlayers, getNextUserFixture, getUserTeam, freeAgentDemand, contractDemand, ensureUserRoster, DIFFICULTY_SETTINGS, money };
