import { useMemo, useState, type ReactNode } from 'react';
import {
  Activity, Armchair, BarChart3, Brain, Briefcase, Check, ChevronRight, CircleDollarSign, ClipboardList, Coffee, Coins,
  Cpu, Dumbbell, Gamepad2, GraduationCap, HardDrive, Headphones, HeartPulse, Home, Info, Keyboard, Lock, Megaphone,
  Monitor, Mouse, Search, Shield, Sparkles, Star, Swords, Target, Trash2, TrendingDown, TrendingUp, UserPlus, Users,
  Video, Wallet, Wifi, Wrench, Zap,
} from 'lucide-react';
import { useGame } from '../store';
import {
  EQUIPMENT_KEYS, EQUIPMENT_META, FACILITY_META, INTENSITY_META, MAX_EQUIP_TIER, ROLE_LABEL, ROLE_SHORT, STAFF_ROLES,
  STAFF_ROLE_META, TACTIC_STYLES, TRAINING_PROGRAMS, formatShortDate, money,
} from '../game/data';
import {
  FACILITY_MAX_LEVEL, absDay, facilityUpgradeCost, getMainPlayers, getNextUserFixture, getRelation, getTeam, getUserTeam,
  overall, projectWeekly, tacticAdvantage, tacticTr, trainingEfficiency, getStaffQuality,
} from '../game/core';
import { startingSynergy } from '../game/match';
import type { EquipmentKey, FacilityKey, Intensity, Role, StaffRole } from '../types';
import { Bar, EmptyState, OvrBadge, ProgressRing, Sparkline, Tag, TeamLogo, attrcColor, formColor, moodColor } from './visuals';

const FACILITY_ICONS: Record<string, ReactNode> = {
  bed: <Home size={20} />, monitor: <Monitor size={20} />, swords: <Swords size={20} />, clipboard: <ClipboardList size={20} />,
  briefcase: <Briefcase size={20} />, utensils: <Coffee size={20} />, coffee: <Coffee size={20} />, sofa: <Armchair size={20} />,
  dumbbell: <Dumbbell size={20} />, gamepad: <Gamepad2 size={20} />, video: <Video size={20} />, brain: <Brain size={20} />,
  graduation: <GraduationCap size={20} />,
};
const EQUIP_ICONS: Record<string, ReactNode> = {
  cpu: <Cpu size={20} />, monitor: <Monitor size={20} />, keyboard: <Keyboard size={20} />, mouse: <Mouse size={20} />,
  headphones: <Headphones size={20} />, armchair: <Armchair size={20} />, wifi: <Wifi size={20} />, 'bar-chart': <BarChart3 size={20} />,
};
const STAFF_ICONS: Record<string, ReactNode> = {
  clipboard: <ClipboardList size={20} />, users: <Users size={20} />, 'bar-chart': <BarChart3 size={20} />, search: <Search size={20} />,
  brain: <Brain size={20} />, 'heart-pulse': <HeartPulse size={20} />, briefcase: <Briefcase size={20} />, coins: <Coins size={20} />, megaphone: <Megaphone size={20} />,
};

function ScreenHead({ eyebrow, title, text, children }: { eyebrow: string; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="screen-head">
      <div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{text}</p></div>
      {children && <div className="head-actions">{children}</div>}
    </div>
  );
}

/* ================================================================== */
/* TAKTİK & İLK BEŞ                                                    */
/* ================================================================== */
export function TacticsScreen() {
  const g = useGame((s) => s.game)!;
  const { setStyle, setStarter, openPlayer, go } = useGame();
  const user = getUserTeam(g);
  const main = getMainPlayers(g, user.id).filter((p) => !p.retired);
  const next = getNextUserFixture(g);
  const opponent = next ? getTeam(g, next.homeId === user.id ? next.awayId : next.homeId) : null;
  const advantage = opponent ? tacticAdvantage(user.style, opponent.style) : 0;
  const synergy = startingSynergy(g, user.id);

  return (
    <div className="screen">
      <ScreenHead eyebrow="TAKTİK ODASI" title="Taktik & İlk Beş" text="Oyun tarzını seç, rakip planına karşı üstünlük kur ve maç günü sahaya çıkacak ilk beşi belirle.">
        <button className="btn btn-secondary" onClick={() => go('training')}><Dumbbell size={16} /> Antrenman</button>
        <button className="btn btn-ghost" onClick={() => go('squad')}><Users size={16} /> Kadro</button>
      </ScreenHead>

      {opponent && next ? (
        <section className="card tact-next">
          <div className="card-head">
            <div><span className="eyebrow">SIRADAKİ RAKİP · {next.label} · {formatShortDate(next.day)}</span><h3>{opponent.name}</h3></div>
            <div className="tact-opp"><TeamLogo team={opponent} size={42} /><div><b>{tacticTr(opponent.style)}</b><span>{opponent.style}</span></div></div>
          </div>
          <div className="tact-compare">
            <div><span>Bizim tarz</span><b>{tacticTr(user.style)}</b></div>
            <div className={`tact-adv ${advantage > 0.005 ? 'good' : advantage < -0.005 ? 'bad' : 'neutral'}`}>
              {advantage > 0.005 ? <TrendingUp size={18} /> : advantage < -0.005 ? <TrendingDown size={18} /> : <Activity size={18} />}
              <b>{advantage >= 0 ? '+' : ''}{(advantage * 100).toFixed(1)}%</b><span>eşleşme avantajı</span>
            </div>
            <div className="right"><span>Rakip tarz</span><b>{tacticTr(opponent.style)}</b></div>
          </div>
          <div className="tact-notes">
            {advantage > 0.005 && <div className="notice good"><Check size={15} /> Seçili tarzın rakip planına karşı üstün. Bu avantaj maç gücüne yansır.</div>}
            {advantage < -0.005 && <div className="notice bad"><Info size={15} /> Bu tarz rakibe karşı zayıf kalıyor. Aşağıdan daha uygun bir plan seç.</div>}
            {Math.abs(advantage) <= 0.005 && <div className="notice"><Info size={15} /> Tarzlar denk görünüyor. Draft ve kadro formu belirleyici olacak.</div>}
          </div>
        </section>
      ) : (
        <div className="notice"><Info size={15} /> Şu an planlanmış bir maç yok. Yine de oyun tarzını ve dizilişini hazırlayabilirsin.</div>
      )}

      <div className="tact-layout">
        <section className="card">
          <div className="card-head"><div><span className="eyebrow">OYUN PLANI</span><h3>Oyun Tarzı</h3></div><span className="tag tag-info">{tacticTr(user.style)}</span></div>
          <div className="style-grid">
            {TACTIC_STYLES.map((s) => {
              const adv = opponent ? tacticAdvantage(s.id, opponent.style) : 0;
              return (
                <button key={s.id} className={`style-card ${user.style === s.id ? 'active' : ''}`} onClick={() => setStyle(s.id)}>
                  <div className="style-top"><b>{s.tr}</b>{user.style === s.id && <span className="check-dot"><Check size={12} /></span>}{opponent && Math.abs(adv) > 0.005 && <em className={adv > 0 ? 'good' : 'bad'}>{adv > 0 ? '+' : ''}{(adv * 100).toFixed(1)}%</em>}</div>
                  <span className="style-en">{s.name}</span>
                  <p>{s.desc}</p>
                  <div className="style-meta"><span><TrendingUp size={12} /> Güçlü: {s.counters}</span><span><TrendingDown size={12} /> Zayıf: {s.weakTo}</span></div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="card">
          <div className="card-head"><div><span className="eyebrow">İLK BEŞ</span><h3>Başlangıç Dizilişi</h3></div><Tag tone={synergy >= 62 ? 'good' : synergy >= 45 ? 'info' : 'bad'}>Uyum {synergy.toFixed(0)}</Tag></div>
          <div className="lineup-select">
            {(['TOP', 'JGL', 'MID', 'ADC', 'SUP'] as Role[]).map((role) => {
              const current = g.lineup[role] ? g.players[g.lineup[role] as string] : null;
              const options = main.filter((p) => p.role === role).sort((a, b) => overall(b) - overall(a));
              return (
                <div key={role} className="ls-row">
                  <div className="ls-role"><span className="role-chip">{ROLE_SHORT[role]}</span><small>{ROLE_LABEL[role]}</small></div>
                  <div className="ls-current">
                    {current ? (
                      <>
                        <button className="ls-player" onClick={() => openPlayer(current.id)}><b>{current.nickname}</b><span>{Math.round(current.age)} yaş · Form {Math.round(current.form)} · Moral {Math.round(current.morale)} · Yorg. {Math.round(current.fatigue)}</span></button>
                        <OvrBadge value={overall(current)} size="md" />
                      </>
                    ) : <span className="bad">Bu pozisyonda ilk beş oyuncusu yok!</span>}
                  </div>
                  <div className="ls-options">
                    {options.length === 0 && <span className="muted">Kadroda bu pozisyonda oyuncu yok.</span>}
                    {options.map((p) => (
                      <button key={p.id} className={`ls-opt ${g.lineup[role] === p.id ? 'active' : ''}`} disabled={p.injuryWeeks > 0} onClick={() => setStarter(role, p.id)} title={p.injuryWeeks > 0 ? 'Sakat oyuncu ilk beşe yazılamaz' : 'İlk beşe koy'}>
                        <span className="ls-opt-name">{p.nickname}</span>
                        {p.injuryWeeks > 0 && <Tag tone="bad">{p.injuryWeeks} hf sakat</Tag>}
                        {p.morale < 42 && p.injuryWeeks === 0 && <Tag tone="info">Mutsuz</Tag>}
                        <OvrBadge value={overall(p)} size="sm" />
                      </button>
                    ))}
                  </div>
                  {current && <div className="ls-rel"><span><Bar value={current.form} color={formColor(current.form)} height={4} /></span></div>}
                </div>
              );
            })}
          </div>
          <div className="table-note">Oyuncular yalnızca kendi doğal pozisyonlarında ilk beşe yazılır. Yorgun ya da mutsuz oyuncular maç performansını düşürür.</div>
        </section>
      </div>
    </div>
  );
}

/* ================================================================== */
/* ANTRENMAN                                                           */
/* ================================================================== */
export function TrainingScreen() {
  const g = useGame((s) => s.game)!;
  const { setProgram, setIntensity, setPlayerIntensity, openPlayer } = useGame();
  const user = getUserTeam(g);
  const main = getMainPlayers(g, user.id).filter((p) => !p.retired);
  const program = TRAINING_PROGRAMS.find((p) => p.id === g.training.program)!;
  const eff = trainingEfficiency(g);
  const report = g.lastTrainingReport;
  const ageFactorOk = main.length > 0 && main.every((p) => p.age < 40);

  return (
    <div className="screen">
      <ScreenHead eyebrow="PERFORMANS MERKEZİ" title="Antrenman" text="Programı, yoğunluğu ve oyuncu bazlı çalışmaları yönet. Yüksek yoğunluk hızlı gelişim sağlar ama yorgunluk ve sakatlık riskini artırır." />
      <div className="stat-strip">
        <div><span>Antrenman Verimliliği</span><b>×{eff.toFixed(2)}</b><small>Tesis, ekipman ve personel etkisi</small></div>
        <div><span>Aktif Program</span><b>{program.name}</b><small>{program.attrs.map((a) => a).length} yetenek gelişimi</small></div>
        <div><span>Ana Yoğunluk</span><b>{INTENSITY_META[g.training.intensity].label}</b><small>Gelişim ×{INTENSITY_META[g.training.intensity].gain.toFixed(2)}</small></div>
        <div><span>Ortalama Yorgunluk</span><b style={{ color: main.length && main.reduce((s, p) => s + p.fatigue, 0) / main.length > 60 ? '#fb7185' : '#38bdf8' }}>{main.length ? (main.reduce((s, p) => s + p.fatigue, 0) / main.length).toFixed(0) : 0}/100</b><small>{ageFactorOk ? 'Kadro takipte' : '-'}</small></div>
      </div>

      <div className="training-layout">
        <section className="card">
          <div className="card-head"><div><span className="eyebrow">PROGRAM</span><h3>Antrenman Programı</h3></div></div>
          <div className="program-grid">
            {TRAINING_PROGRAMS.map((p) => (
              <button key={p.id} className={`program-card ${g.training.program === p.id ? 'active' : ''}`} onClick={() => setProgram(p.id)} style={{ ['--pc' as string]: p.color }}>
                <div className="pc-top"><b>{p.name}</b>{g.training.program === p.id && <span className="check-dot"><Check size={12} /></span>}</div>
                <p>{p.desc}</p>
                <div className="pc-meta"><span>Yorgunluk ×{p.fatigue.toFixed(1)}</span><span>{p.attrs.length} yetenek</span></div>
              </button>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card-head"><div><span className="eyebrow">YOĞUNLUK</span><h3>Takım Yoğunluğu</h3></div></div>
          <div className="intensity-grid">
            {(Object.keys(INTENSITY_META) as Intensity[]).map((k) => (
              <button key={k} className={`intensity-card ${g.training.intensity === k ? 'active' : ''}`} onClick={() => setIntensity(k)}>
                <b>{INTENSITY_META[k].label}</b><span>{INTENSITY_META[k].desc}</span>
                <em>Gelişim ×{INTENSITY_META[k].gain.toFixed(2)} · Yorgunluk {INTENSITY_META[k].fatigue > 0 ? '+' : ''}{INTENSITY_META[k].fatigue}</em>
              </button>
            ))}
          </div>
          <div className="notice"><Info size={15} /> Maç günlerinde antrenman hafifletilir. Sakat oyuncular antrenman yapmaz ve dinlenir.</div>
        </section>

        <section className="card training-report">
          <div className="card-head"><div><span className="eyebrow">SON RAPOR</span><h3>Antrenman Geri Bildirimi</h3></div><span className="tag tag-info">{report.day ? formatShortDate(report.day) : 'Henüz yok'}</span></div>
          {report.day === 0 ? <EmptyState icon={<Dumbbell size={28} />} title="Henüz rapor yok" text="Gün ilerledikçe antrenman sonuçları burada listelenir." /> : (
            <>
              <ul className="report-lines">{report.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
              {report.gains.length > 0 && <div className="report-gains">{report.gains.map((x, i) => <div key={i}><Sparkles size={13} /> {x.text}</div>)}</div>}
            </>
          )}
        </section>

        <section className="card">
          <div className="card-head"><div><span className="eyebrow">BİREYSEL</span><h3>Oyuncu Bazlı Yoğunluk</h3></div><span className="muted">Varsayılan: takım yoğunluğu</span></div>
          <div className="player-intensity">
            {main.map((p) => {
              const cur = g.training.playerIntensity[p.id] ?? null;
              return (
                <div key={p.id} className="pi-row">
                  <button className="pi-name" onClick={() => openPlayer(p.id)}><span className="role-chip small">{ROLE_SHORT[p.role]}</span><b>{p.nickname}</b>{p.injuryWeeks > 0 && <Tag tone="bad">{p.injuryWeeks} hf sakat</Tag>}</button>
                  <div className="pi-state"><span>Yorgunluk</span><Bar value={p.fatigue} color={p.fatigue > 65 ? '#fb7185' : p.fatigue > 45 ? '#fbbf24' : '#34d399'} height={5} /><em>{Math.round(p.fatigue)}</em></div>
                  <div className="pi-select">
                    <button className={cur === null ? 'active' : ''} onClick={() => setPlayerIntensity(p.id, null)}>Takım</button>
                    {(Object.keys(INTENSITY_META) as Intensity[]).map((k) => (
                      <button key={k} className={cur === k ? 'active' : ''} onClick={() => setPlayerIntensity(p.id, k)}>{INTENSITY_META[k].label}</button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

/* ================================================================== */
/* OYUN EVİ (TESİSLER)                                                 */
/* ================================================================== */
export function HouseScreen() {
  const g = useGame((s) => s.game)!;
  const { upgradeFacilityAction, go } = useGame();
  const keys = Object.keys(FACILITY_META) as FacilityKey[];
  const totalLevel = keys.reduce((s, k) => s + g.facilities[k], 0);
  const maxLevel = FACILITY_MAX_LEVEL;

  return (
    <div className="screen">
      <ScreenHead eyebrow="GAMING HOUSE" title="Oyun Evi & Tesisler" text="Antrenman, dinlenme, sağlık ve içerik üretimi için tesisleri yükselt. Her seviye günlük hayata ve maç performansına doğrudan etki eder.">
        <button className="btn btn-secondary" onClick={() => go('equipment')}><Monitor size={16} /> Ekipmanlar</button>
        <button className="btn btn-ghost" onClick={() => go('finances')}><Wallet size={16} /> Finans</button>
      </ScreenHead>
      <div className="stat-strip">
        <div><span>Toplam Tesis Seviyesi</span><b>{totalLevel}/{keys.length * maxLevel}</b><small>{keys.length} alan</small></div>
        <div><span>Gelişmiş Alanlar</span><b>{keys.filter((k) => g.facilities[k] >= maxLevel).length}</b><small>Seviye {maxLevel} tamamlanan</small></div>
        <div><span>Kurulu Alanlar</span><b>{keys.filter((k) => g.facilities[k] > 0).length}</b><small>Aktif kullanımda</small></div>
        <div><span>Haftalık Tesis Bakımı</span><b>{money(totalLevel * 280)}</b><small>Finans ekibiyle azalır</small></div>
      </div>
      <div className="facility-grid">
        {keys.map((k) => {
          const meta = FACILITY_META[k];
          const lvl = g.facilities[k];
          const cost = facilityUpgradeCost(k, lvl);
          const maxed = lvl >= maxLevel;
          const canAfford = g.budget >= cost;
          return (
            <section key={k} className={`card facility-card ${lvl === 0 ? 'locked' : ''} ${maxed ? 'maxed' : ''}`}>
              <div className="fc-head">
                <span className="fc-icon">{FACILITY_ICONS[meta.icon] ?? <Home size={20} />}</span>
                <div><h3>{meta.name}</h3><p>{meta.desc}</p></div>
              </div>
              <div className="fc-levels">
                {Array.from({ length: maxLevel }, (_, i) => <span key={i} className={`fc-pip ${i < lvl ? 'on' : ''}`} />)}
                <em>{lvl === 0 ? 'Kurulu değil' : `Seviye ${lvl}`}</em>
              </div>
              <div className="fc-effects">
                {lvl > 0 && <div className="now"><Check size={13} /> Şu an: {meta.effect(lvl)}</div>}
                {!maxed && <div className="next"><ChevronRight size={13} /> Sonraki seviye: {meta.effect(lvl + 1)}</div>}
                {lvl === 0 && <div className="now muted">Kurulum sonrası: {meta.effect(1)}</div>}
              </div>
              <div className="fc-foot">
                {maxed ? <span className="tag tag-gold"><Star size={12} /> Tam seviye</span> : (
                  <>
                    <span className={`fc-cost ${canAfford ? '' : 'bad'}`}>{money(cost)}</span>
                    <button className="btn btn-primary btn-sm" disabled={!canAfford} onClick={() => upgradeFacilityAction(k)}>
                      {lvl === 0 ? <><Wrench size={14} /> Kur</> : <><TrendingUp size={14} /> Yükselt</>}
                    </button>
                  </>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

/* ================================================================== */
/* EKİPMAN                                                             */
/* ================================================================== */
export function EquipmentScreen() {
  const g = useGame((s) => s.game)!;
  const { upgradeEquipmentAction, go } = useGame();
  const keys = EQUIPMENT_KEYS;
  const avg = keys.reduce((s, k) => s + g.equipment[k], 0) / keys.length;

  return (
    <div className="screen">
      <ScreenHead eyebrow="DONANIM" title="Ekipmanlar" text="Oyuncuların çalışma ve oyun ekipmanlarını yükselt. Donanım; antrenman hızını, mekanik gelişimini ve oyuncu memnuniyetini etkiler.">
        <button className="btn btn-secondary" onClick={() => go('house')}><Home size={16} /> Tesisler</button>
        <button className="btn btn-ghost" onClick={() => go('finances')}><Wallet size={16} /> Finans</button>
      </ScreenHead>
      <div className="stat-strip">
        <div><span>Ortalama Ekipman Seviyesi</span><b>{avg.toFixed(1)}/{MAX_EQUIP_TIER}</b><small>{keys.length} ekipman kategorisi</small></div>
        <div><span>Tam Seviye Ekipman</span><b>{keys.filter((k) => g.equipment[k] >= MAX_EQUIP_TIER).length}/{keys.length}</b><small>Rakipsiz donanım</small></div>
        <div><span>Haftalık Ekipman Bakımı</span><b>{money(150 + keys.reduce((s, k) => s + g.equipment[k] * 70, 0))}</b><small>Bütçeden düşülür</small></div>
        <div><span>Toplam Donanım Değeri</span><b>{money(keys.reduce((s, k) => s + EQUIPMENT_META[k].costs.slice(0, g.equipment[k]).reduce((a, b) => a + b, 0), 0))}</b><small>Yatırım tutarı</small></div>
      </div>
      <div className="equipment-grid">
        {keys.map((k) => {
          const meta = EQUIPMENT_META[k];
          const tier = g.equipment[k];
          const maxed = tier >= MAX_EQUIP_TIER;
          const cost = maxed ? 0 : meta.costs[tier];
          const canAfford = g.budget >= cost;
          return (
            <section key={k} className={`card equip-card ${maxed ? 'maxed' : ''}`}>
              <div className="eq-top"><span className="eq-icon">{EQUIP_ICONS[meta.icon] ?? <HardDrive size={20} />}</span><div><h3>{meta.name}</h3><p>{meta.desc}</p></div></div>
              <div className="eq-tier"><div className="eq-pips">{[1, 2, 3, 4].map((n) => <span key={n} className={`eq-pip ${n <= tier ? 'on' : ''}`} />)}</div><em>Seviye {tier}/{MAX_EQUIP_TIER}</em></div>
              <div className="eq-effect">{tier > 0 ? <><Check size={13} /> {meta.effect(tier)}</> : <span className="muted">Henüz yatırım yapılmadı.</span>}</div>
              {!maxed && <div className="eq-next"><ChevronRight size={13} /> Sonraki: {meta.effect(tier + 1)}</div>}
              <div className="fc-foot">
                {maxed ? <span className="tag tag-gold"><Star size={12} /> En üst seviye</span> : (
                  <>
                    <span className={`fc-cost ${canAfford ? '' : 'bad'}`}>{money(cost)}</span>
                    <button className="btn btn-primary btn-sm" disabled={!canAfford} onClick={() => upgradeEquipmentAction(k as EquipmentKey)}><TrendingUp size={14} /> Yükselt</button>
                  </>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

/* ================================================================== */
/* PERSONEL                                                            */
/* ================================================================== */
export function StaffScreen() {
  const g = useGame((s) => s.game)!;
  const { hireStaffAction, fireStaffAction } = useGame();
  const [role, setRole] = useState<StaffRole>('HEAD_COACH');
  const meta = STAFF_ROLE_META[role];
  const current = g.staff.filter((s) => s.role === role);
  const candidates = g.staffMarket.filter((s) => s.role === role).sort((a, b) => b.quality - a.quality);
  const weeklyWages = g.staff.reduce((s, x) => s + x.salary, 0);

  return (
    <div className="screen">
      <ScreenHead eyebrow="DESTEK EKİBİ" title="Personel" text="Antrenörler, analistler, scoutlar ve destek personeli takımın performansını belirler. Her rolün etkisi farklıdır; bütçeni dengeli kullan." />
      <div className="stat-strip">
        <div><span>Aktif Personel</span><b>{g.staff.length} kişi</b><small>9 rolün {g.staff.length} tanesi dolu</small></div>
        <div><span>Haftalık Personel Gideri</span><b>{money(weeklyWages)}</b><small>Finans tablosunda maaşlar</small></div>
        <div><span>Baş Antrenör Kalitesi</span><b>{getStaffQuality(g, 'HEAD_COACH').toFixed(0)}</b><small>Antrenman ve maç gücü</small></div>
        <div><span>Analist Draft Katkısı</span><b>+%{(getStaffQuality(g, 'ANALYST') * 0.011).toFixed(1)}</b><small>Draft gücüne etki</small></div>
      </div>

      <div className="staff-layout">
        <aside className="card staff-roles">
          <div className="card-head"><div><span className="eyebrow">ROLLER</span><h3>Departmanlar</h3></div></div>
          <div className="role-list">
            {STAFF_ROLES.map((r) => {
              const m = STAFF_ROLE_META[r];
              const holder = g.staff.find((s) => s.role === r);
              return (
                <button key={r} className={`staff-role-btn ${role === r ? 'active' : ''}`} onClick={() => setRole(r)}>
                  <span className="sr-ico">{STAFF_ICONS[m.icon] ?? <Users size={18} />}</span>
                  <div><b>{m.name}</b><span>{holder ? `${holder.name} · Kalite ${holder.quality}` : 'Boş pozisyon'}</span></div>
                  {holder ? <span className="sr-q">{holder.quality}</span> : <em>Boş</em>}
                </button>
              );
            })}
          </div>
        </aside>

        <section className="card staff-main">
          <div className="card-head"><div><span className="eyebrow">{meta.name.toUpperCase()}</span><h3>{meta.name}</h3><p className="muted">{meta.desc} · <b>{meta.effect}</b></p></div></div>

          <h4 className="sub-title">Mevcut Personel</h4>
          {current.length === 0 ? <div className="notice"><Info size={15} /> Bu rolde kimse çalışmıyor. Aşağıdaki adaylardan birini işe al.</div> : (
            <div className="staff-current">
              {current.map((s) => (
                <div key={s.id} className="staff-card current">
                  <div className="sc-q"><ProgressRing value={s.quality} size={54} color={s.quality >= 75 ? '#34d399' : s.quality >= 55 ? '#38bdf8' : '#fbbf24'} /></div>
                  <div className="sc-info"><b>{s.name}</b><span>{s.age} yaş · Uzmanlık: {s.specialty}</span><div className="sc-meta"><Tag tone="info">{money(s.salary)}/hf</Tag><Tag>{meta.name}</Tag></div></div>
                  <button className="btn btn-danger btn-sm" onClick={() => fireStaffAction(s.id)}><Trash2 size={14} /> Görevden al</button>
                </div>
              ))}
            </div>
          )}

          <h4 className="sub-title">Aday Havuzu <span className="muted">({candidates.length} aday)</span></h4>
          {candidates.length === 0 ? <EmptyState icon={<Users size={26} />} title="Bu rolde aday yok" text="Havuz haftalık olarak yenilenir. Başka bir departmana göz atabilirsin." /> : (
            <div className="staff-grid">
              {candidates.map((s) => {
                const full = current.length >= 1;
                const canAfford = g.budget > s.salary * 4;
                return (
                  <div key={s.id} className="staff-card">
                    <div className="sc-q"><ProgressRing value={s.quality} size={48} color={s.quality >= 75 ? '#34d399' : s.quality >= 55 ? '#38bdf8' : '#fbbf24'} /></div>
                    <div className="sc-info"><b>{s.name}</b><span>{s.age} yaş · {s.specialty}</span><div className="sc-meta"><Tag>{money(s.salary)}/hf</Tag></div></div>
                    <button className="btn btn-primary btn-sm" disabled={full || !canAfford} onClick={() => hireStaffAction(s.id)} title={full ? 'Önce mevcut personeli görevden al' : !canAfford ? 'Bütçe yetersiz' : 'İşe al'}>
                      {full ? <><Lock size={13} /> Dolu</> : <><UserPlus size={14} /> İşe al</>}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          <div className="table-note">Her rolde en fazla 1 kişi görev yapar. Personel maaşları haftalık gider olarak bütçeden düşülür. Havuz her hafta yenilenir.</div>
        </section>
      </div>
    </div>
  );
}

/* ================================================================== */
/* SPONSORLAR                                                          */
/* ================================================================== */
export function SponsorsScreen() {
  const g = useGame((s) => s.game)!;
  const { acceptSponsor, declineSponsor } = useGame();
  const user = getUserTeam(g);
  const weekly = g.sponsors.reduce((s, x) => s + x.weekly, 0);
  const abs = absDay(g);
  const maxed = g.sponsors.length >= 4;

  return (
    <div className="screen">
      <ScreenHead eyebrow="İŞ ORTAKLIKLARI" title="Sponsorlar" text="Sponsor anlaşmaları kulübün en düzenli gelir kaynağıdır. İtibarın arttıkça daha büyük markalar teklif getirir; ofis ve menajer gelirleri yükseltir." />
      <div className="stat-strip">
        <div><span>Haftalık Sponsor Geliri</span><b>{money(weekly)}</b><small>{g.sponsors.length}/4 aktif anlaşma</small></div>
        <div><span>Kulüp İtibarı</span><b>{Math.round(user.reputation)}</b><small>Teklif kalitesini belirler</small></div>
        <div><span>Yönetici Ofisi</span><b>Seviye {g.facilities.office}</b><small>Gelir bonusu +%{g.facilities.office * 8}</small></div>
        <div><span>Menajer Kalitesi</span><b>{getStaffQuality(g, 'MANAGER').toFixed(0)}</b><small>Görüşme bonusu</small></div>
      </div>

      <section className="card">
        <div className="card-head"><div><span className="eyebrow">AKTİF ANLAŞMALAR</span><h3>Mevcut Sponsorlar</h3></div><Tag tone={maxed ? 'gold' : 'info'}>{g.sponsors.length}/4</Tag></div>
        {g.sponsors.length === 0 ? <EmptyState icon={<CircleDollarSign size={28} />} title="Henüz sponsor yok" text="Aşağıdaki tekliflerden birini kabul ederek düzenli gelir elde et." /> : (
          <div className="sponsor-grid">
            {g.sponsors.map((s) => {
              const remain = Math.max(0, s.untilDay - abs);
              return (
                <div key={s.id} className="sponsor-card active">
                  <div className="sp-top"><div><b>{s.name}</b><span>{s.type}</span></div><Tag tone="good">Aktif</Tag></div>
                  <p>{s.description}</p>
                  <div className="sp-money"><div><span>Haftalık</span><b>{money(s.weekly)}</b></div><div><span>Kalan süre</span><b>{remain} gün</b></div></div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="card">
        <div className="card-head"><div><span className="eyebrow">TEKLİFLER</span><h3>Masaya Gelen Teklifler</h3></div><span className="muted">{g.sponsorOffers.length} teklif</span></div>
        {g.sponsorOffers.length === 0 ? <EmptyState icon={<Briefcase size={28} />} title="Yeni teklif yok" text="İtibarın arttıkça ve sezon ilerledikçe yeni markalar kapını çalacak." /> : (
          <div className="sponsor-grid">
            {g.sponsorOffers.map((o) => (
              <div key={o.id} className="sponsor-card">
                <div className="sp-top"><div><b>{o.name}</b><span>{o.type}</span></div><Tag tone="purple">{o.seasons} sezon</Tag></div>
                <p>{o.description}</p>
                <div className="sp-money"><div><span>Haftalık</span><b>{money(o.weekly)}</b></div><div><span>İmza bonusu</span><b>{money(o.signingBonus)}</b></div><div><span>Toplam (tahmini)</span><b>{money(o.weekly * o.seasons * 22 + o.signingBonus)}</b></div></div>
                <div className="sp-actions">
                  <button className="btn btn-primary btn-sm" disabled={maxed} onClick={() => acceptSponsor(o.id)} title={maxed ? 'En fazla 4 sponsor anlaşması yapılabilir' : 'Kabul et'}>{maxed ? <><Lock size={13} /> Kontenjan dolu</> : <><Check size={14} /> Kabul et</>}</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => declineSponsor(o.id)}><Trash2 size={14} /> Reddet</button>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="table-note">Anlaşmalar sezon sonuna kadar sürer. Kabul edilen her sponsor haftalık gelirini anında artırır. En fazla 4 aktif anlaşma yapılabilir.</div>
      </section>
    </div>
  );
}

/* ================================================================== */
/* FİNANS                                                              */
/* ================================================================== */
const CATEGORY_TR: Record<string, string> = {
  income: 'Gelir', expense: 'Gider', transfer: 'Transfer', prize: 'Ödül', sponsor: 'Sponsor', salary: 'Maaş', facility: 'Tesis', equipment: 'Ekipman', academy: 'Akademi', signing: 'İmza', other: 'Diğer',
};
export function FinancesScreen() {
  const g = useGame((s) => s.game)!;
  const { go } = useGame();
  const [filter, setFilter] = useState<'all' | 'income' | 'expense'>('all');
  const p = useMemo(() => projectWeekly(g), [g]);
  const ledger = g.ledger.filter((e) => filter === 'all' ? true : filter === 'income' ? e.amount > 0 : e.amount < 0).slice(0, 60);
  const curve = useMemo(() => {
    const entries = [...g.ledger].slice(0, 60).reverse();
    let bal = g.budget;
    for (const e of entries) bal -= e.amount;
    const pts = [bal];
    for (const e of entries) { bal += e.amount; pts.push(bal); }
    if (pts.length < 2) pts.unshift(g.budget);
    return pts;
  }, [g.ledger, g.budget]);
  const seasonIncome = g.ledger.filter((e) => e.amount > 0).reduce((s, e) => s + e.amount, 0);
  const seasonExpense = g.ledger.filter((e) => e.amount < 0).reduce((s, e) => s + e.amount, 0);

  return (
    <div className="screen">
      <ScreenHead eyebrow="KULÜP MUHASEBESİ" title="Finans" text="Gelir ve gider kalemlerini, haftalık bütçe projeksiyonunu ve tüm finansal hareketleri incele. Bütçe negatife düşerse yönetim baskı yapar.">
        <button className="btn btn-secondary" onClick={() => go('sponsors')}><CircleDollarSign size={16} /> Sponsorlar</button>
        <button className="btn btn-ghost" onClick={() => go('transfers')}><Users size={16} /> Transferler</button>
      </ScreenHead>
      <div className="stat-strip">
        <div><span>Mevcut Bütçe</span><b className={g.budget < 0 ? 'bad' : ''}>{money(g.budget)}</b><small>Kullanılabilir nakit</small></div>
        <div><span>Haftalık Net</span><b className={p && p.net < 0 ? 'bad' : 'good'}>{p ? `${p.net >= 0 ? '+' : ''}${money(p.net)}` : '…'}</b><small>Gelir − gider projeksiyonu</small></div>
        <div><span>Sezon Geliri</span><b className="good">{money(seasonIncome)}</b><small>Kaydedilen tüm gelirler</small></div>
        <div><span>Sezon Gideri</span><b className="bad">{money(seasonExpense)}</b><small>Kaydedilen tüm giderler</small></div>
      </div>

      <div className="finance-layout">
        <section className="card finance-chart">
          <div className="card-head"><div><span className="eyebrow">NAKİT AKIŞI</span><h3>Bütçe Eğilimi</h3></div><span className="tag tag-info">Son {Math.max(0, g.ledger.length)} hareket</span></div>
          <Sparkline points={curve} color={g.budget < 0 ? '#fb7185' : '#38bdf8'} height={120} />
          <div className="fin-split">
            <div><span className="dot income" /> Haftalık gelir <b>{p ? money(p.totalIncome) : '…'}</b></div>
            <div><span className="dot expense" /> Haftalık gider <b>{p ? money(p.totalExpense) : '…'}</b></div>
          </div>
          {g.budget < 0 && <div className="notice bad"><Info size={15} /> Bütçe negatif! Yönetim ek gelir veya gider kesintisi bekliyor. Sponsor gelirlerini ve maaş yükünü gözden geçir.</div>}
        </section>

        <section className="card finance-projection">
          <div className="card-head"><div><span className="eyebrow">HAFTALIK PROJEKSİYON</span><h3>Gelir & Gider Kalemleri</h3></div></div>
          {!p ? <div className="muted">Hesaplanıyor…</div> : (
            <div className="proj-cols">
              <div className="proj-col income">
                <h4><TrendingUp size={15} /> Gelirler <b>{money(p.totalIncome)}</b></h4>
                {p.income.map((x) => <div key={x.label} className="proj-row"><span>{x.label}</span><b>{money(x.amount)}</b></div>)}
                {p.income.length === 0 && <span className="muted">Gelir kalemi yok</span>}
              </div>
              <div className="proj-col expense">
                <h4><TrendingDown size={15} /> Giderler <b>{money(p.totalExpense)}</b></h4>
                {p.expense.map((x) => <div key={x.label} className="proj-row"><span>{x.label}</span><b>{money(x.amount)}</b></div>)}
                {p.expense.length === 0 && <span className="muted">Gider kalemi yok</span>}
              </div>
            </div>
          )}
          <div className="table-note">Her hafta (7. gün) gelir ve giderler bütçeye işlenir. Transfer teklifleri, primler ve ödüller ayrıca kaydedilir.</div>
        </section>
      </div>

      <section className="card">
        <div className="card-head">
          <div><span className="eyebrow">DEFTER</span><h3>Finansal Hareketler</h3></div>
          <div className="tabs small">
            <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>Tümü</button>
            <button className={filter === 'income' ? 'active' : ''} onClick={() => setFilter('income')}>Gelirler</button>
            <button className={filter === 'expense' ? 'active' : ''} onClick={() => setFilter('expense')}>Giderler</button>
          </div>
        </div>
        {ledger.length === 0 ? <EmptyState icon={<Wallet size={28} />} title="Kayıt yok" text="Bu filtre için henüz finansal hareket bulunmuyor." /> : (
          <div className="ledger-table">
            <div className="lt-row lt-head"><span>Tarih</span><span>Açıklama</span><span>Kategori</span><span>Tutar</span></div>
            {ledger.map((e) => (
              <div key={e.id} className="lt-row">
                <span>{formatShortDate(e.day)}</span>
                <span className="lt-label">{e.label}</span>
                <span><Tag>{CATEGORY_TR[e.category] ?? e.category}</Tag></span>
                <span className={`lt-amount ${e.amount >= 0 ? 'good' : 'bad'}`}>{e.amount >= 0 ? '+' : ''}{money(e.amount)}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

