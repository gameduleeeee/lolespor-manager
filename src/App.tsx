import { useEffect, useState } from 'react';
import {
  ArrowLeftRight, Briefcase, CalendarDays, Dumbbell, FastForward, Globe2, GraduationCap, Handshake, History, Home,
  LayoutDashboard, LogOut, Menu, Monitor, Newspaper, Play, Save, Target, Trophy, Users, Wallet, X,
} from 'lucide-react';
import { useGame, type ScreenId } from './store';
import { formatDate, formatDayName, money } from './game/data';
import { getUserTeam } from './game/core';
import Onboarding from './ui/Onboarding';
import Dashboard from './ui/Dashboard';
import SquadScreen, { TransfersScreen, AcademyScreen, PlayerModal } from './ui/SquadScreens';
import {
  TacticsScreen, TrainingScreen, HouseScreen, EquipmentScreen, StaffScreen, SponsorsScreen, FinancesScreen,
} from './ui/ManagementScreens';
import { CompetitionsScreen, RankingsScreen, HistoryScreen, EventsScreen } from './ui/WorldScreens';
import { EventModal, MatchCenter, SeasonReportModal, SaveModal, ToastHost } from './ui/Overlays';

const NAV: { group: string; items: { id: ScreenId; label: string; icon: React.ReactNode }[] }[] = [
  { group: 'GENEL', items: [{ id: 'dashboard', label: 'Panel', icon: <LayoutDashboard size={18} /> }] },
  {
    group: 'KULÜP', items: [
      { id: 'squad', label: 'Kadro', icon: <Users size={18} /> },
      { id: 'tactics', label: 'Taktik', icon: <Target size={18} /> },
      { id: 'training', label: 'Antrenman', icon: <Dumbbell size={18} /> },
      { id: 'transfers', label: 'Transferler', icon: <ArrowLeftRight size={18} /> },
      { id: 'academy', label: 'Akademi', icon: <GraduationCap size={18} /> },
    ],
  },
  {
    group: 'TESİS & EKİP', items: [
      { id: 'house', label: 'Oyun Evi', icon: <Home size={18} /> },
      { id: 'equipment', label: 'Ekipman', icon: <Monitor size={18} /> },
      { id: 'staff', label: 'Personel', icon: <Briefcase size={18} /> },
    ],
  },
  {
    group: 'KULÜP İŞLERİ', items: [
      { id: 'sponsors', label: 'Sponsorlar', icon: <Handshake size={18} /> },
      { id: 'finances', label: 'Finans', icon: <Wallet size={18} /> },
    ],
  },
  {
    group: 'DÜNYA', items: [
      { id: 'competitions', label: 'Müsabakalar', icon: <Trophy size={18} /> },
      { id: 'rankings', label: 'Dünya Sıralaması', icon: <Globe2 size={18} /> },
      { id: 'events', label: 'Olaylar', icon: <Newspaper size={18} /> },
      { id: 'history', label: 'Tarihçe', icon: <History size={18} /> },
    ],
  },
];

function phaseLabel(p: 'regular' | 'playoffs' | 'worlds'): string {
  return p === 'regular' ? 'Normal Sezon' : p === 'playoffs' ? 'Playofflar' : 'Dünya Şampiyonası';
}

export default function App() {
  const { booted, init, game, screen, go, advance, exitToTitle, notify } = useGame();
  const [saveModal, setSaveModal] = useState<'save' | 'load' | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => { init(); }, [init]);
  useEffect(() => { setMenuOpen(false); }, [screen]);

  // Klavye kısayolları: boşluk = 1 gün ilerle (modal açık değilken)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || !game) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.tagName === 'BUTTON')) return;
      if (game.pendingEvents.length || game.eventResult || game.matchSession || game.seasonReport || game.pendingMatchId) return;
      e.preventDefault();
      advance(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, advance]);

  if (!booted) {
    return <div className="boot-screen"><div className="boot-logo">RIFT DYNASTY</div><span>Yükleniyor…</span></div>;
  }

  if (!game) {
    return (
      <>
        <Onboarding />
        <ToastHost />
      </>
    );
  }

  const user = getUserTeam(game);
  const blockedByModal = game.pendingEvents.length > 0 || !!game.eventResult || !!game.matchSession || !!game.seasonReport;
  const canAdvance = !blockedByModal && !game.pendingMatchId;

  const handleAdvance = (days: number) => {
    if (blockedByModal) return;
    if (game.pendingMatchId) { notify('Maç günü! Önce maçını oynamalısın.', 'bad'); return; }
    advance(days);
  };

  const renderScreen = () => {
    switch (screen) {
      case 'dashboard': return <Dashboard />;
      case 'squad': return <SquadScreen />;
      case 'transfers': return <TransfersScreen />;
      case 'academy': return <AcademyScreen />;
      case 'tactics': return <TacticsScreen />;
      case 'training': return <TrainingScreen />;
      case 'house': return <HouseScreen />;
      case 'equipment': return <EquipmentScreen />;
      case 'staff': return <StaffScreen />;
      case 'sponsors': return <SponsorsScreen />;
      case 'finances': return <FinancesScreen />;
      case 'competitions': return <CompetitionsScreen />;
      case 'rankings': return <RankingsScreen />;
      case 'events': return <EventsScreen />;
      case 'history': return <HistoryScreen />;
      default: return <Dashboard />;
    }
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="side-brand">
          <div className="sb-mark" style={{ background: `linear-gradient(135deg, ${user.colors.primary}, ${user.colors.secondary})` }}>{user.short.slice(0, 1)}</div>
          <div><b>RIFT DYNASTY</b><span>{user.name}</span></div>
          <button className="icon-btn side-close" onClick={() => setMenuOpen(false)} aria-label="Menüyü kapat"><X size={18} /></button>
        </div>
        <nav className="side-nav">
          {NAV.map((grp) => (
            <div key={grp.group} className="nav-group">
              <span className="nav-title">{grp.group}</span>
              {grp.items.map((it) => (
                <button key={it.id} className={`nav-item ${screen === it.id ? 'active' : ''}`} onClick={() => go(it.id)}>
                  {it.icon}<span>{it.label}</span>
                  {it.id === 'transfers' && game.incomingOffers.length > 0 && <em className="nav-badge">{game.incomingOffers.length}</em>}
                  {it.id === 'competitions' && game.pendingMatchId && <em className="nav-badge live" />}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="side-foot">
          <div className="side-club"><span>Kulüp Bütçesi</span><b className={game.budget < 0 ? 'bad' : ''}>{money(game.budget)}</b></div>
          <div className="side-actions">
            <button className="side-btn" onClick={() => setSaveModal('save')}><Save size={15} /> Kaydet</button>
            <button className="side-btn" onClick={() => setSaveModal('load')}><CalendarDays size={15} /> Yükle</button>
            <button className="side-btn danger" onClick={exitToTitle}><LogOut size={15} /> Çıkış</button>
          </div>
        </div>
      </aside>
      {menuOpen && <div className="side-scrim" onClick={() => setMenuOpen(false)} />}

      <div className="main-area">
        <header className="topbar">
          <div className="tb-left">
            <button className="icon-btn menu-btn" onClick={() => setMenuOpen(true)} aria-label="Menü"><Menu size={20} /></button>
            <div className="tb-date"><b>{formatDate(game.day)}</b><span>{formatDayName(game.day)} · Sezon {game.season} · {phaseLabel(game.phase)}</span></div>
          </div>
          <div className="tb-right">
            <div className="tb-budget"><span>Bütçe</span><b className={game.budget < 0 ? 'bad' : ''}>{money(game.budget, true)}</b></div>
            {game.pendingMatchId ? (
              <button className="btn btn-primary btn-sm pulse" onClick={() => go('competitions')}><Play size={15} /> Maç Günü</button>
            ) : (
              <>
                <button className="btn btn-secondary btn-sm" onClick={() => handleAdvance(1)} disabled={!canAdvance} title="1 gün ilerle (Boşluk)"><Play size={14} /> 1 Gün</button>
                <button className="btn btn-primary btn-sm" onClick={() => handleAdvance(7)} disabled={!canAdvance} title="7 gün ilerle"><FastForward size={15} /> 1 Hafta</button>
              </>
            )}
            <button className="icon-btn tb-save" onClick={() => setSaveModal('save')} aria-label="Kaydet"><Save size={18} /></button>
          </div>
        </header>
        <main className="content">{renderScreen()}</main>
      </div>

      <PlayerModal />
      <EventModal />
      <MatchCenter />
      <SeasonReportModal />
      {saveModal && <SaveModal mode={saveModal} onClose={() => setSaveModal(null)} />}
      <ToastHost />
    </div>
  );
}
