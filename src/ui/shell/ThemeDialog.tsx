import { useEffect, useMemo, useState } from 'react';
import { toast } from '../../bus';
import { getState, useStore } from '../../store';
import type { Theme } from '../../types';
import { Button, Dialog, Icon, Segmented } from '../common';
import { applyTheme, currentTheme, FONTS, newCustomTheme, paintTheme, recolorPads, THEMES } from './themes';

function Card({ t, on, onPick }: { t: Theme; on: boolean; onPick: () => void }) {
  const v = t.vars;
  return (
    <button type="button" className="shell-theme" aria-pressed={on} data-theme-id={t.id} onClick={onPick}
      style={{ ['--b' as string]: v.bg, ['--s' as string]: v['surface-2'], ['--t' as string]: v.text, ['--a' as string]: v.accent, ['--r' as string]: v.radius, fontFamily: v['font-display'] }}>
      <span className="mini">{t.padPalette.map((c, i) => <i key={i} style={{ ['--c' as string]: c }} />)}</span>
      <b>{t.name}{on ? <Icon name="check" size={20} /> : <i />}</b>
    </button>
  );
}

export default function ThemeDialog() {
  const id = useStore((s) => s.settings.themeId), custom = useStore((s) => s.settings.customThemes);
  const [draft, setDraft] = useState<Theme | null>(null);
  const close = () => getState().set({ dialog: null });
  const pick = (t: Theme) => applyTheme(t.id);
  if (draft) return <Editor from={draft} onDone={() => setDraft(null)} onClose={close} />;
  const mine = custom.find((t) => t.id === id);
  const remove = () => {
    if (!mine) return;
    getState().setSettings({ customThemes: custom.filter((t) => t !== mine), themeId: 'cosmic' });
    toast('Deleted “' + mine.name + '”', 'info', { label: 'Undo', run: () => { const s = getState(); s.setSettings({ customThemes: [...s.settings.customThemes, mine], themeId: mine.id }); } });
  };
  return (
    <Dialog title="Themes" width={820} onClose={close}>
      <div className="shell-themes">{[...THEMES, ...custom].map((t) => <Card key={t.id} t={t} on={t.id === currentTheme().id} onPick={() => pick(t)} />)}</div>
      <div className="shell-theme-bar">
        <p>Your pads keep their own colours until you ask for new ones.</p>
        <Button onClick={() => { recolorPads(currentTheme()); toast('Pads repainted to match', 'success', { label: 'Undo', run: () => getState().undo() }); }}><Icon name="pads" />Match my pads</Button>
        <Button onClick={() => getState().set({ dialog: 'lights' })}><Icon name="midi" />Starrypad lights</Button>
        {mine && <><Button onClick={() => setDraft(mine)}><Icon name="edit" />Edit</Button><Button variant="danger" onClick={remove}><Icon name="trash" />Delete</Button></>}
        <Button variant="primary" onClick={() => setDraft({ ...currentTheme(), id: '', name: 'My theme' })}><Icon name="plus" />Make my own</Button>
      </div>
    </Dialog>
  );
}

const Swatch = ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) => <label className="shell-swatch"><input type="color" value={value} onChange={(e) => onChange(e.target.value)} />{label}</label>;

function Editor({ from, onDone, onClose }: { from: Theme; onDone: () => void; onClose: () => void }) {
  const [name, setName] = useState(from.name);
  const [bg, setBg] = useState(from.vars.bg), [accent, setAccent] = useState(from.vars.accent), [accent2, setAccent2] = useState(from.vars['accent-2']);
  const [radius, setRadius] = useState(parseInt(from.vars.radius, 10) || 0), [glow, setGlow] = useState(+from.vars.glow);
  const [font, setFont] = useState<keyof typeof FONTS>((Object.keys(FONTS) as (keyof typeof FONTS)[]).find((k) => FONTS[k] === from.vars['font-display']) ?? 'round');
  const [pads, setPads] = useState(from.padPalette), [viz, setViz] = useState(from.viz);
  const theme = useMemo(() => newCustomTheme({ name: name.trim() || 'My theme', bg, accent, accent2, radius, glow, font, pads, viz }, from.id || undefined), [name, bg, accent, accent2, radius, glow, font, pads, viz, from.id]);
  useEffect(() => paintTheme(theme), [theme]);
  useEffect(() => () => paintTheme(currentTheme()), []); // leaving without saving restores the real theme
  const put = (list: string[], i: number, c: string) => list.map((x, k) => (k === i ? c : x));
  const save = () => {
    const s = getState();
    s.setSettings({ customThemes: [...s.settings.customThemes.filter((t) => t.id !== theme.id), theme], themeId: theme.id });
    toast('Saved “' + theme.name + '”', 'success'); onDone();
  };
  return (
    <Dialog title="Theme editor" width={420} className="shell-edit-dialog" onClose={onClose}>
      <div className="shell-edit">
        <p className="sj-dim" style={{ margin: 0 }}>Watch the app change as you pick. Text colours adjust by themselves so everything stays readable.</p>
        <label className="sj-field"><span>Name</span><input className="sj-input" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} /></label>
        <div className="sj-field"><span>Main colours</span><div className="shell-swatches"><Swatch label="Background" value={bg} onChange={setBg} /><Swatch label="Buttons" value={accent} onChange={setAccent} /><Swatch label="Highlights" value={accent2} onChange={setAccent2} /></div></div>
        <div className="sj-field"><span>Pad colours</span><div className="shell-swatches">{pads.map((c, i) => <Swatch key={i} label={String(i + 1)} value={c} onChange={(v) => setPads(put(pads, i, v))} />)}</div></div>
        <div className="sj-field"><span>Visual colours</span><div className="shell-swatches">{viz.map((c, i) => <Swatch key={i} label={String(i + 1)} value={c} onChange={(v) => setViz(put(viz, i, v))} />)}</div></div>
        <div className="sj-field"><span>Lettering</span><div><Segmented label="Lettering" value={font} onChange={setFont} options={[{ value: 'round', label: 'Round' }, { value: 'plain', label: 'Plain' }, { value: 'slab', label: 'Slab' }, { value: 'mono', label: 'Console' }]} /></div></div>
        <div className="sj-row" style={{ gap: 26, flexWrap: 'wrap' }}>
          <label className="sj-field"><span>Corners</span><input type="range" min={0} max={26} value={radius} onChange={(e) => setRadius(+e.target.value)} /></label>
          <label className="sj-field"><span>Glow</span><input type="range" min={0} max={1} step={0.05} value={glow} onChange={(e) => setGlow(+e.target.value)} /></label>
        </div>
        <div className="sj-row shell-end"><Button variant="ghost" onClick={onDone}>Cancel</Button><Button variant="primary" onClick={save}>Save theme</Button></div>
      </div>
    </Dialog>
  );
}
