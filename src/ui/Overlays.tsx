import { useEffect, useState } from 'react';
import {
  ArrowRight, Award, Ban, Check, ChevronRight, Clock, Coins, Crown, Flame, Info, Play, Save, Shield, Sparkles,
  Star, Swords, Target, Trash2, Trophy, Users, X, Zap,
} from 'lucide-react';
import { useGame } from '../store';
import {
  CHAMPIONS, CHAMP_BY_ID, EVENT_ICONS, ROLE_LABEL, ROLE_SHORT, TACTIC_STYLES, formatDate, formatShortDate, money,
} from '../game/data';
import { getStarters, getTeam, getUserTeam, overall, tacticTr } from '../game/core';
import { describePendingEvent } from '../game/events';
import { draftScores, isUserDraftTurn } from '../game/match';
import type { Champion, GameResult, PlayerGameStat, Role, TacticStyle } from '../types';
import { EmptyState, Modal, OvrBadge, Portrait, Tag, TeamLogo } from './visuals';

/* ================================================================== */
/* OLAY MODALI                                                         */
/* ================================================================== */
export function EventModal() {
  const g = useGame((s) => s.game)!;
  const { resolveEvent, dismissEventResult } = useGame();

  if (g.eventResult) {
    const r = g.eventResult;
    return (
      <Modal locked size="md" className="event-modal">
        <div className={`event-result tone-${r.tone}`}>
          <div className="er-ico">{r.tone === 'epic' ? <Trophy size={30} /> : r.tone === 'good' ? <Sparkles size={30} /> : r.tone === 'bad' ? <Flame size={30} /> : <Info size={30} />}</div>
          <span className="eyebrow">OLAY SONUCU · {r.eventTitle}</span>
          <h2>{r.title}</h2>
          <p>{r.text}</p>
          {r.effects.length > 0 && <div className="er-effects">{r.effects.map((e, i) => <div key={i}><ChevronRight size={14} /> {e}</div>)}</div>}
          <button className="btn btn-primary btn-lg" onClick={dismissEventResult}>Devam Et <ArrowRight size={17} /></button>
        </div>
      </Modal>
    );
  }

  const ev = g.pendingEvents[0];
  if (!ev) return null;
  const info = describePendingEvent(g, ev);
  const player = info?.playerId ? g.players[info.playerId] : null;
  const other = info?.otherPlayerId ? g.players[info.otherPlayerId] : null;
  const rival = info?.rivalTeamId ? getTeam(g, info.rivalTeamId) : null;
  const user = getUserTeam(g);

  if (!info) {
    return (
      <Modal locked size="md">
        <div className="event-result"><h2>Bilinmeyen olay</h2><p>Bu olay kaydı okunamadı. Devam ederek kapatabilirsin.</p>
          <button className="btn btn-primary" onClick={() => resolveEvent(ev.id, '__skip__')}>Kapat</button></div>
      </Modal>
    );
  }

  const def = info.def;
  const icon = EVENT_ICONS[def.icon] ?? '📋';

  return (
    <Modal locked size="lg" className="event-modal">
      <div className="event-hero">
        <div className="event-ico">{icon}</div>
        <div>
          <span className="eyebrow">{def.category.toUpperCase()} · SEZON {g.season} · {formatDate(g.day)}</span>
          <h2>{info.title}</h2>
        </div>
      </div>
      {(player || other || rival) && (
        <div className="event-people">
          {player && <div className="ep-person"><Portrait player={player} team={g.teams.find((t) => t.id === player.teamId) ?? user} size={56} /><div><b>{player.nickname}</b><span>{ROLE_LABEL[player.role]} · {player.name}</span><div className="ep-stats"><span>Moral {Math.round(player.morale)}</span><span>Form {Math.round(player.form)}</span><span>Güven {Math.round(player.trust)}</span></div></div></div>}
          {other && <div className="ep-person small"><Portrait player={other} team={g.teams.find((t) => t.id === other.teamId) ?? user} size={44} /><div><b>{other.nickname}</b><span>{ROLE_LABEL[other.role]}</span></div></div>}
          {rival && <div className="ep-rival"><TeamLogo team={rival} size={40} /><div><b>{rival.name}</b><span>Rakip kulüp · İtibar {Math.round(rival.reputation)}</span></div></div>}
        </div>
      )}
      <div className="event-body"><p>{info.body}</p></div>
      <div className="event-choices">
        {def.choices.map((c) => {
          let hint = '';
          if (typeof c.hint === 'string') hint = c.hint;
          else if (typeof c.hint === 'function') { try { hint = c.hint(g, ev); } catch { hint = ''; } }
          return (
            <button key={c.id} className="choice-btn" onClick={() => resolveEvent(ev.id, c.id)}>
              <span className="choice-label">{c.label}</span>
              {hint && <span className="choice-hint">{hint}</span>}
              <ChevronRight size={18} />
            </button>
          );
        })}
      </div>
      <div className="event-foot"><Info size={13} /> Kararların oyuncuların hafızasında, ilişkilerde ve haberlerde kalıcı iz bırakır.</div>
    </Modal>
  );
}

/* ================================================================== */
/* MAÇ MERKEZİ                                                         */
/* ================================================================== */
function StatTable({ game, teamId, side }: { game: GameResult; teamId: string; side: 'home' | 'away' }) {
  const g = useGame((s) => s.game)!;
  const starters = getStarters(g, teamId);
  return (
    <div className="scoreboard">
      <div className="sb-head"><span>Oyuncu</span><span>K/D/A</span><span>Reyting</span></div>
      {starters.map(({ role, player }) => {
        const st: PlayerGameStat | undefined = game.playerStats[player.id];
        return (
          <div key={player.id} className={`sb-row ${st?.mvp ? 'mvp' : ''}`}>
            <span className="sb-player"><span className="role-chip small">{ROLE_SHORT[role]}</span><b>{player.nickname}</b>{st?.mvp && <Star size={13} className="gold" />}</span>
            <span>{st ? `${st.kills}/${st.deaths}/${st.assists}` : '—'}</span>
            <span className={st ? (st.rating >= 7 ? 'good' : st.rating < 5 ? 'bad' : '') : ''}>{st ? st.rating.toFixed(2) : '—'}</span>
          </div>
        );
      })}
      <div className="sb-side">{side === 'home' ? 'Ev sahibi' : 'Deplasman'}</div>
    </div>
  );
}

function GameDetail({ game }: { game: GameResult }) {
  const g = useGame((s) => s.game)!;
  const home = getTeam(g, game.homeId), away = getTeam(g, game.awayId);
  const winner = getTeam(g, game.winnerId);
  return (
    <div className="game-detail">
      <div className="gd-header" style={{ background: `linear-gradient(90deg, ${home.colors.primary}22, transparent 40%, transparent 60%, ${away.colors.primary}22)` }}>
        <div className={`gd-team ${game.winnerId === home.id ? 'win' : ''}`}><TeamLogo team={home} size={44} /><div><b>{home.short}</b><span>{game.kills[0]} öldürme</span></div></div>
        <div className="gd-mid"><span className="eyebrow">HARİTA {game.duration.toFixed(0)} DK</span><b>{winner.short} kazandı</b><div className="gd-score">{game.kills[0]} - {game.kills[1]}</div></div>
        <div className={`gd-team right ${game.winnerId === away.id ? 'win' : ''}`}><div><b>{away.short}</b><span>{game.kills[1]} öldürme</span></div><TeamLogo team={away} size={44} /></div>
      </div>
      <div className="gd-bars">
        {([['Altın', game.gold, '$'], ['Kule', game.towers, ''], ['Ejder', game.dragons, ''], ['Baron', game.barons, '']] as const).map(([label, pair, pre]) => (
          <div key={label} className="gd-bar-row">
            <b>{pre}{pair[0]}{label === 'Altın' ? `K` : ''}</b>
            <div className="gd-bar"><span style={{ width: `${(pair[0] / Math.max(1, pair[0] + pair[1])) * 100}%` }} /><em style={{ width: `${(pair[1] / Math.max(1, pair[0] + pair[1])) * 100}%` }} /></div>
            <b>{pre}{pair[1]}{label === 'Altın' ? `K` : ''}</b>
            <small>{label}</small>
          </div>
        ))}
      </div>
      <div className="gd-cols">
        <StatTable game={game} teamId={game.homeId} side="home" />
        <StatTable game={game} teamId={game.awayId} side="away" />
      </div>
      <div className="gd-timeline">
        <h4><Clock size={15} /> Maç Anları</h4>
        <div className="timeline-list">
          {[...game.timeline].reverse().slice(0, 12).map((t, i) => (
            <div key={i} className={`tle tle-${t.type} side-${t.side}`}><b>{t.minute}'</b><span>{t.text}</span></div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function MatchCenter() {
  const g = useGame((s) => s.game)!;
  const { draftPick, confirmDraft, setSeriesTactic, nextGame, closeMatch, startPendingMatch } = useGame();
  const [roleFilter, setRoleFilter] = useState<'ALL' | Role>('ALL');
  const [viewGame, setViewGame] = useState<number | null>(null);
  const session = g.matchSession;
  const fixture = session ? g.fixtures.find((f) => f.id === session.fixtureId) : null;

  useEffect(() => { setRoleFilter('ALL'); setViewGame(null); }, [session?.fixtureId, session?.stage]);

  if (!session || !fixture) {
    if (g.pendingMatchId) {
      const f = g.fixtures.find((x) => x.id === g.pendingMatchId);
      if (f) {
        const home = getTeam(g, f.homeId), away = getTeam(g, f.awayId);
        return (
          <div className="match-overlay">
            <Modal locked size="lg" className="match-modal">
              <div className="mc-pre">
                <span className="eyebrow">MAÇ GÜNÜ · {f.label}</span>
                <div className="mc-pre-teams"><TeamLogo team={home} size={72} /><b>VS</b><TeamLogo team={away} size={72} /></div>
                <h2>{home.name} — {away.name}</h2>
                <p>Draft odasına girmeden önce kadronu ve taktik planını gözden geçir. Seri formatı: {f.format === 1 ? 'Bo1' : f.format === 3 ? 'Bo3' : 'Bo5'}.</p>
                <button className="btn btn-primary btn-lg pulse" onClick={startPendingMatch}><Play size={18} /> Draft Odasına Gir</button>
              </div>
            </Modal>
          </div>
        );
      }
    }
    return null;
  }

  const home = getTeam(g, fixture.homeId), away = getTeam(g, fixture.awayId);
  const user = getUserTeam(g);
  const userIsHome = fixture.homeId === user.id;
  const opponent = userIsHome ? away : home;
  const isResult = session.stage === 'result';
  const isDraft = session.stage === 'draft';
  const draft = session.draft;
  const needed = Math.ceil(fixture.format / 2);
  const used = new Set<string>(draft ? [...draft.bans.map((b) => b.champId), ...draft.picks.map((p) => p.champId)] : []);
  const userTurn = !!draft && isUserDraftTurn(draft);
  const currentAction = draft && draft.order[draft.step];
  const scores = draft ? draftScores(g, draft) : null;
  const userPicks = draft ? draft.picks.filter((p) => p.side === 'user') : [];
  const aiPicks = draft ? draft.picks.filter((p) => p.side === 'ai') : [];
  const userBans = draft ? draft.bans.filter((b) => b.side === 'user') : [];
  const aiBans = draft ? draft.bans.filter((b) => b.side === 'ai') : [];
  const userFilledRoles = new Set(userPicks.map((p) => p.role));
  const available = CHAMPIONS.filter((c) => !used.has(c.id));
  const pool = [...(roleFilter === 'ALL' ? available : available.filter((c) => c.role === roleFilter))].sort((a, b) => b.rating - a.rating);

  const latestGame = session.games[session.games.length - 1];
  const shownIndex = viewGame !== null ? viewGame : session.games.length - 1;
  const shownGame = shownIndex >= 0 ? session.games[shownIndex] : null;
  const seriesOver = session.wins[0] >= needed || session.wins[1] >= needed;

  const champChip = (champId: string, side: 'user' | 'ai', banned = false) => {
    const c = CHAMP_BY_ID[champId];
    const pick = draft?.picks.find((p) => p.champId === champId);
    return (
      <div key={champId + side + (banned ? 'b' : 'p')} className={`dc-chip ${side === 'user' ? 'mine' : 'opp'} ${banned ? 'banned' : ''}`}>
        {banned ? <Ban size={12} /> : pick && <span className="role-chip small">{ROLE_SHORT[pick.role]}</span>}
        <span>{c?.name ?? champId}</span>
      </div>
    );
  };

  return (
    <div className="match-overlay">
      <div className="match-center">
        {/* ÜST BAR */}
        <div className="mc-topbar">
          <div className={`mc-side ${userIsHome ? 'mine' : ''}`}>
            <TeamLogo team={home} size={38} /><div><b>{home.name}</b><span>{home.short} · Ev sahibi</span></div>
          </div>
          <div className="mc-center-info">
            <span className="eyebrow">{fixture.label}</span>
            {isDraft ? <b>DRAFT ODASI</b> : <b className="mc-big-score">{session.wins[0]} <em>-</em> {session.wins[1]}</b>}
            <span className="mc-format">{fixture.format === 1 ? 'Bo1' : fixture.format === 3 ? 'Bo3' : 'Bo5'} · İlk {needed} galibiyet</span>
          </div>
          <div className={`mc-side right ${!userIsHome ? 'mine' : ''}`}>
            <div><b>{away.name}</b><span>{away.short} · Deplasman</span></div><TeamLogo team={away} size={38} />
          </div>
        </div>

        {/* DRAFT */}
        {isDraft && draft && (
          <div className="draft-room">
            <div className="draft-col">
              <div className="draft-side-head"><span className="eyebrow">BİZİM TARAF · {user.short}</span>{scores && <b>{scores.user.toFixed(1)} puan</b>}</div>
              <div className="draft-ban-row"><span className="dbl">Yasaklar</span><div className="dc-chips">{userBans.length === 0 ? <em className="muted">Henüz yok</em> : userBans.map((b) => champChip(b.champId, 'user', true))}</div></div>
              <div className="draft-picks">{userPicks.length === 0 && <em className="muted">Henüz seçim yok</em>}{userPicks.map((p) => champChip(p.champId, 'user'))}</div>
            </div>

            <div className="draft-middle">
              <div className={`draft-turn ${userTurn ? 'mine' : 'opp'}`}>
                {draft.complete ? (
                  <><Check size={20} /><div><b>Draft tamamlandı</b><span>Kompozisyonlar hazır. Seriyi başlat!</span></div></>
                ) : userTurn ? (
                  <><Target size={20} /><div><b>Sıra sende: {currentAction?.type === 'ban' ? 'ŞAMPİYON YASAKLA' : 'ŞAMPİYON SEÇ'}</b><span>{currentAction?.type === 'ban' ? 'Rakibin güçlü şampiyonunu elinden al.' : 'Seçimin açık pozisyona otomatik yerleşir. Yanlış pozisyon seçimi cezalandırılır.'}</span></div></>
                ) : (
                  <><Clock size={20} /><div><b>Rakip düşünüyor…</b><span>Analist ekibi rakip planını okuyor.</span></div></>
                )}
              </div>
              <div className="draft-step-info">Adım {Math.min(draft.step + 1, draft.order.length)}/{draft.order.length}</div>
              {draft.complete ? (
                <button className="btn btn-primary btn-lg pulse" onClick={confirmDraft}><Swords size={18} /> Draftı Tamamla ve Maça Başla</button>
              ) : (
                <>
                  <div className="draft-roles">
                    {(['ALL', 'TOP', 'JGL', 'MID', 'ADC', 'SUP'] as const).map((r) => (
                      <button key={r} className={roleFilter === r ? 'active' : ''} onClick={() => setRoleFilter(r)}>{r === 'ALL' ? 'Tümü' : ROLE_SHORT[r]}{r !== 'ALL' && userTurn && currentAction?.type === 'pick' && !userFilledRoles.has(r) ? ' •' : ''}</button>
                    ))}
                  </div>
                  <div className="champ-grid">
                    {pool.map((c: Champion) => {
                      const fitsOpen = userTurn && currentAction?.type === 'pick' && !userFilledRoles.has(c.role);
                      const offRole = userTurn && currentAction?.type === 'pick' && userFilledRoles.has(c.role);
                      return (
                        <button key={c.id} className={`champ-card ${fitsOpen ? 'fit' : ''} ${offRole ? 'off' : ''}`} disabled={!userTurn} onClick={() => draftPick(c.id)}>
                          <div className="champ-rating">{c.rating}</div>
                          <b>{c.name}</b>
                          <span>{ROLE_SHORT[c.role]}</span>
                          {offRole && <em className="champ-warn">Pozisyon dolu</em>}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
              {scores && (
                <div className="draft-scores">
                  <div><span>Bizim draft gücü</span><b>{scores.user.toFixed(1)}</b></div>
                  <div className="ds-bar"><span style={{ width: `${(scores.user / (scores.user + scores.ai)) * 100}%` }} /><em style={{ width: `${(scores.ai / (scores.user + scores.ai)) * 100}%` }} /></div>
                  <div className="right"><span>Rakip draft gücü</span><b>{scores.ai.toFixed(1)}</b></div>
                </div>
              )}
            </div>

            <div className="draft-col opp">
              <div className="draft-side-head"><span className="eyebrow">RAKİP · {opponent.short}</span>{scores && <b>{scores.ai.toFixed(1)} puan</b>}</div>
              <div className="draft-ban-row"><span className="dbl">Yasaklar</span><div className="dc-chips">{aiBans.length === 0 ? <em className="muted">Henüz yok</em> : aiBans.map((b) => champChip(b.champId, 'ai', true))}</div></div>
              <div className="draft-picks">{aiPicks.length === 0 && <em className="muted">Henüz seçim yok</em>}{aiPicks.map((p) => champChip(p.champId, 'ai'))}</div>
            </div>
          </div>
        )}

        {/* OYNANIYOR */}
        {!isDraft && !isResult && (
          <div className="series-room">
            <div className="series-bar">
              <div className="series-games">
                {Array.from({ length: fixture.format }, (_, i) => session.games[i] ?? null).map((gm, i) => (
                  <button key={i} className={`sg-pill ${gm ? (gm.winnerId === user.id ? 'win' : 'loss') : 'empty'} ${shownIndex === i ? 'active' : ''}`} disabled={!gm} onClick={() => setViewGame(i)}>
                    {gm ? (gm.winnerId === user.id ? 'G' : 'M') : i + 1}
                  </button>
                ))}
              </div>
              <div className="series-tactic">
                <span><Target size={14} /> Maç içi taktik:</span>
                <select value={session.tacticOverride ?? user.style} onChange={(e) => setSeriesTactic(e.target.value as TacticStyle)}>
                  {TACTIC_STYLES.map((s) => <option key={s.id} value={s.id}>{s.tr} — {s.name}</option>)}
                </select>
              </div>
            </div>
            {shownGame ? (
              <GameDetail game={shownGame} />
            ) : (
              <div className="series-start">
                <EmptyState icon={<Swords size={34} />} title="Seri hazır" text={`Draft tamamlandı. İlk haritayı oynatmak için aşağıdaki butona bas. Rakip: ${opponent.name} (${tacticTr(opponent.style)}).`} />
              </div>
            )}
            <div className="series-actions">
              {session.draftModifier.notes.length > 0 && session.games.length === 0 && (
                <div className="series-notes">{session.draftModifier.notes.map((n, i) => <span key={i}><Info size={13} /> {n}</span>)}</div>
              )}
              <button className="btn btn-primary btn-lg pulse" onClick={nextGame}>
                <Play size={18} /> {session.games.length === 0 ? 'İlk Haritayı Oynat' : seriesOver ? 'Seriyi Tamamla' : `Sonraki Haritayı Oynat (${session.wins[0]}-${session.wins[1]})`}
              </button>
            </div>
          </div>
        )}

        {/* SONUÇ */}
        {isResult && session.summary && (
          <div className="result-room">
            <div className={`result-banner ${session.summary.userWon ? 'win' : 'loss'}`}>
              {session.summary.userWon ? <Trophy size={34} /> : <Flame size={34} />}
              <div>
                <span className="eyebrow">{fixture.label} · SERİ SONUCU</span>
                <h2>{session.summary.userWon ? 'GALİBİYET!' : 'MAĞLUBİYET'}</h2>
                <p>{home.short} {session.wins[0]} — {session.wins[1]} {away.short}</p>
              </div>
              <div className="rb-extra">
                {session.summary.prize > 0 && <div><Coins size={15} /><span>Ödül</span><b>{money(session.summary.prize)}</b></div>}
                <div><Star size={15} /><span>Seri MVP</span><b>{session.summary.mvpName}</b></div>
              </div>
            </div>
            <div className="result-body">
              <div className="result-left">
                <div className="series-games mb">
                  {session.games.map((gm, i) => (
                    <button key={i} className={`sg-pill ${gm.winnerId === user.id ? 'win' : 'loss'} ${shownIndex === i ? 'active' : ''}`} onClick={() => setViewGame(i)}>{i + 1}. Harita · {gm.winnerId === user.id ? 'G' : 'M'}</button>
                  ))}
                </div>
                {shownGame && <GameDetail game={shownGame} />}
              </div>
              <div className="result-right">
                <h4><Sparkles size={15} /> Maç Analizi</h4>
                <ul className="analysis-list">{session.summary.analysis.map((a, i) => <li key={i}>{a}</li>)}</ul>
                <div className="result-note"><Info size={14} /> Analizler maç sonrası otomatik kaydedilir. Kadro morali ve güveni seri sonucuna göre güncellendi.</div>
              </div>
            </div>
            <div className="series-actions">
              <button className="btn btn-primary btn-lg" onClick={closeMatch}>Maçı Kapat <ArrowRight size={18} /></button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ================================================================== */
/* SEZON RAPORU                                                        */
/* ================================================================== */
export function SeasonReportModal() {
  const g = useGame((s) => s.game)!;
  const dismissSeasonReport = useGame((s) => s.dismissSeasonReport);
  if (!g.seasonReport) return null;
  const { summary, retired, departures } = g.seasonReport;
  const user = getUserTeam(g);
  const lc = getTeam(g, summary.leagueChampionId), wc = getTeam(g, summary.worldChampionId);
  const wonSomething = summary.userResult === 'DÜNYA ŞAMPİYONU' || summary.userResult === 'Lig Şampiyonu';
  return (
    <Modal locked size="lg" className="season-modal">
      <div className={`season-hero ${wonSomething ? 'champ' : ''}`}>
        {wonSomething ? <Crown size={40} /> : <Trophy size={40} />}
        <span className="eyebrow">SEZON {summary.season} TAMAMLANDI</span>
        <h2>{summary.userResult}</h2>
        <p>{summary.note}</p>
      </div>
      <div className="season-champs">
        <div><span>Lig Şampiyonu</span><TeamLogo team={lc} size={40} /><b>{lc.name}</b></div>
        <div><span>Dünya Şampiyonu</span><TeamLogo team={wc} size={40} /><b>{wc.name}</b></div>
        <div><span>Kulübümüz</span><TeamLogo team={user} size={40} /><b>{user.name}</b><small>{user.titles} lig · {user.worldTitles} worlds kupası</small></div>
      </div>
      <div className="season-grid">
        <div className="season-box">
          <h4><Award size={15} /> Sezon Ödülleri</h4>
          <div className="award-list">{summary.awards.map((a) => <div key={a.key} className="award-row"><div><b>{a.label}</b><span>{a.playerName} · {a.teamName}</span></div><em>{a.value}</em></div>)}</div>
        </div>
        <div className="season-box">
          <h4><Star size={15} /> Yılın En İyi Beşi</h4>
          <div className="allpro-list">{summary.allPro.map((p) => <div key={p.role} className="allpro-row"><span className="role-chip small">{ROLE_SHORT[p.role]}</span><div><b>{p.playerName}</b><span>{p.teamName}</span></div><em>{p.rating.toFixed(2)}</em></div>)}</div>
        </div>
      </div>
      {(retired.length > 0 || departures.length > 0) && (
        <div className="season-changes">
          {retired.length > 0 && <div><h4><Users size={15} /> Emekli olan oyuncular</h4><div className="chg-list">{retired.map((r, i) => <Tag key={i}>{r}</Tag>)}</div></div>}
          {departures.length > 0 && <div><h4><ArrowRight size={15} /> Kulüpten ayrılanlar</h4><div className="chg-list">{departures.map((r, i) => <Tag key={i} tone="bad">{r}</Tag>)}</div></div>}
        </div>
      )}
      <div className="season-foot">
        <div><span>Sezon sonu bütçesi</span><b className={summary.budgetEnd < 0 ? 'bad' : 'good'}>{money(summary.budgetEnd)}</b></div>
        <button className="btn btn-primary btn-lg pulse" onClick={dismissSeasonReport}>Yeni Sezona Başla <ArrowRight size={18} /></button>
      </div>
    </Modal>
  );
}

/* ================================================================== */
/* KAYIT / YÜKLE MODALI                                                */
/* ================================================================== */
export function SaveModal({ mode, onClose }: { mode: 'save' | 'load'; onClose: () => void }) {
  const { saves, saveToSlot, loadSlot, deleteSlot, refreshSaves, game, notify } = useGame();
  useEffect(() => { refreshSaves(); }, [refreshSaves]);
  return (
    <Modal title={mode === 'save' ? 'Oyunu Kaydet' : 'Kayıt Yükle'} subtitle="3 manuel kayıt yuvası · Otomatik kayıt her işlemde çalışır" onClose={onClose} size="md">
      <div className="save-list">
        {[1, 2, 3].map((slot) => {
          const info = saves.find((s) => s.slot === slot);
          return (
            <div key={slot} className={`save-row ${info ? '' : 'empty'}`}>
              <div className="save-num">{slot}</div>
              {info ? (
                <>
                  <div className="save-info">
                    <strong>{info.teamName}</strong>
                    <span>{info.managerName} · Sezon {info.season} · {formatDate(info.day)}</span>
                    <span className="muted">{new Date(info.savedAt).toLocaleString('tr-TR')}</span>
                  </div>
                  {mode === 'save' ? <button className="btn btn-primary btn-sm" onClick={() => { saveToSlot(slot); onClose(); }}><Save size={14} /> Üzerine yaz</button>
                    : <button className="btn btn-primary btn-sm" onClick={() => { loadSlot(slot); onClose(); }}><ArrowRight size={14} /> Yükle</button>}
                  <button className="icon-btn danger" onClick={() => deleteSlot(slot)} aria-label="Sil"><Trash2 size={16} /></button>
                </>
              ) : (
                <>
                  <div className="save-info"><strong>Boş yuva</strong><span className="muted">Bu yuva henüz kullanılmadı.</span></div>
                  {mode === 'save' ? <button className="btn btn-secondary btn-sm" onClick={() => { saveToSlot(slot); onClose(); }}><Save size={14} /> Kaydet</button> : <button className="btn btn-secondary btn-sm" disabled onClick={() => notify('Bu yuvada kayıt yok.', 'bad')}>Boş</button>}
                </>
              )}
            </div>
          );
        })}
      </div>
      {mode === 'load' && game && <div className="notice"><Info size={15} /> Yükleme yapmak mevcut otomatik kaydın üzerine yazar.</div>}
    </Modal>
  );
}

/* ================================================================== */
/* BİLDİRİMLER                                                         */
/* ================================================================== */
export function ToastHost() {
  const toasts = useGame((s) => s.toasts);
  const dismissToast = useGame((s) => s.dismissToast);
  if (toasts.length === 0) return null;
  return (
    <div className="toast-host">
      {toasts.map((t) => (
        <div key={t.id} className={`toast tone-${t.tone}`} onClick={() => dismissToast(t.id)}>
          {t.tone === 'good' ? <Check size={16} /> : t.tone === 'bad' ? <Info size={16} /> : t.tone === 'epic' ? <Sparkles size={16} /> : <Info size={16} />}
          <span>{t.text}</span>
          <X size={14} className="toast-x" />
        </div>
      ))}
    </div>
  );
}

