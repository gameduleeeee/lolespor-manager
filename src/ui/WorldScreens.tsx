import { useMemo, useState, type ReactNode } from 'react';
import {
  Activity, Award, CalendarDays, ChevronRight, Clock, Crown, Flame, Globe2, History, Info, ListFilter, Medal,
  Newspaper, Play, Shield, Sparkles, Star, Swords, Trophy, Users,
} from 'lucide-react';
import { useGame } from '../store';
import {
  LEAGUE_NAME, LEAGUE_REGION, ROLE_SHORT, formatDate, formatDayName, formatShortDate, money,
} from '../game/data';
import {
  fixtureWinnerId, getFinalFixture, getLastUserFixtures, getStandings, getTeam, getUserFixtures, getUserTeam,
  regularSeasonComplete, rosterRating, seriesScore, tacticTr,
} from '../game/core';
import { getWorldRankings } from '../game/world';
import type { Fixture } from '../types';
import { Bar, EmptyState, Portrait, Tag, TeamLogo, formColor } from './visuals';

function ScreenHead({ eyebrow, title, text, children }: { eyebrow: string; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="screen-head">
      <div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{text}</p></div>
      {children && <div className="head-actions">{children}</div>}
    </div>
  );
}

/* ================================================================== */
/* MÜSABAKALAR                                                         */
/* ================================================================== */
export function CompetitionsScreen() {
  const g = useGame((s) => s.game)!;
  const { startMatchById, startPendingMatch, advance, go } = useGame();
  const user = getUserTeam(g);
  const [tab, setTab] = useState<'table' | 'fixtures' | 'bracket'>('table');
  const standings = getStandings(g);
  const myFixtures = getUserFixtures(g);
  const next = myFixtures.find((f) => !f.played) ?? null;
  const pending = !!g.pendingMatchId;
  const blocked = g.pendingEvents.length > 0 || !!g.eventResult || !!g.matchSession;
  const seasonFixtures = g.fixtures.filter((f) => f.season === g.season);
  const stageFixtures = (stage: Fixture['stage']) => seasonFixtures.filter((f) => f.stage === stage).sort((a, b) => a.id.localeCompare(b.id));
  const final = getFinalFixture(g, g.season, 'final');
  const worldFinal = getFinalFixture(g, g.season, 'worlds-final');
  const champion = final?.played ? getTeam(g, fixtureWinnerId(final) as string) : null;
  const worldChampion = worldFinal?.played ? getTeam(g, fixtureWinnerId(worldFinal) as string) : null;
  const playedCount = myFixtures.filter((f) => f.played).length;
  const regularDone = regularSeasonComplete(g);

  const canPlay = (f: Fixture) => !f.played && (f.homeId === user.id || f.awayId === user.id) && !blocked && (f.id === g.pendingMatchId || f.day <= g.day);

  const fixtureRow = (f: Fixture, showStage = true) => {
    const home = getTeam(g, f.homeId), away = getTeam(g, f.awayId);
    const sc = seriesScore(f);
    const winner = fixtureWinnerId(f);
    const userIn = f.homeId === user.id || f.awayId === user.id;
    return (
      <div key={f.id} className={`fx-row ${userIn ? 'mine' : ''} ${f.played ? 'played' : ''}`}>
        <div className="fx-when"><b>{f.label.replace('Dünya Şampiyonası — ', 'Worlds ')}</b><span>{formatShortDate(f.day)} · {formatDayName(f.day)}</span></div>
        <div className="fx-teams">
          <div className={`fx-team ${winner === home.id ? 'win' : ''}`}><TeamLogo team={home} size={26} /><span>{home.name}</span><b>{f.format === 1 ? 'BO1' : f.format === 3 ? 'BO3' : 'BO5'}</b></div>
          <div className="fx-score">{f.played ? <><b>{sc.home}</b><em>-</em><b>{sc.away}</b></> : <em className="vs">vs</em>}</div>
          <div className={`fx-team right ${winner === away.id ? 'win' : ''}`}><b>{f.format === 1 ? 'BO1' : f.format === 3 ? 'BO3' : 'BO5'}</b><span>{away.name}</span><TeamLogo team={away} size={26} /></div>
        </div>
        <div className="fx-act">
          {showStage && !f.played && f.stage !== 'regular' && !userIn && <Tag>{f.day <= g.day ? 'Oynanıyor' : 'Bekliyor'}</Tag>}
          {canPlay(f) ? (
            f.id === g.pendingMatchId
              ? <button className="btn btn-primary btn-sm pulse" onClick={startPendingMatch}><Play size={14} /> Maça Çık</button>
              : <button className="btn btn-secondary btn-sm" onClick={() => startMatchById(f.id)}><Play size={14} /> Oyna</button>
          ) : f.played && userIn ? <Tag tone={winner === user.id ? 'good' : 'bad'}>{winner === user.id ? 'Galibiyet' : 'Mağlubiyet'}</Tag> : null}
        </div>
      </div>
    );
  };

  const bracketCol = (title: string, stage: Fixture['stage'], day: number, emptyText: string) => {
    const list = stageFixtures(stage);
    return (
      <div className="bracket-col">
        <div className="br-head"><span className="eyebrow">{title}</span><em>{formatShortDate(day)}</em></div>
        {list.length === 0 ? <div className="br-empty">{emptyText}</div> : list.map((f) => {
          const home = getTeam(g, f.homeId), away = getTeam(g, f.awayId);
          const sc = seriesScore(f);
          const winner = fixtureWinnerId(f);
          const userIn = f.homeId === user.id || f.awayId === user.id;
          return (
            <div key={f.id} className={`br-match ${userIn ? 'mine' : ''}`}>
              <div className={`br-team ${winner === home.id ? 'win' : ''}`}><TeamLogo team={home} size={22} /><span>{home.short}</span><b>{f.played ? sc.home : '—'}</b></div>
              <div className={`br-team ${winner === away.id ? 'win' : ''}`}><TeamLogo team={away} size={22} /><span>{away.short}</span><b>{f.played ? sc.away : '—'}</b></div>
              {!f.played && (<button className="br-play" disabled={!canPlay(f)} onClick={() => canPlay(f) && (f.id === g.pendingMatchId ? startPendingMatch() : startMatchById(f.id))}>{userIn ? <><Play size={12} /> {f.day <= g.day ? 'Maça çık' : formatShortDate(f.day)}</> : formatShortDate(f.day)}</button>)}
            </div>
          );
        })}
        {list.some((f) => f.played) && <div className="br-note">Tamamlanan maçlar işlendi.</div>}
      </div>
    );
  };

  return (
    <div className="screen">
      <ScreenHead eyebrow="LEO — LUNAR ESPORTS ORBIT" title="Müsabakalar" text="Normal sezon, playofflar ve Dünya Şampiyonası tek takvimde. Maç günü geldiğinde drafta çık, seriyi oyna ve puan durumunu takip et.">
        <div className="tabs">
          <button className={tab === 'table' ? 'active' : ''} onClick={() => setTab('table')}><Shield size={15} /> Puan Durumu</button>
          <button className={tab === 'fixtures' ? 'active' : ''} onClick={() => setTab('fixtures')}><CalendarDays size={15} /> Takvim</button>
          <button className={tab === 'bracket' ? 'active' : ''} onClick={() => setTab('bracket')}><Trophy size={15} /> Kupa Ağacı</button>
        </div>
      </ScreenHead>

      {pending && (
        <div className="notice good live-notice"><Flame size={16} /> Maç günü! <b>{next ? `${getTeam(g, next.homeId).short} vs ${getTeam(g, next.awayId).short}` : ''}</b> serisi seni bekliyor.
          <button className="btn btn-primary btn-sm pulse" onClick={startPendingMatch}><Play size={14} /> Maça Çık — Draft</button>
        </div>
      )}
      {!pending && next && next.day > g.day && (
        <div className="notice"><Clock size={15} /> Sıradaki maçın: {next.label} · {getTeam(g, next.homeId === user.id ? next.awayId : next.homeId).name} · {formatDate(next.day)} ({next.day - g.day} gün sonra).
          <button className="btn btn-secondary btn-sm" onClick={() => advance(next.day - g.day)}><ChevronRight size={14} /> Maç gününe ilerle</button>
        </div>
      )}

      {tab === 'table' && (
        <>
          <div className="comp-summary">
            <div className="card comp-card"><span className="eyebrow">LİG</span><b>{champion ? champion.name : 'Devam ediyor'}</b><small>{champion ? 'Sezon şampiyonu' : regularDone ? 'Playoff aşaması' : `Normal sezon · ${formatShortDate(next?.day ?? 126)}`}</small>{champion && <TeamLogo team={champion} size={40} glow />}</div>
            <div className="card comp-card"><span className="eyebrow">DÜNYA ŞAMPİYONASI</span><b>{worldChampion ? worldChampion.name : 'Bekleniyor'}</b><small>{worldChampion ? 'Worlds şampiyonu' : 'Finalistler ve 6 uluslararası takım'}</small>{worldChampion && <TeamLogo team={worldChampion} size={40} glow />}</div>
            <div className="card comp-card"><span className="eyebrow">KULÜBÜMÜZ</span><b>{user.name}</b><small>{playedCount} maç oynandı · {myFixtures.length - playedCount} maç kaldı</small><TeamLogo team={user} size={40} /></div>
          </div>
          <section className="card">
            <div className="card-head"><div><span className="eyebrow">{LEAGUE_NAME} · {LEAGUE_REGION}</span><h3>Normal Sezon Puan Durumu</h3></div><span className="muted">Sezon {g.season}</span></div>
            <div className="standings-table">
              <div className="st-row st-head"><span>#</span><span>Takım</span><span>O</span><span>G</span><span>M</span><span>Harita</span><span>Seri</span><span>Puan</span><span>Form</span></div>
              {standings.map((row, i) => {
                const t = getTeam(g, row.teamId);
                const recent = g.fixtures.filter((f) => f.season === g.season && f.stage === 'regular' && f.played && (f.homeId === t.id || f.awayId === t.id)).sort((a, b) => b.day - a.day).slice(0, 5).reverse();
                return (
                  <div key={row.teamId} className={`st-row ${t.isUser ? 'me' : ''} ${i < 4 ? 'top4' : ''}`}>
                    <span className="st-pos">{i + 1}</span>
                    <span className="st-team"><TeamLogo team={t} size={28} /><span><b>{t.name}</b><small>{t.short} · {t.region}</small></span></span>
                    <span>{row.played}</span><span className="good">{row.wins}</span><span className="bad">{row.losses}</span>
                    <span>{row.gameWins}-{row.gameLosses}</span><span className={row.diff >= 0 ? 'good' : 'bad'}>{row.diff > 0 ? '+' : ''}{row.diff}</span>
                    <span className="st-pts">{row.wins * 3}</span>
                    <span className="st-form">{recent.length === 0 ? <em className="muted">—</em> : recent.map((f) => <i key={f.id} className={fixtureWinnerId(f) === t.id ? 'w' : 'l'}>{fixtureWinnerId(f) === t.id ? 'G' : 'M'}</i>)}</span>
                  </div>
                );
              })}
            </div>
            <div className="table-note">İlk 4 takım yarı final oynar (1v4, 2v3 · Bo3). Final Bo5'tir; finalistler Dünya Şampiyonası'na katılır. Galibiyet 3 puan.</div>
          </section>
        </>
      )}

      {tab === 'fixtures' && (
        <div className="comp-cols">
          <section className="card">
            <div className="card-head"><div><span className="eyebrow">KULÜBÜMÜZÜN TAKVİMİ</span><h3>Maçlarımız</h3></div><span className="muted">{playedCount}/{myFixtures.length} oynandı</span></div>
            <div className="fx-list">{myFixtures.length === 0 ? <EmptyState icon={<CalendarDays size={28} />} title="Fikstür yok" text="Sezon takvimi henüz oluşturulmadı." /> : myFixtures.map((f) => fixtureRow(f))}</div>
          </section>
          <section className="card">
            <div className="card-head"><div><span className="eyebrow">BUGÜNÜN MAÇLARI</span><h3>{formatDate(g.day)}</h3></div><span className="muted">{formatDayName(g.day)}</span></div>
            {(() => {
              const todays = seasonFixtures.filter((f) => f.day === g.day && !f.played && f.homeId !== user.id && f.awayId !== user.id);
              if (todays.length === 0) return <EmptyState icon={<Swords size={26} />} title="Bugün başka maç yok" text="Diğer maç günleri için takvimi ilerlet." />;
              return <div className="fx-list">{todays.map((f) => fixtureRow(f, false))}</div>;
            })()}
            <div className="side-divider" />
            <div className="card-head"><div><span className="eyebrow">SON SONUÇLAR</span><h3>Lig Sonuçları</h3></div></div>
            <div className="fx-list">{[...seasonFixtures].filter((f) => f.played).sort((a, b) => b.day - a.day || a.id.localeCompare(b.id)).slice(0, 8).map((f) => fixtureRow(f, false))}</div>
          </section>
        </div>
      )}

      {tab === 'bracket' && (
        <div className="card bracket-wrap">
          <div className="card-head"><div><span className="eyebrow">SEZON {g.season} · ELEME AŞAMALARI</span><h3>Kupa Ağacı</h3></div><span className="muted">Turlar maçlar oynandıkça otomatik oluşur</span></div>
          <div className="bracket-section">
            <h4 className="sub-title"><Trophy size={16} /> LEO Playoffları <span className="muted">Bo3 yarı final · Bo5 final</span></h4>
            <div className="bracket-row">
              {bracketCol('Yarı Final 1', 'semi', 133, 'Normal sezon tamamlanınca oluşur.')}
              {bracketCol('Yarı Final 2', 'semi', 133, 'Normal sezon tamamlanınca oluşur.')}
              {bracketCol('Lig Finali', 'final', 138, 'Yarı finallerden sonra oluşur.')}
            </div>
          </div>
          <div className="bracket-section">
            <h4 className="sub-title"><Globe2 size={16} /> Dünya Şampiyonası <span className="muted">8 takım · Bo3 çeyrek/yarı final · Bo5 final</span></h4>
            {stageFixtures('worlds-qf').length + stageFixtures('worlds-sf').length + stageFixtures('worlds-final').length === 0 ? (
              <div className="notice"><Info size={15} /> Lig finali tamamlanınca Dünya Şampiyonası eşleşmeleri belirlenecek. Finalistlerimiz ve dünyanın en güçlü 6 takımı katılır.</div>
            ) : (
              <div className="bracket-row">
                {bracketCol('Çeyrek Final', 'worlds-qf', 145, 'Lig finalinden sonra oluşur.')}
                {bracketCol('Yarı Final', 'worlds-sf', 150, 'Çeyrek finallerden sonra oluşur.')}
                {bracketCol('Dünya Finali', 'worlds-final', 155, 'Yarı finallerden sonra oluşur.')}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ================================================================== */
/* DÜNYA SIRALAMASI                                                    */
/* ================================================================== */
export function RankingsScreen() {
  const g = useGame((s) => s.game)!;
  const user = getUserTeam(g);
  const [scope, setScope] = useState<'all' | 'domestic' | 'world'>('all');
  const rankings = useMemo(() => getWorldRankings(g), [g]);
  const domesticIds = new Set(g.teams.filter((t) => g.fixtures.some((f) => f.season === g.season && f.stage === 'regular' && (f.homeId === t.id || f.awayId === t.id))).map((t) => t.id));
  const list = rankings.filter((r) => scope === 'all' ? true : scope === 'domestic' ? (domesticIds.has(r.team.id) || r.team.isUser) : !(domesticIds.has(r.team.id) || r.team.isUser));
  const myRank = rankings.find((r) => r.team.id === user.id);

  return (
    <div className="screen">
      <ScreenHead eyebrow="GLOBAL GÜÇ ENDEKSİ" title="Dünya Sıralaması" text="Tüm takımlar itibar, kadro gücü, kupa ve dünya şampiyonluklarına göre sıralanır. Uluslararası arenada adını yükseltmek için kupa kazan." />
      <div className="stat-strip">
        <div><span>Kulübümüzün Sırası</span><b>{myRank?.rank ?? '—'}.</b><small>{rankings.length} takım arasında</small></div>
        <div><span>Güç Puanı</span><b>{myRank ? myRank.score.toFixed(1) : '—'}</b><small>İtibar + kadro + kupalar</small></div>
        <div><span>İtibarımız</span><b>{Math.round(user.reputation)}</b><small>Uluslararası tanınırlık</small></div>
        <div><span>Kupalarımız</span><b>{user.titles} lig · {user.worldTitles} worlds</b><small>Müzedeki kupalar</small></div>
      </div>
      <section className="card">
        <div className="card-head">
          <div><span className="eyebrow">SEZON {g.season}</span><h3>Takım Güç Sıralaması</h3></div>
          <div className="tabs small">
            <button className={scope === 'all' ? 'active' : ''} onClick={() => setScope('all')}>Tümü</button>
            <button className={scope === 'domestic' ? 'active' : ''} onClick={() => setScope('domestic')}>LEO</button>
            <button className={scope === 'world' ? 'active' : ''} onClick={() => setScope('world')}>Uluslararası</button>
          </div>
        </div>
        <div className="rank-table">
          <div className="rk-row rk-head"><span>Sıra</span><span>Takım</span><span>Bölge</span><span>İtibar</span><span>Kadro</span><span>Başarı</span><span>Güç Puanı</span></div>
          {list.map((r) => {
            const t = r.team;
            const roster = rosterRating(g, t.id, true);
            return (
              <div key={t.id} className={`rk-row ${t.isUser ? 'me' : ''} ${r.rank <= 3 ? 'podium' : ''}`}>
                <span className="rk-pos">{r.rank <= 3 ? <Medal size={18} /> : null}{r.rank}</span>
                <span className="rk-team"><TeamLogo team={t} size={30} /><span><b>{t.name}</b><small>{t.isUser ? 'Bizim takım' : t.short}</small></span></span>
                <span><Tag>{t.region}</Tag></span>
                <span><div className="rk-bar"><Bar value={t.reputation} color="#38bdf8" height={5} /><em>{Math.round(t.reputation)}</em></div></span>
                <span><div className="rk-bar"><Bar value={roster} color="#a78bfa" height={5} /><em>{roster.toFixed(1)}</em></div></span>
                <span className="rk-titles">{t.titles > 0 && <Tag tone="gold">{t.titles} lig</Tag>}{t.worldTitles > 0 && <Tag tone="purple">{t.worldTitles} worlds</Tag>}{t.titles === 0 && t.worldTitles === 0 && <em className="muted">—</em>}</span>
                <span className="rk-score">{r.score.toFixed(1)}</span>
              </div>
            );
          })}
        </div>
        <div className="table-note">Güç puanı = İtibar × 0.62 + ilk beş kadro gücü × 0.30 + lig şampiyonluğu × 1.1 + dünya şampiyonluğu × 4.2. Dünya Şampiyonası katılımcıları bu sıralamaya göre belirlenir.</div>
      </section>
    </div>
  );
}

/* ================================================================== */
/* KULÜP TARİHÇESİ                                                     */
/* ================================================================== */
export function HistoryScreen() {
  const g = useGame((s) => s.game)!;
  const { openPlayer } = useGame();
  const user = getUserTeam(g);
  const [tab, setTab] = useState<'timeline' | 'seasons' | 'legends'>('timeline');
  const timeline = [...g.history].sort((a, b) => (b.season - a.season) || (b.day - a.day));
  const archived = g.archivePlayerIds.map((id) => g.players[id]).filter((p) => !!p);

  return (
    <div className="screen">
      <ScreenHead eyebrow="MÜZE & ARŞİV" title="Kulüp Tarihçesi" text="Şampiyonluklar, ödüller, sezon özetleri ve kulübün efsaneleri. Her sezon burada kalıcı olarak kaydedilir." />
      <div className="stat-strip">
        <div><span>Lig Şampiyonlukları</span><b>{user.titles}</b><small>LEO kupaları</small></div>
        <div><span>Dünya Şampiyonlukları</span><b>{user.worldTitles}</b><small>Worlds kupaları</small></div>
        <div><span>Tamamlanan Sezon</span><b>{g.seasonSummaries.length}</b><small>Aktif sezon: {g.season}</small></div>
        <div><span>Arşivdeki Oyuncular</span><b>{archived.length}</b><small>Emekli ya da ayrılmış</small></div>
      </div>
      <div className="tabs history-tabs">
        <button className={tab === 'timeline' ? 'active' : ''} onClick={() => setTab('timeline')}><History size={15} /> Olay Akışı</button>
        <button className={tab === 'seasons' ? 'active' : ''} onClick={() => setTab('seasons')}><Trophy size={15} /> Sezon Özetleri</button>
        <button className={tab === 'legends' ? 'active' : ''} onClick={() => setTab('legends')}><Crown size={15} /> Efsaneler</button>
      </div>

      {tab === 'timeline' && (
        <section className="card">
          <div className="card-head"><div><span className="eyebrow">KULÜP TARİHİ</span><h3>Olay Akışı</h3></div><span className="muted">{timeline.length} kayıt</span></div>
          {timeline.length === 0 ? <EmptyState icon={<History size={28} />} title="Henüz tarih yazılmadı" text="Sezon ilerledikçe önemli olaylar, kupalar ve ödüller burada birikecek." /> : (
            <div className="timeline">
              {timeline.map((h, i) => (
                <div key={h.id ?? i} className={`tl-row tone-${h.tone}`}>
                  <div className="tl-dot"><span /></div>
                  <div className="tl-meta"><b>Sezon {h.season}</b><span>{formatShortDate(h.day)}</span></div>
                  <div className="tl-body"><b>{h.title}</b><p>{h.body}</p></div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'seasons' && (
        <div className="season-summary-list">
          {g.seasonSummaries.length === 0 ? <section className="card"><EmptyState icon={<Trophy size={28} />} title="Henüz tamamlanan sezon yok" text="İlk sezonunu tamamladığında ödüller, en iyi beş ve sıralaman burada görünecek." /></section> : [...g.seasonSummaries].reverse().map((s) => {
            const lc = getTeam(g, s.leagueChampionId), wc = getTeam(g, s.worldChampionId);
            return (
              <section key={s.season} className="card season-summary">
                <div className="card-head">
                  <div><span className="eyebrow">SEZON {s.season}</span><h3>{s.userResult}</h3><p className="muted">{s.note}</p></div>
                  <div className="ss-champs">
                    <div><span>Lig Şampiyonu</span><TeamLogo team={lc} size={32} /><b>{lc.name}</b></div>
                    <div><span>Dünya Şampiyonu</span><TeamLogo team={wc} size={32} /><b>{wc.name}</b></div>
                  </div>
                </div>
                <div className="ss-grid">
                  <div><h4><Award size={15} /> Sezon Ödülleri</h4><div className="award-list">{s.awards.map((a) => <div key={a.key} className="award-row"><div><b>{a.label}</b><span>{a.playerName} · {a.teamName}</span></div><em>{a.value}</em></div>)}</div></div>
                  <div><h4><Star size={15} /> Yılın En İyi Beşi</h4><div className="allpro-list">{s.allPro.map((p) => <button key={p.role} className="allpro-row" onClick={() => g.players[p.playerId] && openPlayer(p.playerId)}><span className="role-chip small">{ROLE_SHORT[p.role]}</span><div><b>{p.playerName}</b><span>{p.teamName}</span></div><em>{p.rating.toFixed(2)}</em></button>)}</div>
                    <div className="ss-budget"><span>Sezon sonu bütçesi</span><b>{money(s.budgetEnd)}</b></div></div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {tab === 'legends' && (
        <section className="card">
          <div className="card-head"><div><span className="eyebrow">ONUR LİSTESİ</span><h3>Kulübün Efsaneleri</h3></div><span className="muted">{archived.length} oyuncu</span></div>
          {archived.length === 0 ? <EmptyState icon={<Crown size={28} />} title="Henüz efsane yok" text="Emekli olan veya kulüpten ayrılan oyuncular kariyerleriyle birlikte burada arşivlenir." /> : (
            <div className="legends-grid">
              {archived.sort((a, b) => b.careerGames - a.careerGames).map((p) => (
                <button key={p.id} className="legend-card" onClick={() => openPlayer(p.id)}>
                  <Portrait player={p} team={user} size={64} />
                  <div className="lg-info"><b>{p.nickname}</b><span>{p.name} · {p.retired ? 'Emekli' : 'Ayrıldı'}</span><div className="lg-stats"><span><b>{p.careerGames}</b> maç</span><span><b>{p.careerMVPs}</b> MVP</span><span><b>{p.trophies.length}</b> kupa</span></div>{p.trophies.length > 0 && <div className="lg-trophies">{p.trophies.slice(0, 3).map((t, i) => <Tag key={i} tone="gold">{t}</Tag>)}</div>}</div>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

/* ================================================================== */
/* OLAYLAR & HABERLER                                                  */
/* ================================================================== */
export function EventsScreen() {
  const g = useGame((s) => s.game)!;
  const [filter, setFilter] = useState<'all' | 'good' | 'bad' | 'major'>('all');
  const news = g.news.filter((n) => filter === 'all' ? true : filter === 'major' ? n.tone === 'epic' || n.category === 'Maç' : n.tone === filter);
  const counts = {
    all: g.news.length,
    good: g.news.filter((n) => n.tone === 'good').length,
    bad: g.news.filter((n) => n.tone === 'bad').length,
    major: g.news.filter((n) => n.tone === 'epic' || n.category === 'Maç').length,
  };

  return (
    <div className="screen">
      <ScreenHead eyebrow="BASIN & GÜNDEM" title="Olaylar & Haberler" text="Sezon boyunca yaşanan olayların sonuçları, maç haberleri, transfer duyuruları ve kulüp gündemi burada arşivlenir." />
      <div className="tabs">
        <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}><Newspaper size={15} /> Tümü <em>{counts.all}</em></button>
        <button className={filter === 'major' ? 'active' : ''} onClick={() => setFilter('major')}><Sparkles size={15} /> Öne Çıkanlar <em>{counts.major}</em></button>
        <button className={filter === 'good' ? 'active' : ''} onClick={() => setFilter('good')}><Activity size={15} /> Olumlu <em>{counts.good}</em></button>
        <button className={filter === 'bad' ? 'active' : ''} onClick={() => setFilter('bad')}><Flame size={15} /> Sorunlar <em>{counts.bad}</em></button>
      </div>
      <section className="card">
        <div className="card-head"><div><span className="eyebrow">HABER AKIŞI</span><h3>Gündem</h3></div><span className="muted">{news.length} haber</span></div>
        {news.length === 0 ? <EmptyState icon={<Newspaper size={28} />} title="Bu filtrede haber yok" text="Farklı bir filtre seç ya da takvimi ilerlet." /> : (
          <div className="events-feed">
            {news.map((n) => (
              <article key={n.id} className={`feed-row tone-${n.tone}`}>
                <div className="feed-ico">{n.tone === 'epic' ? <Trophy size={18} /> : n.tone === 'good' ? <Star size={18} /> : n.tone === 'bad' ? <Flame size={18} /> : <Newspaper size={18} />}</div>
                <div className="feed-body">
                  <div className="feed-meta"><Tag tone={n.tone === 'good' ? 'good' : n.tone === 'bad' ? 'bad' : n.tone === 'epic' ? 'gold' : 'neutral'}>{n.category}</Tag><span>Sezon {n.season} · {formatDate(n.day)}</span></div>
                  <h4>{n.title}</h4><p>{n.body}</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

