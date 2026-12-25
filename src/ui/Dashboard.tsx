import { useMemo } from 'react';
import {
  Activity, ArrowRight, CalendarDays, ChevronRight, CircleDollarSign, Clock, Crown, Flame, HeartPulse, Inbox,
  Newspaper, Play, Shield, Sparkles, Star, Swords, Target, TrendingDown, TrendingUp, Trophy, Users, Wallet, Zap,
} from 'lucide-react';
import { useGame } from '../store';
import {
  getMainPlayers, getNextUserFixture, getStandings, getTeam, getUserTeam, getLastUserFixtures, seriesScore,
  fixtureWinnerId, getFinalFixture, getAcademyPlayers, overall, projectWeekly, formLabel, moraleLabel, tacticTr,
} from '../game/core';
import { LEAGUE_NAME, formatDate, formatDayName, formatShortDate, money, ROLE_LABEL, TACTIC_STYLES, isTransferWindow, SEASON_ROLLOVER_DAY } from '../game/data';
import { Bar, OvrBadge, Portrait, Sparkline, TeamLogo, formColor, moodColor, EmptyState } from './visuals';

export default function Dashboard() {
  const g = useGame((s) => s.game)!;
  const { go, startPendingMatch, startMatchById, advance, openPlayer } = useGame();
  const user = getUserTeam(g);
  const next = getNextUserFixture(g);
  const standings = getStandings(g);
  const myRank = standings.findIndex((r) => r.teamId === user.id) + 1;
  const main = getMainPlayers(g, user.id);
  const starters = Object.values(g.lineup).map((id) => (id ? g.players[id] : null)).filter(Boolean);
  const averageMorale = main.length ? main.reduce((s, p) => s + p.morale, 0) / main.length : 0;
  const averageFatigue = main.length ? main.reduce((s, p) => s + p.fatigue, 0) / main.length : 0;
  const proj = projectWeekly(g);
  const last = getLastUserFixtures(g, 4);
  const opponent = next ? getTeam(g, next.homeId === user.id ? next.awayId : next.homeId) : null;
  const oppSquad = opponent ? getMainPlayers(g, opponent.id) : [];
  const oppStrength = oppSquad.length ? oppSquad.reduce((s, p) => s + overall(p), 0) / oppSquad.length : 0;
  const isHome = next?.homeId === user.id;
  const daysTo = next ? Math.max(0, next.day - g.day) : 0;
  const pending = !!g.pendingMatchId;
  const final = getFinalFixture(g, g.season, 'final');
  const worldFinal = getFinalFixture(g, g.season, 'worlds-final');
  const topPerformer = [...main].sort((a, b) => (b.seasonStats.ratingSum / Math.max(1, b.seasonStats.games)) - (a.seasonStats.ratingSum / Math.max(1, a.seasonStats.games)) || b.form - a.form)[0];

  const budgetPoints = useMemo(() => {
    const entries = [...g.ledger].slice(0, 60).reverse();
    let running = g.budget;
    const pts: number[] = [];
    // geçmişten bugüne yaklaşık bütçe eğrisi
    const back = [...entries].reverse();
    let bal = g.budget;
    for (const e of back) { pts.push(bal); bal -= e.amount; }
    pts.push(g.budget);
    if (pts.length < 2) pts.unshift(g.budget);
    return pts;
  }, [g.ledger, g.budget]);

  const todayFixtures = g.fixtures.filter((f) => f.season === g.season && f.day === g.day && !f.played && f.homeId !== user.id && f.awayId !== user.id).slice(0, 3);
  const expiring = main.filter((p) => p.contractUntil - g.season <= 1 && !p.loanOwnerId);

  return (
    <div className="screen dashboard">
      <div className="dash-hero-grid">
        <section className={`match-hero ${pending ? 'is-live' : ''}`} style={{ background: opponent ? `radial-gradient(90% 150% at 100% 0%, ${opponent.colors.primary}33, transparent 55%), linear-gradient(135deg, #101827 0%, #0a0f1b 70%)` : undefined }}>
          <div className="hero-top">
            <span className="eyebrow"><Swords size={14} /> {next?.label ?? 'SEZON TAMAMLANDI'}</span>
            {pending ? <span className="live-pill"><span className="live-dot" /> MAÇ GÜNÜ</span> : next ? <span className="date-pill"><CalendarDays size={13} /> {formatDate(next.day)} · {formatDayName(next.day)}</span> : <span className="date-pill"><Trophy size={13} /> Sezon bitti</span>}
          </div>
          {next && opponent ? (
            <>
              <div className="hero-matchup">
                <div className="hero-team">
                  <TeamLogo team={user} size={76} glow />
                  <div><strong>{user.short}</strong><span>{isHome ? 'Ev sahibi' : 'Deplasman'}</span></div>
                </div>
                <div className="hero-vs">
                  <span className="vs">VS</span>
                  <small>{next.format === 1 ? 'BO1' : next.format === 3 ? 'BO3' : 'BO5'} · {next.stage === 'regular' ? `Hafta ${next.round + 1}` : next.label}</small>
                  {!pending && <div className="countdown">{daysTo === 0 ? 'Bugün' : `${daysTo} gün kaldı`}</div>}
                </div>
                <div className="hero-team right">
                  <div><strong>{opponent.short}</strong><span>{isHome ? 'Deplasman' : 'Ev sahibi'} · İtibar {opponent.reputation}</span></div>
                  <TeamLogo team={opponent} size={76} glow />
                </div>
              </div>
              <div className="hero-meta">
                <div><span>Rakip tarzı</span><b>{tacticTr(opponent.style)}</b></div>
                <div><span>Kadro gücü</span><b>{oppStrength ? oppStrength.toFixed(1) : '-'}</b></div>
                <div><span>Bizim tarz</span><b>{tacticTr(user.style)}</b></div>
                <div><span>Hazırlık</span><b>{g.flags.prepBonus > 0 ? 'Analiz avantajı açık' : 'Standart'}</b></div>
              </div>
              <div className="hero-actions">
                {pending ? (
                  <button className="btn btn-primary btn-lg pulse" onClick={startPendingMatch}><Play size={19} /> Maça Çık — Draftı Başlat</button>
                ) : (
                  <>
                    <button className="btn btn-primary btn-lg" onClick={() => advance(daysTo)} disabled={daysTo === 0}><Zap size={18} /> {daysTo === 0 ? 'Bugün maç var' : daysTo === 1 ? '1 gün ilerle' : `${daysTo} gün ilerle`}</button>
                    <button className="btn btn-secondary" onClick={() => go('competitions')}><CalendarDays size={17} /> Takvim</button>
                  </>
                )}
                <button className="btn btn-ghost" onClick={() => go('tactics')}><Target size={17} /> Taktik hazırla</button>
              </div>
            </>
          ) : (
            <EmptyState icon={<Trophy size={34} />} title="Bu sezon için maç kalmadı" text="Sezon sonu raporu ve yeni sezon hazırlıkları için takvimi ilerlet." />
          )}
          {g.seasonReport === null && g.day >= SEASON_ROLLOVER_DAY && !pending && <div className="hero-note">Sezon sonu işlemleri için 1 gün ilerlet.</div>}
        </section>

        <section className="team-pulse card">
          <div className="card-head"><div><span className="eyebrow">TAKIM NABZI</span><h3>{user.name}</h3></div><div className="rep-chip"><Shield size={14} /> İtibar {Math.round(user.reputation)}</div></div>
          <div className="pulse-top">
            <div className="ring-wrap"><div className="pulse-ring" style={{ ['--v' as string]: `${Math.round(averageMorale)}%`, ['--c' as string]: moodColor(averageMorale) }}><span>{Math.round(averageMorale)}</span></div><small>Ortalama Moral</small></div>
            <div className="pulse-ring" style={{ ['--v' as string]: `${Math.round(averageFatigue)}%`, ['--c' as string]: averageFatigue > 65 ? '#fb7185' : '#38bdf8' }}><span>{Math.round(averageFatigue)}</span></div>
            <div className="ring-wrap"><div className="pulse-ring" style={{ ['--v' as string]: `${Math.min(100, (user.reputation))}%`, ['--c' as string]: '#a78bfa' }}><span>{myRank}.</span></div><small>Lig Sırası</small></div>
          </div>
          <div className="pulse-rows">
            <button className="pulse-row" onClick={() => go('finances')}><span className="pr-ico blue"><Wallet size={16} /></span><div><span>Kulüp Bütçesi</span><b>{money(g.budget)}</b></div><span className={`trend ${proj.net >= 0 ? 'up' : 'down'}`}>{proj.net >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}{money(proj.net)}/hf</span></button>
            <button className="pulse-row" onClick={() => go('transfers')}><span className="pr-ico purple"><Users size={16} /></span><div><span>Taraftar Kitlesi</span><b>{g.fans.toLocaleString('tr-TR')}</b></div><span className="trend up"><Sparkles size={13} /> {isTransferWindow(g.day) ? 'Pencere açık' : 'Pencere kapalı'}</span></button>
            <button className="pulse-row" onClick={() => go('competitions')}><span className="pr-ico green"><Trophy size={16} /></span><div><span>Sezon Durumu</span><b>{g.phase === 'regular' ? 'Normal Sezon' : g.phase === 'playoffs' ? 'Playofflar' : 'Dünya Şampiyonası'}</b></div><span className="trend neutral">{final?.played ? (fixtureWinnerId(final) === user.id ? 'Lig şampiyonu!' : 'Final oynandı') : `Hafta ${Math.min(18, Math.floor((g.day - 1) / 7) + 1)}/18`}</span></button>
            <button className="pulse-row" onClick={() => go('house')}><span className="pr-ico amber"><HeartPulse size={16} /></span><div><span>Antrenman Verimi</span><b>×{((1 + g.facilities.trainingArea * 0.1 + g.equipment.pc * 0.03) * (0.9 + g.facilities.coachRoom * 0.02)).toFixed(2)}</b></div><span className="trend neutral">Tesis Sv.{g.facilities.trainingArea}</span></button>
          </div>
        </section>
      </div>

      <div className="dash-grid">
        <section className="card standings-mini">
          <div className="card-head"><div><span className="eyebrow">LEO 2027</span><h3>Lig Sıralaması</h3></div><button className="link-btn" onClick={() => go('competitions')}>Tümü <ChevronRight size={14} /></button></div>
          <div className="mini-table">
            <div className="mt-row mt-head"><span>#</span><span>Takım</span><span>G</span><span>M</span><span>Seri</span><span>Puan</span></div>
            {standings.map((row, i) => {
              const t = getTeam(g, row.teamId);
              return (
                <div key={row.teamId} className={`mt-row ${t.isUser ? 'me' : ''} ${i < 4 ? 'top4' : ''}`}>
                  <span className="mt-pos">{i + 1}</span>
                  <span className="mt-team"><TeamLogo team={t} size={24} /><b>{t.short}</b><em>{t.name}</em></span>
                  <span>{row.wins}</span><span>{row.losses}</span><span className={row.diff >= 0 ? 'good' : 'bad'}>{row.diff > 0 ? '+' : ''}{row.diff}</span><span className="mt-pts">{row.wins * 3}</span>
                </div>
              );
            })}
          </div>
          <div className="table-note">İlk 4 takım playofflara kalır. Finalistler Dünya Şampiyonası'na gider.</div>
        </section>

        <section className="card recent-card">
          <div className="card-head"><div><span className="eyebrow">FORM TAKİBİ</span><h3>Son Maçlar</h3></div><span className={`streak-pill ${g.flags.winsStreak > 0 ? 'win' : g.flags.lossesStreak > 0 ? 'loss' : ''}`}>{g.flags.winsStreak > 1 ? <><Flame size={13} /> {g.flags.winsStreak} galibiyet serisi</> : g.flags.lossesStreak > 1 ? `${g.flags.lossesStreak} mağlubiyet serisi` : 'Seri yok'}</span></div>
          {last.length === 0 ? <EmptyState icon={<Swords size={28} />} title="Henüz maç oynanmadı" text="İlk maçına çıkmak için takvimi ilerlet." /> : (
            <div className="result-list">
              {last.map((f) => {
                const home = getTeam(g, f.homeId), away = getTeam(g, f.awayId); const sc = seriesScore(f); const won = fixtureWinnerId(f) === user.id;
                return (
                  <div key={f.id} className="result-row">
                    <span className={`res-badge ${won ? 'win' : 'loss'}`}>{won ? 'G' : 'M'}</span>
                    <div className="res-teams"><TeamLogo team={home} size={24} /><span>{home.short}</span><b>{sc.home} - {sc.away}</b><span>{away.short}</span><TeamLogo team={away} size={24} /></div>
                    <div className="res-meta"><b>{f.label}</b><span>{formatShortDate(f.day)}</span></div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="next-fixtures">
            {g.fixtures.filter((f) => f.season === g.season && (f.homeId === user.id || f.awayId === user.id) && !f.played && f.day > g.day).slice(0, 3).map((f) => {
              const o = getTeam(g, f.homeId === user.id ? f.awayId : f.homeId);
              return <div key={f.id} className="next-row"><Clock size={14} /><span>{f.label}</span><TeamLogo team={o} size={20} /><b>{f.homeId === user.id ? 'vs' : '@'} {o.short}</b><em>{formatShortDate(f.day)}</em></div>;
            })}
          </div>
        </section>

        <section className="card decisions-card">
          <div className="card-head"><div><span className="eyebrow">GÜNDEM</span><h3>Bekleyen Kararlar</h3></div><Inbox size={18} className="muted" /></div>
          <div className="decision-list">
            {g.incomingOffers.length > 0 && <button className="decision-item urgent" onClick={() => go('transfers')}><span className="di-ico"><Inbox size={17} /></span><div><b>{g.incomingOffers.length} transfer teklifi yanıt bekliyor</b><span>En yüksek teklif: {money(Math.max(...g.incomingOffers.map((o) => o.fee)))}</span></div><ChevronRight size={16} /></button>}
            {expiring.length > 0 && <button className="decision-item" onClick={() => go('squad')}><span className="di-ico"><Activity size={17} /></span><div><b>{expiring.length} oyuncunun sözleşmesi sezon sonunda bitiyor</b><span>{expiring.slice(0, 2).map((p) => p.nickname).join(', ')}{expiring.length > 2 ? '…' : ''} ile uzatma görüşmesi yap</span></div><ChevronRight size={16} /></button>}
            {next && !pending && next.day - g.day > 1 && <button className="decision-item" onClick={() => go('tactics')}><span className="di-ico"><Target size={17} /></span><div><b>{opponent?.short} maçı öncesi taktik hazırlığı</b><span>Rakip {tacticTr(opponent?.style ?? 'balanced')} oynuyor. Karşı planını seç.</span></div><ChevronRight size={16} /></button>}
            {g.sponsorOffers.length > 0 && <button className="decision-item" onClick={() => go('sponsors')}><span className="di-ico"><CircleDollarSign size={17} /></span><div><b>{g.sponsorOffers.length} sponsor teklifi masada</b><span>Haftalık gelirini artırmak için incele.</span></div><ChevronRight size={16} /></button>}
            {g.shortlist.length > 0 && <button className="decision-item" onClick={() => go('transfers')}><span className="di-ico"><Star size={17} /></span><div><b>Kısa listede {g.shortlist.length} oyuncu var</b><span>Scout raporlarını ve fiyatları karşılaştır.</span></div><ChevronRight size={16} /></button>}
            {g.pendingEvents.length === 0 && g.incomingOffers.length === 0 && expiring.length === 0 && g.sponsorOffers.length === 0 && <EmptyState icon={<Sparkles size={26} />} title="Şu an acil karar yok" text="Takvimi ilerlettikçe yeni fırsatlar ve sorunlar gündeme gelecek." />}
          </div>
        </section>

        <section className="card squad-mood-card">
          <div className="card-head"><div><span className="eyebrow">SOYUNMA ODASI</span><h3>Oyuncu Morali</h3></div><button className="link-btn" onClick={() => go('squad')}>Kadro <ChevronRight size={14} /></button></div>
          <div className="mood-list">
            {starters.filter(Boolean).slice(0, 5).map((p) => {
              const pl = p!;
              return (
                <button key={pl.id} className="mood-row" onClick={() => openPlayer(pl.id)}>
                  <Portrait player={pl} team={user} size={38} />
                  <div className="mood-info"><div><b>{pl.nickname}</b><span>{ROLE_LABEL[pl.role]} · {pl.name}</span></div><Bar value={pl.morale} color={moodColor(pl.morale)} /><div className="mood-sub"><span style={{ color: moodColor(pl.morale) }}>{moraleLabel(pl.morale)}</span><span>{pl.seasonStats.games > 0 ? `Ort. ${(pl.seasonStats.ratingSum / pl.seasonStats.games).toFixed(2)}` : 'Maç yok'}</span></div></div>
                  <OvrBadge value={overall(pl)} size="sm" />
                </button>
              );
            })}
          </div>
        </section>

        <section className="card news-card">
          <div className="card-head"><div><span className="eyebrow">HABER AKIŞI</span><h3>Güncel Olaylar</h3></div><button className="link-btn" onClick={() => go('events')}>Tümü <ChevronRight size={14} /></button></div>
          <div className="news-list">
            {g.news.slice(0, 6).map((n) => (
              <div key={n.id} className={`news-row tone-${n.tone}`}>
                <span className="news-dot" />
                <div><div className="news-meta"><span>{n.category}</span><time>Sezon {n.season} · {formatShortDate(n.day)}</time></div><b>{n.title}</b><p>{n.body}</p></div>
              </div>
            ))}
          </div>
        </section>

        <section className="card finance-mini">
          <div className="card-head"><div><span className="eyebrow">FİNANS</span><h3>Bütçe Eğilimi</h3></div><button className="link-btn" onClick={() => go('finances')}>Detay <ChevronRight size={14} /></button></div>
          <div className="fin-headline"><div><span>Mevcut Bütçe</span><b className={g.budget < 0 ? 'bad' : ''}>{money(g.budget)}</b></div><div className="right"><span>Haftalık Net</span><b className={proj.net >= 0 ? 'good' : 'bad'}>{proj.net >= 0 ? '+' : ''}{money(proj.net)}</b></div></div>
          <Sparkline points={budgetPoints} color={g.budget < 0 ? '#fb7185' : '#38bdf8'} height={78} />
          <div className="fin-split">
            <div><span className="dot income" /> Gelir <b>{money(proj.totalIncome)}</b></div>
            <div><span className="dot expense" /> Gider <b>{money(proj.totalExpense)}</b></div>
          </div>
        </section>

        <section className="card performer-card">
          <div className="card-head"><div><span className="eyebrow">SEZONUN ÖNE ÇIKANI</span><h3>Formda İsim</h3></div><Star size={18} className="gold" /></div>
          {topPerformer && (
            <div className="performer">
              <Portrait player={topPerformer} team={user} size={86} />
              <div className="performer-main"><h4>{topPerformer.nickname}</h4><span>{topPerformer.name} · {ROLE_LABEL[topPerformer.role]} · {topPerformer.age} yaş</span>
                <div className="performer-stats"><div><span>Genel</span><b><OvrBadge value={overall(topPerformer)} size="sm" /></b></div><div><span>Form</span><b style={{ color: formColor(topPerformer.form) }}>{formLabel(topPerformer.form)}</b></div><div><span>Ort. Reyting</span><b>{topPerformer.seasonStats.games ? (topPerformer.seasonStats.ratingSum / topPerformer.seasonStats.games).toFixed(2) : '—'}</b></div><div><span>Güven</span><b>{Math.round(topPerformer.trust)}</b></div></div>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={() => openPlayer(topPerformer.id)}>Profil <ArrowRight size={14} /></button>
            </div>
          )}
          <div className="performer-foot"><span><Users size={14} /> Kadro ort. moral {Math.round(averageMorale)}/100</span><span><HeartPulse size={14} /> Ort. yorgunluk {Math.round(averageFatigue)}/100</span><span><Crown size={14} /> Akademi: {getAcademyPlayers(g).length} oyuncu</span></div>
        </section>
      </div>
    </div>
  );
}
