import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight, ArrowRight, ArrowUpRight, BadgeCheck, BookOpen, Brain, Briefcase, Check, ChevronRight, Clock,
  CircleDollarSign, FileSignature, GraduationCap, Heart, History, Info, Lock, MessageCircle, Plus, RefreshCw,
  Newspaper, Search, Shield, Sparkles, Star, Swords, Target, Trash2, TrendingUp, UserPlus, Users, X, Zap,
} from 'lucide-react';
import { useGame } from '../store';
import {
  ATTR_KEYS, ATTR_LABEL, ATTR_DESC, CAREER_GOALS, PERSONALITY_KEYS, PERSONALITY_LABEL, PERSONALITY_SHORT, ROLES,
  ROLE_DESC, ROLE_LABEL, ROLE_SHORT, TRANSFER_WINDOWS, formatShortDate, isTransferWindow, money,
} from '../game/data';
import {
  calcSalary, calcValue, clamp, coachQualityFor, formLabel, getAcademyPlayers, getMainPlayers,
  getRelation, getStaffQuality, getUserTeam, getTeam, isStarter, moraleLabel, overall, relationLabel, roleRating,
  round50, round500, scoutPower,
} from '../game/core';
import { startingSynergy } from '../game/match';
import { contractDemand, swapThresholdFor, transferSellThreshold, transferWageDemand } from '../game/world';
import type { Role, TacticStyle } from '../types';
import {
  Bar, EmptyState, Modal, OvrBadge, Portrait, Segmented, TeamLogo, attrcColor, formColor, knowledgeLabel,
  moodColor, scoutAttr,
} from './visuals';

function ovrText(p: import('../types').Player): string {
  const v = Math.round(overall(p));
  if (p.knowledge >= 65) return String(v);
  if (p.knowledge >= 35) return `~${v}`;
  return '?';
}
function OvrAny({ p }: { p: import('../types').Player }) {
  if (p.knowledge >= 65) return <OvrBadge value={overall(p)} size="sm" />;
  return <span className="ovr ovr-mid ovr-sm ovr-unknown">{ovrText(p)}</span>;
}

/* ================================================================== */
/* OYUNCU PROFİLİ                                                      */
/* ================================================================== */
type PlayerTab = 'genel' | 'yetenek' | 'kisilik' | 'kariyer' | 'hafiza' | 'iliski';

export function PlayerModal() {
  const g = useGame((s) => s.game)!;
  const selectedPlayerId = useGame((s) => s.selectedPlayerId);
  const openPlayer = useGame((s) => s.openPlayer);
  const { renewContractAction, releasePlayerAction, toggleShortlist, go, notify } = useGame();
  const [tab, setTab] = useState<PlayerTab>('genel');
  const [years, setYears] = useState(2);
  const [gen, setGen] = useState(0);
  const [renewMsg, setRenewMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmRelease, setConfirmRelease] = useState(false);

  useEffect(() => { setTab('genel'); setRenewMsg(null); setConfirmRelease(false); setYears(2); setGen(0); }, [selectedPlayerId]);
  if (!selectedPlayerId) return null;
  const p = g.players[selectedPlayerId];
  if (!p || p.retired) return null;
  const user = getUserTeam(g);
  const ownMain = user.playerIds.includes(p.id);
  const ownAcademy = user.academyIds.includes(p.id);
  const own = ownMain || ownAcademy;
  const team = p.teamId ? getTeam(g, p.teamId) : null;
  const ovr = overall(p);
  const knownOvr = own || p.knowledge >= 55;
  const knowPersonality = own || p.knowledge >= 52;
  const knowPotential = own || p.knowledge >= 62;
  const demand = contractDemand(g, p, years);
  const offer = round50(demand * (1 + gen));
  const members = ownMain ? getMainPlayers(g, user.id) : [];

  const submitRenew = () => {
    const res = renewContractAction(p.id, years, gen);
    setRenewMsg({ ok: res.ok, text: res.message });
  };

  const tabs: { id: PlayerTab; label: string; icon: React.ReactNode }[] = [
    { id: 'genel', label: 'Genel', icon: <BadgeCheck size={15} /> }, { id: 'yetenek', label: 'Yetenekler', icon: <Target size={15} /> },
    { id: 'kisilik', label: 'Kişilik', icon: <Brain size={15} /> }, { id: 'kariyer', label: 'Kariyer', icon: <Briefcase size={15} /> },
    { id: 'hafiza', label: 'Hafıza', icon: <BookOpen size={15} /> }, { id: 'iliski', label: 'İlişkiler', icon: <Users size={15} /> },
  ];

  return (
    <Modal onClose={() => openPlayer(null)} size="xl" className="player-modal">
      <div className="pm-hero" style={{ background: `radial-gradient(90% 150% at 100% 0%, ${(team?.colors.primary ?? '#38bdf8')}44, transparent 55%), linear-gradient(135deg, #111a2c, #080c15)` }}>
        <div className="pm-portrait"><Portrait player={p} team={team ?? { colors: { primary: user.colors.primary, secondary: user.colors.secondary } }} size={132} /></div>
        <div className="pm-id">
          <div className="pm-chips"><span className="role-chip">{ROLE_LABEL[p.role]}</span>{ownMain && isStarter(g, p.id) && <span className="tag tag-good">İlk Beş</span>}{ownAcademy && <span className="tag tag-purple">Akademi</span>}{p.loanOwnerId && <span className="tag tag-info">Kiralık</span>}{p.injuryWeeks > 0 && <span className="tag tag-bad">{p.injuryWeeks} hafta sakat</span>}</div>
          <h2>{p.nickname}</h2>
          <div className="pm-fullname">{p.name} · {p.age} yaş · {p.nationality}</div>
          <div className="pm-team">{team ? <><TeamLogo team={team} size={24} /> {team.name}</> : <><Sparkles size={16} /> Serbest Oyuncu</>}</div>
        </div>
        <div className="pm-rating">
          {knownOvr ? <OvrBadge value={ovr} size="lg" /> : <span className="ovr ovr-mid ovr-lg">?</span>}
          <span>GENEL</span>
          <div className="pm-potential"><small>Potansiyel</small><b>{knowPotential ? p.potential : 'Gizli'}</b></div>
        </div>
      </div>
      <div className="pm-tabs">{tabs.map((t) => <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>{t.icon}{t.label}{t.id === 'hafiza' && p.memories.length > 0 && <em>{p.memories.length}</em>}</button>)}</div>

      <div className="pm-content">
        {tab === 'genel' && (
          <div className="pm-grid">
            <div className="pm-col">
              <div className="pm-box">
                <h4>Sezon Durumu</h4>
                <div className="pm-state-list">
                  <div><span>Form</span><b style={{ color: formColor(p.form) }}>{formLabel(p.form)} <em>{Math.round(p.form)}</em></b><Bar value={p.form} color={formColor(p.form)} /></div>
                  <div><span>Moral</span><b style={{ color: moodColor(p.morale) }}>{moraleLabel(p.morale)} <em>{Math.round(p.morale)}</em></b><Bar value={p.morale} color={moodColor(p.morale)} /></div>
                  <div><span>Yorgunluk</span><b style={{ color: p.fatigue > 65 ? '#fb7185' : p.fatigue > 45 ? '#fbbf24' : '#34d399' }}>{Math.round(p.fatigue)}/100</b><Bar value={p.fatigue} color={p.fatigue > 65 ? '#fb7185' : p.fatigue > 45 ? '#fbbf24' : '#34d399'} /></div>
                  <div><span>Yönetime Güven</span><b style={{ color: p.trust >= 65 ? '#34d399' : p.trust >= 40 ? '#38bdf8' : '#fb7185' }}>{Math.round(p.trust)}/100</b><Bar value={p.trust} color={p.trust >= 65 ? '#34d399' : p.trust >= 40 ? '#38bdf8' : '#fb7185'} /></div>
                </div>
              </div>
              <div className="pm-box">
                <h4>Kısa Özet</h4>
                <div className="pm-kv"><div><span>Kariyer Hedefi</span><b>{CAREER_GOALS[p.careerGoal]}</b></div><div><span>Piyasa Değeri</span><b>{own || p.knowledge >= 35 ? money(p.value) : 'Bilinmiyor'}</b></div><div><span>Haftalık Maaş</span><b>{own || p.knowledge >= 50 ? money(p.salary) : 'Gizli'}</b></div><div><span>Sözleşme Bitişi</span><b>Sezon {p.contractUntil} sonu</b></div><div><span>Gözlem Seviyesi</span><b>{Math.round(p.knowledge)}% · {knowledgeLabel(p.knowledge)}</b></div></div>
                {!own && <div className="pm-note"><Info size={14} /> Bu oyuncu hakkında tüm bilgiler henüz net değil. Scout ve analistlerin zamanla gözlem seviyesini artırır.</div>}
              </div>
            </div>
            <div className="pm-col">
              {ownMain && (
                <div className="pm-box renew-box">
                  <h4><FileSignature size={16} /> Sözleşme Yönetimi</h4>
                  <p className="pm-muted">Temsilcinin talebi, oyuncunun kişiliğine, formuna, güvenine ve geçmişte yaşadıklarına göre değişir.</p>
                  <div className="renew-controls">
                    <div><span>Süre</span><Segmented options={[{ value: '1', label: '1 Yıl' }, { value: '2', label: '2 Yıl' }, { value: '3', label: '3 Yıl' }]} value={String(years)} onChange={(v) => { setYears(Number(v)); setRenewMsg(null); }} /></div>
                    <div><span>Teklif cömertliği</span><Segmented options={[{ value: '0', label: 'Talep edilen' }, { value: '0.1', label: '+%10' }, { value: '0.2', label: '+%20' }]} value={String(gen)} onChange={(v) => { setGen(Number(v)); setRenewMsg(null); }} /></div>
                  </div>
                  <div className="renew-quote"><div><span>Temsilci talebi</span><b>{money(demand)}<small>/hafta</small></b></div><ArrowRight size={18} /><div><span>Senin teklifin</span><b className="accent">{money(offer)}<small>/hafta</small></b></div></div>
                  {p.memories.some((m) => m.trustDelta < 0) && <div className="pm-warning"><History size={14} /> Geçmişte yaşanan olumsuz bir olay bu görüşmede hatırlanıyor. Daha düşük bir teklif reddedilebilir.</div>}
                  {p.trust < 24 && <div className="pm-warning"><Lock size={14} /> {p.nickname} yönetime güvenmiyor. Sözleşme için talebin en az %20 üzerine çıkmalısın.</div>}
                  <button className="btn btn-primary" onClick={submitRenew}><FileSignature size={16} /> Sözleşme Teklifini Sun</button>
                  {renewMsg && <div className={`inline-result ${renewMsg.ok ? 'ok' : 'fail'}`}>{renewMsg.ok ? <Check size={15} /> : <X size={15} />}<span>{renewMsg.text}</span></div>}
                </div>
              )}
              {ownMain && (
                <div className="pm-box danger-zone">
                  <h4>Sözleşmeyi Feshet</h4>
                  {!confirmRelease ? <button className="btn btn-ghost danger-text btn-sm" onClick={() => setConfirmRelease(true)}><Trash2 size={15} /> Sözleşmeyi feshet</button> : (
                    <div className="confirm-inline"><span>{p.nickname} ile yollar ayrılsın mı? 4 haftalık maaş ({money(round500(p.salary * 4))}) tazminat ödenir.</span><div><button className="btn btn-danger btn-sm" onClick={() => { releasePlayerAction(p.id); openPlayer(null); }}>Evet, feshet</button><button className="btn btn-ghost btn-sm" onClick={() => setConfirmRelease(false)}>Vazgeç</button></div></div>
                  )}
                </div>
              )}
              {ownAcademy && <div className="pm-note"><GraduationCap size={15} /> {p.nickname} akademi oyuncusu. Akademi ekranından A takıma yükseltebilir veya serbest bırakabilirsin.</div>}
              {!own && (
                <div className="pm-box">
                  <h4>Transfer İlgisi</h4>
                  <p className="pm-muted">{p.knowledge < 65 ? 'Scout gözlemini artırmak için kısa listeye ekleyebilir, transfer penceresinde teklif verebilirsin.' : 'Oyuncu hakkında yeterli rapor var. Transfer penceresi açıkken teklif hazırlayabilirsin.'}</p>
                  <div className="pm-actions"><button className="btn btn-primary" onClick={() => { openPlayer(null); go('transfers'); }}><ArrowLeftRight size={16} /> Transfer Ekranına Git</button><button className="btn btn-secondary" onClick={() => { toggleShortlist(p.id); }}><Star size={15} /> {g.shortlist.includes(p.id) ? 'Kısa listeden çıkar' : 'Kısa listeye ekle'}</button></div>
                </div>
              )}
              {ownMain && p.memories.length > 0 && (
                <div className="pm-box"><h4>Son Hatırladığı Olay</h4><div className="memory-lite"><span className={`m-delta ${p.memories[0].trustDelta >= 0 ? 'pos' : 'neg'}`}>{p.memories[0].trustDelta >= 0 ? '+' : ''}{p.memories[0].trustDelta}</span><p>{p.memories[0].text}</p></div></div>
              )}
            </div>
          </div>
        )}

        {tab === 'yetenek' && (
          <div className="pm-grid">
            <div className="pm-col">
              <div className="pm-box"><h4>Oyun Yetenekleri <span className="pm-box-note">Gözlem: {Math.round(p.knowledge)}%</span></h4>
                <div className="attr-list">{ATTR_KEYS.map((k) => { const sv = scoutAttr(p, k); return (
                  <div key={k} className={`attr-row ${sv.hidden ? 'hidden-attr' : ''}`} title={ATTR_DESC[k]}><div className="attr-name"><span>{ATTR_LABEL[k]}</span></div><div className="attr-bar"><Bar value={sv.pct} color={sv.hidden ? '#475569' : attrcColor(p.attrs[k])} height={7} /></div><b className="attr-val" style={{ color: sv.hidden ? '#64748b' : attrcColor(p.attrs[k]) }}>{sv.text}</b></div>
                ); })}</div>
                <div className="pm-note"><Info size={14} /> Değerler oyuncunun güncel yeteneklerini gösterir. Gelişim; antrenman, koç, tesis, ekipman, yaş ve forma bağlıdır.</div>
              </div>
            </div>
            <div className="pm-col">
              <div className="pm-box"><h4>Potansiyel ve Rol Uyumu</h4>
                <div className="potential-card"><div><span>Gizli Potansiyel</span><b>{knowPotential ? p.potential : '???'}</b></div><div><span>Mevcut Genel</span><b>{knownOvr ? Math.round(ovr) : '???'}</b></div><div><span>Gelişim Alanı</span><b>{knowPotential && knownOvr ? `+${Math.max(0, Math.round(p.potential - ovr))}` : '???'}</b></div></div>
                {knowPotential && <Bar value={p.potential} color="#a78bfa" height={9} />}
                {!knowPotential && <div className="pm-note"><Lock size={14} /> Potansiyel bilgisi için gözlem seviyesi en az %62 olmalı. Scoutlar ve analistler zamanla bu bilgiyi açar.</div>}
              </div>
              <div className="pm-box"><h4>Pozisyon</h4><div className="role-highlight"><span className="role-chip">{ROLE_SHORT[p.role]}</span><div><b>{ROLE_LABEL[p.role]}</b><p>{ROLE_DESC[p.role]}</p></div></div>
                <div className="pm-kv"><div><span>Doğal Rolü</span><b>{ROLE_LABEL[p.role]}</b></div><div><span>Tecrübe</span><b>{p.experience}/100</b></div><div><span>Popülerlik</span><b>{p.popularity}/100</b></div></div>
              </div>
            </div>
          </div>
        )}

        {tab === 'kisilik' && (
          <div className="pm-grid">
            <div className="pm-col">
              <div className="pm-box"><h4>Kişilik Özellikleri</h4>
                {knowPersonality ? (
                  <div className="pers-grid">{PERSONALITY_KEYS.map((k) => { const v = p.personality[k]; return <div key={k} className="pers-cell"><div><span>{PERSONALITY_LABEL[k]}</span><b>{v}</b></div><Bar value={v} color={v >= 75 ? '#34d399' : v >= 55 ? '#38bdf8' : v >= 38 ? '#fbbf24' : '#fb7185'} /></div>; })}</div>
                ) : (
                  <div className="unknown-panel"><Lock size={28} /><b>Kişilik bilgisi henüz gizli</b><span>Bir oyuncunun karakterini çözmek için onu izlemek gerekir. Scout ağı ve analist ekibi gözlem seviyesini artırır; %52 sonrası kişilik özellikleri görünür olur.</span><div className="unknown-preview">{PERSONALITY_KEYS.slice(0, 5).map((k) => <span key={k}>{PERSONALITY_SHORT[k]}: ?</span>)}</div></div>
                )}
              </div>
            </div>
            <div className="pm-col">
              <div className="pm-box"><h4>Karakter Analizi</h4>
                {knowPersonality ? (
                  <div className="trait-insights">{buildInsights(p.personality).map((x) => <div key={x.title} className={`insight ${x.tone}`}><Brain size={16} /><div><b>{x.title}</b><span>{x.text}</span></div></div>)}</div>
                ) : <div className="pm-note"><Info size={14} /> Yeterli gözlem verisi olmadan karakter analizi yapılamaz.</div>}
              </div>
              {p.personality.ego >= 70 && <div className="pm-warning"><Zap size={14} /> Yüksek ego: Yedek kalmak, düşük maaş veya kamuoyu önünde eleştirilmek ciddi tepki yaratabilir.</div>}
              {p.personality.loyalty >= 70 && <div className="pm-note"><Heart size={14} /> Yüksek sadakat: Reddedilen transfer teklifleri ve destekleyici yönetim davranışları güvenini artırır.</div>}
            </div>
          </div>
        )}

        {tab === 'kariyer' && (
          <div className="pm-grid">
            <div className="pm-col">
              <div className="pm-box"><h4>Kariyer Bilgileri</h4><div className="pm-kv two-col">
                <div><span>Yaş</span><b>{p.age}</b></div><div><span>Uyruk</span><b>{p.nationality}</b></div><div><span>Tecrübe</span><b>{p.experience}/100</b></div><div><span>Popülerlik</span><b>{p.popularity}/100</b></div><div><span>Piyasa Değeri</span><b>{own || p.knowledge >= 35 ? money(p.value) : 'Bilinmiyor'}</b></div><div><span>Haftalık Maaş</span><b>{own || p.knowledge >= 50 ? money(p.salary) : 'Gizli'}</b></div><div><span>Sözleşme</span><b>Sezon {p.contractUntil} sonuna kadar</b></div><div><span>Kariyer Hedefi</span><b>{CAREER_GOALS[p.careerGoal]}</b></div>
              </div></div>
              <div className="pm-box"><h4>Önceki Takımlar</h4><div className="team-history">{p.previousTeams.length === 0 ? <span className="muted">Kariyerinin ilk kulübü.</span> : p.previousTeams.map((t, i) => <div key={i} className="th-row"><span className="th-dot" /><b>{t}</b>{i === 0 && <em>Son</em>}</div>)}</div></div>
            </div>
            <div className="pm-col">
              <div className="pm-box"><h4>Kariyer İstatistikleri</h4><div className="stat-tiles"><div><span>Kariyer Maçı</span><b>{p.careerGames}</b></div><div><span>Kariyer MVP</span><b>{p.careerMVPs}</b></div><div><span>Kazanılan Kupa</span><b>{p.trophies.length}</b></div><div><span>Bu Sezon Maç</span><b>{p.seasonStats.games}</b></div></div>
                {p.seasonStats.games > 0 && <div className="pm-kv two-col" style={{ marginTop: 12 }}><div><span>K/D/A</span><b>{p.seasonStats.kills} / {p.seasonStats.deaths} / {p.seasonStats.assists}</b></div><div><span>Ortalama Reyting</span><b>{(p.seasonStats.ratingSum / p.seasonStats.games).toFixed(2)}</b></div><div><span>Sezon MVP</span><b>{p.seasonStats.mvps}</b></div><div><span>KDA</span><b>{((p.seasonStats.kills + p.seasonStats.assists) / Math.max(1, p.seasonStats.deaths)).toFixed(2)}</b></div></div>}
              </div>
              <div className="pm-box"><h4>Kazanılan Kupalar</h4>{p.trophies.length === 0 ? <span className="muted">Henüz kupa kazanmadı.</span> : <div className="trophy-list">{p.trophies.map((t, i) => <span key={i} className="tag tag-gold">{t}</span>)}</div>}</div>
            </div>
          </div>
        )}

        {tab === 'hafiza' && (
          <div className="pm-grid">
            <div className="pm-col wide">
              <div className="pm-box"><h4>Oyuncu Hafızası <span className="pm-box-note">{p.memories.length} kayıt</span></h4>
                <p className="pm-muted">Oyuncular yönetimin kendilerine nasıl davrandığını, verilen sözleri ve yaşadıkları önemli olayları hatırlar. Bu kayıtlar sözleşme görüşmelerini, transfer kararlarını ve olaylara tepkilerini etkiler.</p>
                {p.memories.length === 0 ? <EmptyState icon={<BookOpen size={28} />} title="Henüz önemli bir anı yok" text="Antrenmanlar, maçlar, sözleşmeler ve olaylar burada biriktikçe oyuncunun karakteri şekillenecek." /> : (
                  <div className="memory-timeline">{p.memories.map((m) => (
                    <div key={m.id} className={`memory-item ${m.trustDelta >= 0 ? 'pos' : 'neg'}`}><div className="mem-dot" /><div className="mem-body"><div className="mem-top"><span>Sezon {m.season} · Gün {m.day}</span><em className={m.trustDelta >= 0 ? 'pos' : 'neg'}>{m.trustDelta >= 0 ? '+' : ''}{m.trustDelta} güven</em></div><p>{m.text}</p></div></div>
                  ))}</div>
                )}
              </div>
            </div>
            <div className="pm-col">
              <div className="pm-box"><h4>Güven Durumu</h4><div className="trust-big"><div className="trust-ring" style={{ ['--v' as string]: `${Math.round(p.trust)}%`, ['--c' as string]: p.trust >= 65 ? '#34d399' : p.trust >= 40 ? '#38bdf8' : '#fb7185' }}><span>{Math.round(p.trust)}</span></div><div><b>{p.trust >= 70 ? 'Yönetime güveniyor' : p.trust >= 45 ? 'Temkinli yaklaşıyor' : p.trust >= 25 ? 'Mesafeli' : 'Güvenini kaybetmiş'}</b><p>Güven; tutulan sözler, verilen destek ve adil kararlarla yükselir. Reddedilen talepler, tutulmayan sözler ve yedek bırakılma güveni düşürür.</p></div></div></div>
              <div className="pm-box"><h4>Hafızanın Etkisi</h4><div className="pm-kv"><div><span>Olumsuz kayıt</span><b>{p.memories.filter((m) => m.trustDelta < 0).length}</b></div><div><span>Olumlu kayıt</span><b>{p.memories.filter((m) => m.trustDelta > 0).length}</b></div><div><span>Sözleşme talebi etkisi</span><b>{p.memories.some((m) => m.trustDelta < 0 && m.season >= g.season - 1) ? 'Yukarı yönlü baskı' : 'Normal'}</b></div></div></div>
            </div>
          </div>
        )}

        {tab === 'iliski' && (
          <div className="pm-grid">
            <div className="pm-col wide">
              <div className="pm-box"><h4>Takım Arkadaşlarıyla İlişkiler</h4>
                {ownMain ? (
                  <div className="relation-list">{members.filter((m) => m.id !== p.id).map((m) => { const rel = getRelation(g, p.id, m.id); const tone = rel >= 80 ? 'great' : rel >= 62 ? 'good' : rel >= 40 ? 'neutral' : rel >= 25 ? 'bad' : 'awful'; return (
                    <button key={m.id} className="relation-row" onClick={() => openPlayer(m.id)}><Portrait player={m} team={team ?? user} size={40} /><div className="rel-main"><div><b>{m.nickname}</b><span>{ROLE_LABEL[m.role]} · {m.name}</span></div><Bar value={rel} color={rel >= 62 ? '#34d399' : rel >= 40 ? '#38bdf8' : '#fb7185'} /><div className="rel-sub"><span className={`rel-tone ${tone}`}>{relationLabel(rel)}</span><span>{rel}/100</span></div></div></button>
                  ); })}</div>
                ) : <EmptyState icon={<Users size={28} />} title="İlişki verisi yok" text="Bir oyuncunun takım arkadaşlarıyla ilişkisini görmek için onun kadronuzda olması gerekir." />}
                {ownMain && <div className="pm-note"><Info size={14} /> İyi anlaşan oyuncular sahada sinerji kazanır. Kötü ilişkiler takım uyumunu düşürür; olaylar bu bağları güçlendirebilir veya zayıflatabilir.</div>}
              </div>
            </div>
            <div className="pm-col"><div className="pm-box"><h4>İlişki Rehberi</h4><div className="rel-legend">{[['Çok İyi', 80, '#34d399'], ['İyi', 62, '#22d3ee'], ['Nötr', 40, '#64748b'], ['Kötü', 25, '#fbbf24'], ['Çok Kötü', 0, '#fb7185']].map(([l, v, c]) => <div key={l as string}><span className="dot" style={{ background: c as string }} />{l}<em>{v}+</em></div>)}</div></div></div>
          </div>
        )}
      </div>
    </Modal>
  );
}

function buildInsights(pers: import('../types').Personality): { title: string; text: string; tone: string }[] {
  const out: { title: string; text: string; tone: string }[] = [];
  if (pers.ambition >= 70) out.push({ title: 'Yüksek hırs', text: 'Daha fazla forma şansı, büyük kulüpler ve kazanma hedefleri ister. Yedek kalmaya tahammülü düşüktür.', tone: 'amber' });
  if (pers.ambition < 42) out.push({ title: 'Düşük hırs', text: 'Konfor alanını korumak ister; büyük transferler veya ekstra sorumluluk onu germek yerine motive etmeyebilir.', tone: 'blue' });
  if (pers.ego >= 70) out.push({ title: 'Güçlü ego', text: 'Eleştiriye ve yedek kalmaya sert tepki verebilir. Övgü ve statü onu motive eder.', tone: 'red' });
  if (pers.loyalty >= 70) out.push({ title: 'Yüksek sadakat', text: 'Kendisine destek olan yönetime bağlı kalır; düşük maaşı bile kabul edebilir.', tone: 'green' });
  if (pers.professionalism >= 72) out.push({ title: 'Profesyonel', text: 'Kişisel sorunlarını sahaya yansıtmamaya çalışır; disiplin cezalarını anlayışla karşılar.', tone: 'green' });
  if (pers.professionalism < 42) out.push({ title: 'Disiplin riski', text: 'Geç kalma, motivasyon düşüşü veya medya olaylarına karışma riski yüksektir.', tone: 'red' });
  if (pers.teamwork >= 70) out.push({ title: 'Takım oyuncusu', text: 'Soyunma odası barışını önemser; takım toplantıları ve ortak antrenmanlar iyi sonuç verir.', tone: 'blue' });
  if (pers.teamwork < 42) out.push({ title: 'Bireysel oyuncu', text: 'Takım içi uyumdan çok kendi performansına odaklanır; çatışmaları çözmek daha zordur.', tone: 'amber' });
  if (pers.leadership >= 68) out.push({ title: 'Doğal lider', text: 'Soyunma odasında söz sahibidir; genç oyunculara mentorluk edebilir.', tone: 'purple' });
  if (pers.stressTolerance < 45) out.push({ title: 'Baskıya hassas', text: 'Kritik maçlarda ve yoğun eleştiri altında performansı dalgalanabilir.', tone: 'amber' });
  if (pers.adaptability >= 68) out.push({ title: 'Uyumlu', text: 'Yeni taktik ve şampiyonlara hızlı adapte olur.', tone: 'blue' });
  if (out.length === 0) out.push({ title: 'Dengeli karakter', text: 'Belirgin bir uç özellik yok; koşullara göre makul tepkiler verir.', tone: 'blue' });
  return out;
}

/* ================================================================== */
/* KADRO                                                               */
/* ================================================================== */
export default function SquadScreen() {
  const g = useGame((s) => s.game)!;
  const { openPlayer, go, notify } = useGame();
  const user = getUserTeam(g);
  const main = getMainPlayers(g, user.id);
  const [sortBy, setSortBy] = useState<'ovr' | 'form' | 'morale' | 'age' | 'wage'>('ovr');
  const [view, setView] = useState<'lineup' | 'list'>('lineup');
  const starters = ROLES.map((role) => ({ role, p: g.lineup[role] ? g.players[g.lineup[role] as string] : null }));
  const bench = main.filter((p) => !isStarter(g, p.id));
  const sorted = [...main].sort((a, b) => sortBy === 'ovr' ? overall(b) - overall(a) : sortBy === 'form' ? b.form - a.form : sortBy === 'morale' ? b.morale - a.morale : sortBy === 'age' ? a.age - b.age : b.salary - a.salary);
  const avgAge = main.length ? main.reduce((s, p) => s + p.age, 0) / main.length : 0;
  const avgMorale = main.length ? main.reduce((s, p) => s + p.morale, 0) / main.length : 0;
  const wage = main.reduce((s, p) => s + p.salary, 0);
  const synergy = startingSynergy(g, user.id);
  const startersReady = starters.filter((s) => s.p).length;
  const avgStarterOvr = starters.filter((s) => s.p).length ? starters.filter((s) => s.p).reduce((sum, s) => sum + overall(s.p!), 0) / starters.filter((s) => s.p).length : 0;

  const starterCard = (role: Role, p: import('../types').Player | null) => (
    <button key={role} className={`pitch-slot slot-${role.toLowerCase()} ${p ? '' : 'empty'}`} onClick={() => p && openPlayer(p.id)}>
      {p ? (
        <>
          <div className="slot-role">{ROLE_SHORT[role]}<em>{isStarter(g, p.id) ? '' : ''}</em></div>
          <Portrait player={p} team={user} size={78} />
          <div className="slot-name"><b>{p.nickname}</b><span>{p.name}</span></div>
          <div className="slot-stats"><OvrBadge value={overall(p)} size="sm" /><span style={{ color: moodColor(p.morale) }}>{Math.round(p.morale)} moral</span><span style={{ color: p.fatigue > 65 ? '#fb7185' : '#94a3b8' }}>{Math.round(p.fatigue)} yorg.</span></div>
          {p.injuryWeeks > 0 && <span className="slot-injury">{p.injuryWeeks} hf sakat</span>}
        </>
      ) : <><div className="slot-role">{ROLE_SHORT[role]}</div><div className="slot-empty"><UserPlus size={22} /><span>Oyuncu yok</span></div></>}
    </button>
  );

  return (
    <div className="screen">
      <div className="screen-head">
        <div><span className="eyebrow">KADRO YÖNETİMİ</span><h1>A Takım</h1><p>İlk beşini yönet, oyuncuların formunu ve moralini takip et, sözleşmeleri kontrol altında tut.</p></div>
        <div className="head-actions"><button className="btn btn-secondary" onClick={() => go('tactics')}><Target size={16} /> Taktik & İlk Beş</button><button className="btn btn-ghost" onClick={() => go('academy')}><GraduationCap size={16} /> Akademi</button></div>
      </div>
      <div className="stat-strip">
        <div><span>Ana Kadro</span><b>{main.length} oyuncu</b><small>{startersReady}/5 ilk beşte</small></div>
        <div><span>İlk Beş Ortalaması</span><b>{avgStarterOvr.toFixed(1)}</b><small>Genel yetenek</small></div>
        <div><span>Takım Uyumu</span><b style={{ color: synergy >= 65 ? '#34d399' : synergy >= 48 ? '#38bdf8' : '#fb7185' }}>{synergy.toFixed(0)}/100</b><small>{relationLabel(synergy)}</small></div>
        <div><span>Ortalama Moral</span><b style={{ color: moodColor(avgMorale) }}>{avgMorale.toFixed(0)}/100</b><small>{moraleLabel(avgMorale)}</small></div>
        <div><span>Haftalık Maaş Yükü</span><b>{money(wage)}</b><small>Ort. yaş {avgAge.toFixed(1)}</small></div>
      </div>

      <div className="squad-layout">
        <section className="card lineup-card">
          <div className="card-head"><div><span className="eyebrow">İLK BEŞ</span><h3>Başlangıç Dizilişi</h3></div><div className="tabs small"><button className={view === 'lineup' ? 'active' : ''} onClick={() => setView('lineup')}>Diziliş</button><button className={view === 'list' ? 'active' : ''} onClick={() => setView('list')}>Liste</button></div></div>
          {view === 'lineup' ? (
            <div className="pitch">
              <div className="pitch-lines"><span className="mid-line" /><span className="mid-circle" /><span className="jungle-ring" /></div>
              <div className="pitch-grid">{ROLES.map((role) => starterCard(role, g.lineup[role] ? g.players[g.lineup[role] as string] ?? null : null))}</div>
              <div className="pitch-tag"><Swords size={14} /> İlk beş, maç gücünü belirler. Değiştirmek için Taktik ekranını kullan.</div>
            </div>
          ) : (
            <div className="roster-list inline-view">{[...main].sort((a, b) => overall(b) - overall(a)).map((p) => (
              <button key={p.id} className="roster-row" onClick={() => openPlayer(p.id)}><Portrait player={p} team={user} size={44} /><div className="rr-main"><div><b>{p.nickname}</b><span>{p.name}</span></div><div className="rr-tags"><span className="role-chip small">{ROLE_SHORT[p.role]}</span>{isStarter(g, p.id) && <span className="tag tag-good">İlk beş</span>}{p.injuryWeeks > 0 && <span className="tag tag-bad">Sakat</span>}{p.memories.some((m) => m.trustDelta < 0 && m.season >= g.season - 1) && <span className="tag tag-info">Geçmiş olay var</span>}</div></div><div className="rr-stats"><div><span>Form</span><b style={{ color: formColor(p.form) }}>{Math.round(p.form)}</b></div><div><span>Moral</span><b style={{ color: moodColor(p.morale) }}>{Math.round(p.morale)}</b></div><div><span>Yorgunluk</span><b>{Math.round(p.fatigue)}</b></div></div><OvrBadge value={overall(p)} size="md" /><ChevronRight size={16} className="muted" /></button>
            ))}</div>
          )}
        </section>

        <section className="card squad-side">
          <div className="card-head"><div><span className="eyebrow">SOYUNMA ODASI</span><h3>Uyum Haritası</h3></div><span className="tag tag-info">{relationLabel(synergy)}</span></div>
          <div className="synergy-score"><div className="synergy-num" style={{ color: synergy >= 65 ? '#34d399' : synergy >= 48 ? '#38bdf8' : '#fb7185' }}>{synergy.toFixed(0)}</div><div><b>Takım Uyumu</b><span>İlk beşteki oyuncuların birbirleriyle ilişkilerinin ortalaması. Yüksek uyum maçlarda sinerji kazandırır.</span></div></div>
          <div className="synergy-pairs">{ROLES.flatMap((r1, i) => ROLES.slice(i + 1).map((r2) => {
            const a = g.lineup[r1] ? g.players[g.lineup[r1] as string] : null; const b = g.lineup[r2] ? g.players[g.lineup[r2] as string] : null; if (!a || !b) return null;
            const rel = getRelation(g, a.id, b.id); return <div key={`${r1}-${r2}`} className="pair-row"><span>{ROLE_SHORT[r1]}</span><div className="pair-bar"><Bar value={rel} color={rel >= 62 ? '#34d399' : rel >= 40 ? '#38bdf8' : '#fb7185'} height={5} /></div><span>{ROLE_SHORT[r2]}</span><em style={{ color: rel >= 62 ? '#34d399' : rel >= 40 ? '#94a3b8' : '#fb7185' }}>{Math.round(rel)}</em></div>;
          }))}</div>
          <div className="side-divider" />
          <div className="bench-head"><span className="eyebrow">YEDEKLER</span><span>{bench.length} oyuncu</span></div>
          <div className="bench-list">{bench.length === 0 ? <span className="muted">Yedek oyuncu yok. Sakatlık veya formsuzlukta alternatif gerekir.</span> : bench.map((p) => (
            <button key={p.id} className="bench-row" onClick={() => openPlayer(p.id)}><Portrait player={p} team={user} size={36} /><div><b>{p.nickname}</b><span>{ROLE_LABEL[p.role]} · {p.age} yaş</span></div>{p.memories.some((m) => m.trustDelta < 0) && <MessageCircle size={14} className="amber" />}<OvrBadge value={overall(p)} size="sm" /></button>
          ))}</div>
          {bench.some((p) => p.morale < 45) && <div className="pm-warning"><Info size={14} /> Bazı yedek oyuncular mutsuz. Forma şansı verilmezse huzursuzluk büyüyebilir.</div>}
        </section>
      </div>

      <section className="card roster-card">
        <div className="card-head"><div><span className="eyebrow">TÜM KADRO</span><h3>Oyuncu Listesi</h3></div><div className="head-tools"><span className="muted">{main.length} oyuncu</span><select className="select small" value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)}><option value="ovr">Genel yeteneğe göre</option><option value="form">Forma göre</option><option value="morale">Morale göre</option><option value="age">Yaşa göre</option><option value="wage">Maaşa göre</option></select></div></div>
        <div className="roster-table">
          <div className="rt-head"><span>Oyuncu</span><span>Pozisyon</span><span>Yaş</span><span>Genel</span><span>Form</span><span>Moral</span><span>Yorgunluk</span><span>Güven</span><span>Sözleşme</span><span>Maaş</span><span /></div>
          {sorted.map((p) => (
            <button key={p.id} className="rt-row" onClick={() => openPlayer(p.id)}>
              <span className="rt-player"><Portrait player={p} team={user} size={40} /><span><b>{p.nickname}</b><small>{p.name}{isStarter(g, p.id) && <em> · İlk beş</em>}{p.injuryWeeks > 0 && <em className="bad"> · Sakat</em>}</small></span></span>
              <span><span className="role-chip small">{ROLE_SHORT[p.role]}</span></span>
              <span>{p.age}</span>
              <span><OvrBadge value={overall(p)} size="sm" /></span>
              <span><b style={{ color: formColor(p.form) }}>{Math.round(p.form)}</b><Bar value={p.form} color={formColor(p.form)} height={4} /></span>
              <span><b style={{ color: moodColor(p.morale) }}>{Math.round(p.morale)}</b><Bar value={p.morale} color={moodColor(p.morale)} height={4} /></span>
              <span><b style={{ color: p.fatigue > 65 ? '#fb7185' : '#cbd5e1' }}>{Math.round(p.fatigue)}</b><Bar value={p.fatigue} color={p.fatigue > 65 ? '#fb7185' : '#38bdf8'} height={4} /></span>
              <span><b style={{ color: p.trust >= 62 ? '#34d399' : p.trust < 40 ? '#fb7185' : '#cbd5e1' }}>{Math.round(p.trust)}</b><Bar value={p.trust} color={p.trust >= 62 ? '#34d399' : p.trust < 40 ? '#fb7185' : '#38bdf8'} height={4} /></span>
              <span className={p.contractUntil - g.season <= 1 ? 'amber' : ''}>Sezon {p.contractUntil}</span>
              <span>{money(p.salary)}<small>/hf</small></span>
              <span><ChevronRight size={16} className="muted" /></span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

/* ================================================================== */
/* TRANSFERLER                                                         */
/* ================================================================== */
type MarketPlayer = import('../types').Player;
export function TransfersScreen() {
  const g = useGame((s) => s.game)!;
  const { openPlayer, toggleShortlist, makeTransferOffer, respondOffer, go, notify } = useGame();
  const user = getUserTeam(g);
  const [tab, setTab] = useState<'market' | 'offers' | 'shortlist'>('market');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<Role | 'ALL'>('ALL');
  const [onlyFree, setOnlyFree] = useState(false);
  const [onlyShort, setOnlyShort] = useState(false);
  const [sortBy, setSortBy] = useState<'ovr' | 'value' | 'potential' | 'age'>('ovr');
  const [limit, setLimit] = useState(24);
  const [offerTarget, setOfferTarget] = useState<MarketPlayer | null>(null);
  const windowOpen = isTransferWindow(g.day);
  const activeWindow = TRANSFER_WINDOWS.find((w) => g.day >= w.start && g.day <= w.end);

  const pool = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.values(g.players).filter((p) => {
      if (p.retired || p.isAcademy) return false;
      if (p.teamId === user.id) return false;
      if (p.loanOwnerId === user.id) return false;
      if (q && !`${p.name} ${p.nickname}`.toLowerCase().includes(q)) return false;
      if (role !== 'ALL' && p.role !== role) return false;
      if (onlyFree && p.teamId !== null) return false;
      if (onlyShort && !g.shortlist.includes(p.id)) return false;
      return true;
    }).sort((a, b) => {
      if (sortBy === 'value') return b.value - a.value;
      if (sortBy === 'potential') return b.potential - a.potential;
      if (sortBy === 'age') return a.age - b.age;
      return overall(b) - overall(a);
    });
  }, [g.players, g.shortlist, search, role, onlyFree, onlyShort, sortBy, user.id]);

  const shown = pool.slice(0, limit);
  const marketNews = g.news.filter((n) => n.category === 'Transfer').slice(0, 8);
  const myVal = (p: MarketPlayer) => (p.teamId ? transferSellThreshold(g, p, 'buy') : 0);

  return (
    <div className="screen">
      <div className="screen-head">
        <div><span className="eyebrow">TRANSFER PİYASASI</span><h1>Transfer Merkezi</h1><p>Yıldızları keşfet, teklif hazırla, gelen teklifleri değerlendir ve kadronu şampiyonluğa taşıyacak hamleleri yap.</p></div>
        <div className={`window-banner ${windowOpen ? 'open' : 'closed'}`}>{windowOpen ? <><span className="live-dot" /> {activeWindow?.name} açık · Gün {g.day}</> : <><Lock size={15} /> Transfer penceresi kapalı · Sonraki: {TRANSFER_WINDOWS.find((w) => w.start > g.day)?.start ?? 'Yeni sezon'} . gün</>}</div>
      </div>
      <div className="tabs big-tabs">
        <button className={tab === 'market' ? 'active' : ''} onClick={() => setTab('market')}><Search size={16} /> Pazar <em>{pool.length}</em></button>
        <button className={tab === 'offers' ? 'active' : ''} onClick={() => setTab('offers')}><CircleDollarSign size={16} /> Gelen Teklifler <em>{g.incomingOffers.length}</em></button>
        <button className={tab === 'shortlist' ? 'active' : ''} onClick={() => setTab('shortlist')}><Star size={16} /> Kısa Listem <em>{g.shortlist.length}</em></button>
      </div>

      {tab === 'market' && (
        <div className="transfer-layout">
          <div className="transfer-main">
            <div className="filter-bar card">
              <div className="search-box"><Search size={16} /><input value={search} onChange={(e) => { setSearch(e.target.value); setLimit(24); }} placeholder="Oyuncu veya takma ad ara..." /></div>
              <div className="chip-row">{(['ALL', ...ROLES] as (Role | 'ALL')[]).map((r) => <button key={r} className={`chip ${role === r ? 'active' : ''}`} onClick={() => { setRole(r); setLimit(24); }}>{r === 'ALL' ? 'Tümü' : ROLE_SHORT[r]}</button>)}</div>
              <label className="check-label"><input type="checkbox" checked={onlyFree} onChange={(e) => { setOnlyFree(e.target.checked); setLimit(24); }} /> Sadece serbest oyuncular</label>
              <select className="select small" value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)}><option value="ovr">Genel yetenek</option><option value="value">Piyasa değeri</option><option value="potential">Potansiyel</option><option value="age">En genç</option></select>
            </div>
            {!windowOpen && <div className="notice warning"><Lock size={15} /> Transfer penceresi şu an kapalı. Oyuncuları inceleyip kısa listene ekleyebilirsin; teklif vermek için gün 56-70 arasını bekle.</div>}
            {shown.length === 0 ? <EmptyState icon={<Search size={30} />} title="Arama kriterlerine uygun oyuncu yok" text="Filtreleri değiştirmeyi dene." /> : (
              <div className="market-grid">{shown.map((p) => {
                const team = p.teamId ? getTeam(g, p.teamId) : null; const km = p.teamId ? transferSellThreshold(g, p, 'buy') : 0; const wage = transferWageDemand(g, p, 2, false);
                return (
                  <div key={p.id} className="market-card">
                    <div className="mc-top"><Portrait player={p} team={team ?? { colors: { primary: '#334155', secondary: '#0f172a' } }} size={58} /><div className="mc-id"><b>{p.nickname}</b><span>{p.name}</span><div className="mc-tags"><span className="role-chip small">{ROLE_SHORT[p.role]}</span><span>{p.age} yaş</span><span>{p.nationality}</span></div></div><OvrAny p={p} /></div>
                    <div className="mc-club">{team ? <><TeamLogo team={team} size={20} /> {team.name}<em>İtibar {team.reputation}</em></> : <><Sparkles size={15} /> Serbest Oyuncu<em>Bonservissiz</em></>}</div>
                    <div className="mc-stats"><div><span>Piyasa Değeri</span><b>{p.knowledge >= 30 ? money(p.value) : '?'}</b></div><div><span>{p.teamId ? 'Beklenen Bonservis' : 'Bonservis'}</span><b>{p.teamId ? (p.knowledge >= 30 ? money(km) : '?') : 'Ücretsiz'}</b></div><div><span>Tahmini Maaş</span><b>{money(wage)}<small>/hf</small></b></div><div><span>Potansiyel</span><b>{p.knowledge >= 62 ? p.potential : 'Gizli'}</b></div></div>
                    <div className="mc-bars"><div><span>Form</span><Bar value={p.form} color={formColor(p.form)} height={4} /></div><div><span>Gözlem</span><Bar value={p.knowledge} color="#a78bfa" height={4} /></div></div>
                    <div className="mc-actions"><button className={`icon-btn star-btn ${g.shortlist.includes(p.id) ? 'active' : ''}`} onClick={() => toggleShortlist(p.id)} title="Kısa liste"><Star size={16} fill={g.shortlist.includes(p.id) ? 'currentColor' : 'none'} /></button><button className="btn btn-ghost btn-sm" onClick={() => openPlayer(p.id)}>Profil</button><button className="btn btn-primary btn-sm" disabled={!windowOpen} onClick={() => setOfferTarget(p)}><ArrowLeftRight size={14} /> Teklif Ver</button></div>
                  </div>
                );
              })}</div>
            )}
            {pool.length > limit && <div className="load-more"><button className="btn btn-secondary" onClick={() => setLimit((l) => l + 24)}>Daha fazla göster ({pool.length - limit} oyuncu)</button></div>}
          </div>
          <aside className="transfer-side">
            <div className="card side-card"><div className="card-head"><div><span className="eyebrow">PİYASA NABZI</span><h3>Transfer Haberleri</h3></div><Newspaper size={17} className="muted" /></div>
              {marketNews.length === 0 ? <EmptyState title="Henüz transfer haberi yok" /> : <div className="side-news">{marketNews.map((n) => <div key={n.id} className={`side-news-row tone-${n.tone}`}><b>{n.title}</b><span>{n.body.slice(0, 100)}{n.body.length > 100 ? '…' : ''}</span><time>Sezon {n.season} · {formatShortDate(n.day)}</time></div>)}</div>}
            </div>
            <div className="card side-card"><div className="card-head"><div><span className="eyebrow">KADRO DURUMU</span><h3>İhtiyaç Analizi</h3></div></div>
              <div className="needs-list">{ROLES.map((r) => { const ps = getMainPlayers(g, user.id).filter((p) => p.role === r); const best = ps.sort((a, b) => overall(b) - overall(a))[0]; return <div key={r} className="need-row"><span className="role-chip small">{ROLE_SHORT[r]}</span><div><b>{ps.length} oyuncu</b><span>{best ? `En iyi: ${best.nickname} (${Math.round(overall(best))})` : 'Eksik pozisyon!'}</span></div>{ps.length === 0 ? <span className="tag tag-bad">Acil</span> : ps.length === 1 ? <span className="tag tag-info">Yedek yok</span> : <span className="tag tag-good">Yeterli</span>}</div>; })}</div>
              <div className="needs-foot"><span>Bütçe</span><b>{money(g.budget)}</b><span>Haftalık maaş yükü</span><b>{money(getMainPlayers(g, user.id).reduce((s, p) => s + p.salary, 0))}</b></div>
            </div>
          </aside>
        </div>
      )}

      {tab === 'offers' && (
        <div className="offers-list">
          {g.incomingOffers.length === 0 && <EmptyState icon={<CircleDollarSign size={32} />} title="Bekleyen teklif yok" text="Transfer penceresinde iyi performans gösteren oyuncuların için rakip kulüplerden teklifler gelebilir." />}
          {g.incomingOffers.map((o) => {
            const p = g.players[o.playerId]; const buyer = getTeam(g, o.fromTeamId); if (!p) return null; const roster = getMainPlayers(g, user.id);
            return (
              <div key={o.id} className="offer-card card">
                <div className="offer-player"><Portrait player={p} team={user} size={64} /><div><b>{p.nickname}</b><span>{p.name} · {ROLE_LABEL[p.role]} · {p.age} yaş</span><div className="offer-tags"><OvrBadge value={overall(p)} size="sm" /><span className="tag tag-info">{o.type === 'loan' ? 'Kiralık teklifi' : 'Kalıcı transfer'}</span><span className="tag tag-bad">{o.expiresDay - g.day} gün kaldı</span></div></div></div>
                <div className="offer-club"><span>Teklif veren</span><div><TeamLogo team={buyer} size={36} /><b>{buyer.name}</b></div><small>İtibar {buyer.reputation} · Bütçe {money(buyer.transferBudget)}</small></div>
                <div className="offer-money"><span>{o.type === 'loan' ? 'Kiralama bedeli' : 'Bonservis'}</span><b>{money(o.fee)}</b><small>{p.value ? `Oyuncunun değeri: ${money(p.value)}` : ''}</small></div>
                <div className="offer-actions"><button className="btn btn-primary" onClick={() => respondOffer(o.id, 'accept')}><Check size={16} /> Kabul Et</button><button className="btn btn-secondary" onClick={() => respondOffer(o.id, 'counter')}><TrendingUp size={16} /> Karşı Teklif (+%30)</button><button className="btn btn-ghost" onClick={() => respondOffer(o.id, 'reject')}><X size={16} /> Reddet</button></div>
                {roster.length <= 6 && <div className="offer-warn"><Info size={14} /> Kadroda {roster.length} oyuncu var. Satış sonrası yerine oyuncu almak için transfer bütçen olmalı.</div>}
              </div>
            );
          })}
        </div>
      )}

      {tab === 'shortlist' && (
        <div>
          {g.shortlist.filter((id) => g.players[id]).length === 0 ? <EmptyState icon={<Star size={32} />} title="Kısa listen boş" text="Pazardaki oyuncuların yanındaki yıldıza tıklayarak izleme listene ekleyebilirsin." /> : (
            <div className="market-grid">{g.shortlist.map((id) => g.players[id]).filter((p) => p && !p.retired).map((p) => {
              const team = p.teamId ? getTeam(g, p.teamId) : null;
              return <div key={p.id} className="market-card"><div className="mc-top"><Portrait player={p} team={team ?? { colors: { primary: '#334155', secondary: '#0f172a' } }} size={58} /><div className="mc-id"><b>{p.nickname}</b><span>{p.name}</span><div className="mc-tags"><span className="role-chip small">{ROLE_SHORT[p.role]}</span><span>{p.age} yaş</span></div></div><OvrAny p={p} /></div><div className="mc-club">{team ? <><TeamLogo team={team} size={20} /> {team.name}</> : <><Sparkles size={15} /> Serbest Oyuncu</>}</div><div className="mc-stats"><div><span>Değer</span><b>{money(p.value)}</b></div><div><span>Gözlem</span><b>%{Math.round(p.knowledge)}</b></div></div><div className="mc-actions"><button className="icon-btn star-btn active" onClick={() => toggleShortlist(p.id)}><Star size={16} fill="currentColor" /></button><button className="btn btn-ghost btn-sm" onClick={() => openPlayer(p.id)}>Profil</button><button className="btn btn-primary btn-sm" disabled={!windowOpen} onClick={() => setOfferTarget(p)}>Teklif Ver</button></div></div>;
            })}</div>
          )}
        </div>
      )}

      {offerTarget && <OfferModal player={offerTarget} onClose={() => setOfferTarget(null)} />}
    </div>
  );
}

function OfferModal({ player, onClose }: { player: MarketPlayer; onClose: () => void }) {
  const g = useGame((s) => s.game)!;
  const makeTransferOffer = useGame((s) => s.makeTransferOffer);
  const user = getUserTeam(g);
  const p = g.players[player.id] ?? player;
  const isFree = p.teamId === null;
  const [type, setType] = useState<'buy' | 'loan' | 'swap'>(isFree ? 'buy' : 'buy');
  const [years, setYears] = useState(2);
  const [swapId, setSwapId] = useState<string>('');
  const [fee, setFee] = useState(0);
  const [wage, setWage] = useState(0);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const sellThreshold = p.teamId ? transferSellThreshold(g, p, type === 'loan' ? 'loan' : 'buy') : 0;
  const swapOwned = getMainPlayers(g, user.id).filter((x) => !x.loanOwnerId);
  const swapPlayer = swapId ? g.players[swapId] : null;
  const swapCredit = swapPlayer ? Math.round(swapThresholdFor(g, swapPlayer) * 0.9) : 0;
  const defaultFee = () => {
    if (isFree || type === 'buy') return 0;
    if (type === 'loan') return sellThreshold > 0 ? sellThreshold : 0;
    return Math.max(0, sellThreshold - swapCredit);
  };
  useEffect(() => {
    setResult(null);
    setFee(Math.max(0, Math.round(defaultFee() / 500) * 500));
    setWage(transferWageDemand(g, p, years, type === 'loan'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, years, swapId]);
  const demand = transferWageDemand(g, p, years, type === 'loan');
  const requiredRoster = getMainPlayers(g, user.id).length;
  const submit = () => {
    const res = makeTransferOffer({ playerId: p.id, type: isFree ? 'buy' : type, fee: isFree ? 0 : fee, wage, years, swapPlayerId: type === 'swap' ? swapId || null : null });
    setResult({ ok: res.ok, message: res.message });
  };
  const swapThresholdTotal = sellThreshold;
  const totalCredit = fee + swapCredit;
  return (
    <Modal title={`Teklif Hazırla — ${p.nickname}`} subtitle={`${p.name} · ${ROLE_LABEL[p.role]} · ${p.teamId ? getTeam(g, p.teamId).name : 'Serbest Oyuncu'}`} onClose={onClose} size="lg">
      {result?.ok ? (
        <div className="transfer-success"><div className="success-ico"><Check size={34} /></div><h3>Transfer tamamlandı!</h3><p>{result.message}</p><button className="btn btn-primary" onClick={onClose}>Kapat</button></div>
      ) : (
        <div className="offer-form">
          <div className="offer-player-banner"><Portrait player={p} team={p.teamId ? getTeam(g, p.teamId) : user} size={70} /><div><b>{p.nickname}</b><span>{p.age} yaş · {ROLE_LABEL[p.role]} · {p.nationality}</span><div className="mc-tags"><span>Genel: {ovrText(p)}</span><span>Değer: {money(p.value)}</span><span>Gözlem: %{Math.round(p.knowledge)}</span></div></div></div>
          {!isFree && (
            <div className="field"><span>Teklif türü</span><Segmented options={[{ value: 'buy', label: 'Kalıcı Transfer' }, { value: 'loan', label: 'Kiralık (1 sezon)' }, { value: 'swap', label: 'Takas + Nakit' }]} value={type} onChange={(v) => setType(v as typeof type)} /></div>
          )}
          {isFree && <div className="notice info"><Sparkles size={15} /> {p.nickname} serbest oyuncu. Bonservis ödenmez; sadece maaş ve sözleşme şartları üzerinde anlaşman gerekir.</div>}
          {type === 'swap' && !isFree && (
            <div className="field"><span>Takasta verilecek oyuncu</span><select className="select" value={swapId} onChange={(e) => setSwapId(e.target.value)}><option value="">Oyuncu seçin...</option>{swapOwned.map((x) => <option key={x.id} value={x.id}>{x.nickname} ({ROLE_SHORT[x.role]}, {Math.round(overall(x))}) — denge değeri {money(swapThresholdFor(g, x))}</option>)}</select>{swapPlayer && <small className="muted">Takas kredisi: {money(swapCredit)} (oyuncunun tahmini satış değerinin %90'ı)</small>}</div>
          )}
          {!isFree && (
            <div className="field"><label><span>{type === 'loan' ? 'Kiralama bedeli' : 'Bonservis teklifi'}</span><b>{money(fee)}</b></label><input type="range" min={0} max={Math.max(10000, Math.round(Math.max(stateCap(g.budget, sellThreshold * 1.6, fee) / 500) * 500))} step={500} value={fee} onChange={(e) => { setFee(Number(e.target.value)); setResult(null); }} /><div className="range-hints"><span>Bütçe: {money(g.budget)}</span>{type === 'loan' ? <span>Kulübün kiralama beklentisi: {sellThreshold > 0 ? money(sellThreshold) : 'Kiralanmaz'}</span> : type === 'swap' ? <span>Beklenen toplam değer: {money(swapThresholdTotal)} · Teklifin: {money(totalCredit)}</span> : <span>Tahmini satış eşiği: {money(sellThreshold)}</span>}</div></div>
          )}
          <div className="field-row">
            <div className="field"><span>Sözleşme süresi</span><Segmented options={[{ value: '1', label: '1 Yıl' }, { value: '2', label: '2 Yıl' }, { value: '3', label: '3 Yıl' }, { value: '4', label: '4 Yıl' }]} value={String(years)} onChange={(v) => setYears(Number(v))} /></div>
            <div className="field"><span>Haftalık ücret teklifi</span><div className="wage-input"><input type="range" min={350} max={Math.max(demand * 1.8, 3000)} step={50} value={wage} onChange={(e) => { setWage(Number(e.target.value)); setResult(null); }} /><b className={wage >= demand * 0.97 ? 'good' : 'bad'}>{money(wage)}<small>/hf</small></b></div><div className="range-hints"><span>Oyuncunun tahmini talebi: {money(demand)}</span><span>{wage >= demand * 0.97 ? 'Oyuncu şartları kabul edebilir' : 'Teklif düşük — oyuncu reddedebilir'}</span></div></div>
          </div>
          <div className="offer-summary"><div><span>Bonservis</span><b>{isFree ? 'Ücretsiz' : money(fee)}</b></div><div><span>Haftalık maaş</span><b>{money(wage)}</b></div><div><span>Sözleşme</span><b>{type === 'loan' ? '1 sezon kiralık' : `${years} yıl`}</b></div><div><span>Kadro</span><b>{requiredRoster}{type === 'swap' ? '' : ' + 1'} oyuncu</b></div></div>
          {result && !result.ok && <div className="inline-result fail"><X size={16} /><span>{result.message}</span></div>}
          <div className="offer-form-actions"><button className="btn btn-ghost" onClick={onClose}>Vazgeç</button><button className="btn btn-primary btn-lg" onClick={submit}><ArrowLeftRight size={17} /> Teklifi Gönder</button></div>
        </div>
      )}
    </Modal>
  );
}
function stateCap(budget: number, a: number, b: number): number { return Math.max(budget, a, b); }

/* ================================================================== */
/* AKADEMİ                                                             */
/* ================================================================== */
export function AcademyScreen() {
  const g = useGame((s) => s.game)!;
  const { scoutAcademy, promoteAcademy, releaseAcademy, openPlayer, go } = useGame();
  const user = getUserTeam(g);
  const players = getAcademyPlayers(g);
  const level = g.facilities.academy;
  const cap = 3 + level * 2;
  const cost = 1800 + level * 600;
  const full = players.length >= cap;
  return (
    <div className="screen">
      <div className="screen-head">
        <div><span className="eyebrow">ALTYAPI & GELECEK</span><h1>Akademi</h1><p>Genç yetenekleri keşfet, geliştir ve A takıma kazandır. Kendi yetiştirdiğin oyuncular organizasyonun geleceği olabilir.</p></div>
        <div className="head-actions"><button className="btn btn-secondary" onClick={() => go('house')}><GraduationCap size={16} /> Tesisi Yükselt (Sv.{level})</button><button className="btn btn-primary" onClick={scoutAcademy} disabled={full}><Search size={16} /> Yeni Yetenek Tara · {money(cost)}</button></div>
      </div>
      <div className="stat-strip academy-strip">
        <div><span>Akademi Tesisi</span><b>Seviye {level} <small>/ 3</small></b><small>Gelişim +%{level * 12}</small></div>
        <div><span>Kontenjan</span><b>{players.length} / {cap}</b><small>{full ? 'Kontenjan dolu' : `${cap - players.length} boş yer`}</small></div>
        <div><span>Scout Ağı</span><b>{Math.round(scoutPower(g))}</b><small>Keşif kalitesini belirler</small></div>
        <div><span>Sezon Başı Seçme</span><b>+{1 + (level >= 2 ? 1 : 0)} oyuncu</b><small>Her yeni sezon otomatik gelir</small></div>
        <div><span>Akademi Gideri</span><b>{money(players.reduce((s, p) => s + p.salary, 0))}<small>/hf</small></b><small>+ tesis işletim {money(level * 250)}/hf</small></div>
      </div>
      <div className="academy-layout">
        <section className="card">
          <div className="card-head"><div><span className="eyebrow">GENÇ YETENEKLER</span><h3>Akademi Kadrosu</h3></div><span className="muted">Gelişim her gün antrenman planına göre ilerler</span></div>
          {players.length === 0 ? <EmptyState icon={<GraduationCap size={32} />} title="Akademide henüz oyuncu yok" text="Scout ekibine yeni yetenek taratabilir veya sezon başındaki otomatik seçmeleri bekleyebilirsin." /> : (
            <div className="academy-grid">{players.map((p) => {
              const ovr = overall(p); const gap = Math.max(0, p.potential - ovr);
              return (
                <div key={p.id} className="academy-card">
                  <div className="ac-top"><button className="ac-player-btn" onClick={() => openPlayer(p.id)}><Portrait player={p} team={user} size={66} /><div><b>{p.nickname}</b><span>{p.name}</span><div className="mc-tags"><span className="role-chip small">{ROLE_SHORT[p.role]}</span><span>{p.age} yaş</span></div></div></button><OvrBadge value={ovr} size="md" /></div>
                  <div className="ac-growth"><div><span>Mevcut</span><b>{Math.round(ovr)}</b></div><div className="ac-arrow">→</div><div><span>Potansiyel</span><b className="purple">{p.potential}</b></div><div><span>Kalan Gelişim</span><b>+{Math.round(gap)}</b></div></div>
                  <Bar value={(ovr / p.potential) * 100} color="#a78bfa" height={7} />
                  <div className="ac-info"><div><span>Form</span><b style={{ color: formColor(p.form) }}>{formLabel(p.form)}</b></div><div><span>Moral</span><b>{moraleLabel(p.morale)}</b></div><div><span>Yorgunluk</span><b>{Math.round(p.fatigue)}</b></div></div>
                  <div className="ac-actions"><button className="btn btn-primary btn-sm" onClick={() => promoteAcademy(p.id)} disabled={getMainPlayers(g, user.id).length >= 10}><ArrowUpRight size={15} /> A Takıma Yükselt</button><button className="btn btn-ghost btn-sm" title="Serbest bırak" onClick={() => releaseAcademy(p.id)}><Trash2 size={15} /></button></div>
                </div>
              );
            })}</div>
          )}
        </section>
        <aside className="academy-side">
          <div className="card side-card"><div className="card-head"><div><span className="eyebrow">NASIL ÇALIŞIR?</span><h3>Akademi Rehberi</h3></div></div>
            <div className="guide-steps">
              <div><span>1</span><div><b>Yetenek Tara</b><p>Scout ekibi genç bir oyuncu bulur. Potansiyeli yüksek ama ham olan bu oyuncular akademiye katılır.</p></div></div>
              <div><span>2</span><div><b>Her Gün Geliştir</b><p>Akademi oyuncuları antrenman planına göre gelişir. Akademi tesisi seviyesi gelişimi hızlandırır. Scrim ve draft çalışmaları akademide makro ağırlıklı uyarlanır.</p></div></div>
              <div><span>3</span><div><b>A Takıma Yükselt</b><p>Hazır olduğunda A takıma çıkar. Genç oyuncu minnettar olur, ilk beş için rekabete girer.</p></div></div>
              <div><span>4</span><div><b>Yıldıza Dönüştür</b><p>Doğru antrenman, forma şansı ve sabırla akademiden dünya yıldızı çıkarabilirsin.</p></div></div>
            </div>
          </div>
          <div className="card side-card"><div className="card-head"><div><span className="eyebrow">GELİŞİM İPUÇLARI</span><h3>Genç Oyuncu Avantajı</h3></div><Sparkles size={17} className="purple" /></div>
            <div className="tips-list"><div><TrendingUp size={15} /><span>18 yaş ve altı oyuncular antrenmandan en yüksek verimi alır (×1,4).</span></div><div><Heart size={15} /><span>Moral ve motivasyonu yüksek tutmak gelişim hızını artırır.</span></div><div><Swords size={15} /><span>A takıma erken çıkarmak yerine potansiyeline yaklaşmasını beklemek daha güvenli olabilir.</span></div><div><GraduationCap size={15} /><span>Akademi tesisi seviyesi hem keşif kalitesini hem gelişimi yükseltir.</span></div></div>
          </div>
        </aside>
      </div>
    </div>
  );
}
