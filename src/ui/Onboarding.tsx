import { useEffect, useState } from 'react';
import {
  ArrowLeft, ArrowRight, Briefcase, Check, ChevronRight, CircleDollarSign, Crown, Gamepad2, Play, Plus, Shield,
  Sparkles, Swords, Trash2, Trophy, Users, Zap,
} from 'lucide-react';
import { useGame } from '../store';
import {
  COLOR_PRESETS, DIFFICULTY_SETTINGS, GAME_SUBTITLE, GAME_TITLE, KIT_STYLES, LEAGUE_NAME, TEAM_LOGO_NAMES,
  TRAINING_PROGRAMS, formatDate, money,
} from '../game/data';
import type { DIFFICULTY } from '../types';
import { KitPreview, Modal, TeamLogo } from './visuals';

function SaveSlots({ onClose }: { onClose?: () => void }) {
  const { saves, loadSlot, deleteSlot, refreshSaves } = useGame();
  useEffect(() => { refreshSaves(); }, [refreshSaves]);
  return (
    <Modal title="Kayıtlı Kariyerler" subtitle="3 manuel kayıt yuvası" onClose={onClose} size="md">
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
                    <span className="muted">{DIFFICULTY_SETTINGS[info.difficulty].label} · {new Date(info.savedAt).toLocaleString('tr-TR')}</span>
                  </div>
                  <button className="btn btn-primary btn-sm" onClick={() => { loadSlot(slot); onClose?.(); }}>Yükle</button>
                  <button className="icon-btn danger" onClick={() => deleteSlot(slot)} aria-label="Sil"><Trash2 size={16} /></button>
                </>
              ) : (
                <div className="save-info"><strong>Boş yuva</strong><span className="muted">Oyun içinden bu yuvaya kayıt yapabilirsin.</span></div>
              )}
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

export default function Onboarding() {
  const { newCareer, saves, loadSlot, refreshSaves, continueCareer, game } = useGame();
  const [step, setStep] = useState<'title' | 'difficulty' | 'identity' | 'confirm'>('title');
  const [showSaves, setShowSaves] = useState(false);
  const [hasAuto, setHasAuto] = useState(false);
  const [difficulty, setDifficulty] = useState<DIFFICULTY>('normal');
  const [name, setName] = useState('Nova Ascent');
  const [short, setShort] = useState('NVA');
  const [manager, setManager] = useState('');
  const [colors, setColors] = useState(COLOR_PRESETS[0]);
  const [logo, setLogo] = useState(0);
  const [kit, setKit] = useState(1);

  useEffect(() => {
    refreshSaves();
    try { setHasAuto(!!localStorage.getItem('rift-dynasty-autosave-v1')); } catch { setHasAuto(false); }
  }, [refreshSaves, game]);

  const diff = DIFFICULTY_SETTINGS[difficulty];
  const previewTeam = { colors: { primary: colors.primary, secondary: colors.secondary }, logo, short: short || 'NVA' };
  const canNext = name.trim().length >= 2 && short.trim().length >= 2;

  if (step === 'title') {
    return (
      <div className="title-screen">
        <div className="title-bg">
          <div className="title-orb orb-1" /><div className="title-orb orb-2" /><div className="title-grid" />
          <div className="float-card fc-1"><Trophy size={18} /><div><b>LEO 2027</b><span>18 haftalık maraton</span></div></div>
          <div className="float-card fc-2"><Swords size={18} /><div><b>Canlı Draft</b><span>Ban · Pick · Taktik</span></div></div>
          <div className="float-card fc-3"><Crown size={18} /><div><b>Worlds</b><span>Dünya şampiyonluğu</span></div></div>
          <div className="float-card fc-4"><Users size={18} /><div><b>Hafıza Sistemi</b><span>Her karar hatırlanır</span></div></div>
        </div>
        <div className="title-content">
          <div className="title-kicker"><span className="live-dot" /> LEAGUE OF LEGENDS ESPORTS MANAGER</div>
          <h1 className="title-logo">RIFT <span>DYNASTY</span></h1>
          <p className="title-sub">{GAME_SUBTITLE} · Kendi espor imparatorluğunu kur. Beş oyuncu, bir hayal, sayısız karar.</p>
          <div className="title-actions">
            <button className="btn btn-primary btn-xl" onClick={() => setStep('difficulty')}><Plus size={20} /> Yeni Kariyer Başlat</button>
            {hasAuto && <button className="btn btn-secondary btn-xl" onClick={continueCareer}><Play size={18} /> Devam Et</button>}
            <button className="btn btn-ghost btn-xl" onClick={() => setShowSaves(true)}><Briefcase size={18} /> Kayıtlı Kariyerler {saves.length > 0 && <span className="count">{saves.length}</span>}</button>
          </div>
          <div className="title-features">
            <div><Gamepad2 size={20} /><b>2D Kampanya</b><span>Sıfırdan gaming house, akademi, ekipman ve personel kur.</span></div>
            <div><Sparkles size={20} /><b>Yaşayan Dünya</b><span>Rakip kulüpler transfer yapar, koç değiştirir, kupa kazanır.</span></div>
            <div><Zap size={20} /><b>Hikâye Zincirleri</b><span>Bugünkü kararın aylar sonra başka bir olayı tetikler.</span></div>
            <div><Trophy size={20} /><b>Uluslararası Arena</b><span>Yerel ligden Worlds sahnesine uzanan kariyer.</span></div>
          </div>
          <div className="title-foot">Tüm veriler tarayıcında saklanır · Otomatik kayıt açık · 15 yönetim ekranı</div>
        </div>
        {showSaves && <SaveSlots onClose={() => setShowSaves(false)} />}
      </div>
    );
  }

  return (
    <div className="onboard">
      <div className="onboard-top">
        <button className="btn btn-ghost btn-sm" onClick={() => setStep(step === 'difficulty' ? 'title' : step === 'identity' ? 'difficulty' : 'identity')}><ArrowLeft size={16} /> Geri</button>
        <div className="onboard-steps">
          {['Zorluk', 'Kimlik', 'Onay'].map((label, i) => {
            const idx = ['difficulty', 'identity', 'confirm'].indexOf(step);
            return <div key={label} className={`ob-step ${idx === i ? 'active' : idx > i ? 'done' : ''}`}><span>{idx > i ? <Check size={13} /> : i + 1}</span>{label}</div>;
          })}
        </div>
        <div className="ob-brand"><span className="live-dot" /> RIFT DYNASTY</div>
      </div>

      {step === 'difficulty' && (
        <div className="ob-body">
          <div className="ob-heading"><span className="eyebrow">ADIM 1 / 3</span><h2>Organizasyonunun zorluk seviyesini seç</h2><p>Başlangıç bütçesi, kadro kalitesi, itibar ve rakiplerin gücü bu seçime göre belirlenir. Dilediğin gibi oyna; her seviyede aynı derinlikte bir dünya seni bekliyor.</p></div>
          <div className="diff-grid">
            {(Object.keys(DIFFICULTY_SETTINGS) as DIFFICULTY[]).map((key) => {
              const d = DIFFICULTY_SETTINGS[key];
              const rosterBase = 60 + d.rosterBonus;
              return (
                <button key={key} className={`diff-card ${difficulty === key ? 'selected' : ''}`} style={{ ['--accent' as string]: d.accent }} onClick={() => setDifficulty(key)}>
                  <div className="diff-top"><span className="diff-badge" style={{ background: d.accent + '22', color: d.accent }}>{d.label}</span>{difficulty === key && <span className="check-dot"><Check size={13} /></span>}</div>
                  <p className="diff-desc">{d.desc}</p>
                  <div className="diff-stats">
                    <div><CircleDollarSign size={15} /><span>Başlangıç bütçesi</span><b>{money(d.budget)}</b></div>
                    <div><Shield size={15} /><span>Organizasyon itibarı</span><b>{d.reputation}</b></div>
                    <div><Users size={15} /><span>İlk beş ortalaması</span><b>~{rosterBase}</b></div>
                    <div><Swords size={15} /><span>Rakip gücü</span><b>{d.aiMult < 1 ? 'Hafif düşük' : d.aiMult <= 1.01 ? 'Dengeli' : d.aiMult < 1.06 ? 'Yüksek' : 'Acımasız'}</b></div>
                    <div><Briefcase size={15} /><span>Sponsor geliri</span><b>×{d.sponsorMult}</b></div>
                    <div><Crown size={15} /><span>Yönetim sabrı</span><b>{'★'.repeat(d.boardPatience)}</b></div>
                  </div>
                </button>
              );
            })}
          </div>
          <div className="ob-actions"><div /><button className="btn btn-primary btn-lg" onClick={() => setStep('identity')}>Devam Et <ArrowRight size={18} /></button></div>
        </div>
      )}

      {step === 'identity' && (
        <div className="ob-body identity-layout">
          <div className="ob-heading"><span className="eyebrow">ADIM 2 / 3</span><h2>Organizasyonunun kimliğini yarat</h2><p>İsim, kısa kod, renkler, amblem ve forma tasarımı; tüm oyun boyunca ekranlarda, maçlarda ve tarihçede seninle birlikte görünecek.</p></div>
          <div className="identity-grid">
            <div className="id-form">
              <label className="field"><span>Takım adı</span><input value={name} maxLength={26} onChange={(e) => setName(e.target.value)} placeholder="Örn: Nova Ascent" /></label>
              <div className="field-row">
                <label className="field"><span>Kısa kod (2-4 harf)</span><input value={short} maxLength={4} onChange={(e) => setShort(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} placeholder="NVA" /></label>
                <label className="field"><span>Menajer adı</span><input value={manager} maxLength={24} onChange={(e) => setManager(e.target.value)} placeholder="Adın Soyadın" /></label>
              </div>
              <div className="field"><span>Renk paleti</span><div className="color-presets">{COLOR_PRESETS.map((c) => <button key={c.name} title={c.name} className={`preset ${colors.primary === c.primary && colors.secondary === c.secondary ? 'selected' : ''}`} onClick={() => setColors(c)} style={{ background: `linear-gradient(135deg, ${c.primary}, ${c.secondary})` }} />)}</div>
                <div className="custom-colors"><label><span>Ana renk</span><input type="color" value={colors.primary} onChange={(e) => setColors({ ...colors, primary: e.target.value, name: 'Özel' })} /></label><label><span>Vurgu rengi</span><input type="color" value={colors.secondary} onChange={(e) => setColors({ ...colors, secondary: e.target.value, name: 'Özel' })} /></label></div>
              </div>
              <div className="field"><span>Amblem</span><div className="logo-grid">{Array.from({ length: 10 }, (_, i) => <button key={i} title={TEAM_LOGO_NAMES[i]} className={`logo-opt ${logo === i ? 'selected' : ''}`} onClick={() => setLogo(i)}><TeamLogo team={{ colors: { primary: colors.primary, secondary: colors.secondary }, logo: i, short: short || 'RD' }} size={40} /></button>)}</div></div>
              <div className="field"><span>Forma tasarımı</span><div className="kit-grid">{KIT_STYLES.map((k, i) => <button key={k} className={`kit-opt ${kit === i ? 'selected' : ''}`} onClick={() => setKit(i)}><KitPreview colors={{ primary: colors.primary, secondary: colors.secondary }} kit={i} size={72} /><span>{k}</span></button>)}</div></div>
            </div>
            <div className="id-preview">
              <div className="id-card" style={{ background: `radial-gradient(120% 90% at 20% 0%, ${colors.primary}55, transparent 60%), linear-gradient(160deg, #111827, #070b14)` }}>
                <div className="id-card-top"><span className="eyebrow">KURULUŞ KARTI · SEZON 2027</span><span className="live-dot" /></div>
                <div className="id-center"><div className="id-logo"><TeamLogo team={previewTeam} size={112} glow /></div><div><h3>{name || 'Takım Adı'}</h3><div className="id-short" style={{ color: colors.primary }}>{short || 'NVA'} · {diff.label}</div></div></div>
                <div className="id-bottom"><KitPreview colors={{ primary: colors.primary, secondary: colors.secondary }} kit={kit} size={96} /><div className="id-meta"><div><span>Menajer</span><b>{manager.trim() || 'Sen'}</b></div><div><span>Lig</span><b>{LEAGUE_NAME}</b></div><div><span>İtibar</span><b>{diff.reputation} / 100</b></div><div><span>Bütçe</span><b>{money(diff.budget)}</b></div></div></div>
              </div>
              <p className="preview-note"><Sparkles size={14} /> Bu kimlik maç anlatımlarında, haberlerde ve kulüp tarihçesinde kullanılacak.</p>
            </div>
          </div>
          <div className="ob-actions"><button className="btn btn-ghost" onClick={() => setStep('difficulty')}><ArrowLeft size={16} /> Zorluk</button><button className="btn btn-primary btn-lg" disabled={!canNext} onClick={() => setStep('confirm')}>Son Kontrol <ArrowRight size={18} /></button></div>
        </div>
      )}

      {step === 'confirm' && (
        <div className="ob-body">
          <div className="ob-heading"><span className="eyebrow">ADIM 3 / 3</span><h2>Her şey hazır. Hikâye seni bekliyor.</h2><p>Küçük bir gaming house, mütevazı bir kadro ve büyük hedefler. İşte kariyerine başlarken seni bekleyen tablo:</p></div>
          <div className="confirm-grid">
            <div className="confirm-hero" style={{ background: `radial-gradient(100% 100% at 0% 0%, ${colors.primary}44, transparent 60%), linear-gradient(160deg, #111827, #080c15)` }}>
              <TeamLogo team={previewTeam} size={88} glow />
              <div><h3>{name || 'Takım Adı'}</h3><p>{manager.trim() || 'Menajer'} · {diff.label} zorluk · {LEAGUE_NAME}</p><div className="confirm-chips"><span>{money(diff.budget)} bütçe</span><span>{diff.reputation} itibar</span><span>7 A takım oyuncusu</span><span>2 akademi oyuncusu</span><span>3 personel</span></div></div>
            </div>
            <div className="confirm-list">
              <div><Check size={16} /><span><b>Hazır:</b> 5 başlangıç oyuncusu + 2 yedek, 1 baş antrenör, analist ve scout.</span></div>
              <div><Check size={16} /><span><b>Hazır:</b> 2 düşük seviyeli sponsor, 13 odalı gaming house, başlangıç ekipmanları.</span></div>
              <div><Check size={16} /><span><b>Hedef:</b> LEO 2027 normal sezonu, playofflar ve Dünya Şampiyonası.</span></div>
              <div><Check size={16} /><span><b>Özgürlük:</b> Transfer, antrenman, taktik, draft, tesis, sponsor ve daha fazlası sende.</span></div>
            </div>
            <div className="confirm-training">{TRAINING_PROGRAMS.slice(0, 4).map((t) => <div key={t.id} className="mini-prog" style={{ ['--c' as string]: t.color }}><span>{t.name}</span><small>{t.desc}</small></div>)}</div>
          </div>
          <div className="ob-actions"><button className="btn btn-ghost" onClick={() => setStep('identity')}><ArrowLeft size={16} /> Kimlik</button><button className="btn btn-primary btn-xl" onClick={() => newCareer({ teamName: name, teamShort: short, managerName: manager, difficulty, colors: { primary: colors.primary, secondary: colors.secondary }, logo, kit })}><Crown size={20} /> Kariyeri Başlat</button></div>
        </div>
      )}
      {showSaves && <SaveSlots onClose={() => setShowSaves(false)} />}
    </div>
  );
}
