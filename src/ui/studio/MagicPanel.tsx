/** Magic: make a beat, bass, chords or melody, roll again, or nudge what is there. */
import { useState } from 'react';
import { getState, useStore } from '../../store';
import { GENRES, surpriseMe, type Genre } from '../../music/generate';
import { transport } from '../../seq/transport';
import type { Project } from '../../types';
import { Button, Icon } from '../common';
import { generate, roleOf, ROLES, vary, type Dials, type Role } from './magic';
import { Slider } from './parts';
import { editWithToast } from './state';

const newSeed = () => 1 + Math.floor(Math.random() * 99999);
/* Remembered while the app is open. */
let kept = { genre: 'hiphop' as Genre, density: 0.5, complexity: 0.4, seed: newSeed(), pinned: false, amount: 0.3, match: true };

export default function MagicPanel({ onClose }: { onClose: () => void }) {
  const project = useStore((s) => s.project), trackId = useStore((s) => s.trackId), patternId = useStore((s) => s.patternId);
  const [st, setSt] = useState(kept), [roles, setRoles] = useState<Record<string, Role>>({});
  const put = (p: Partial<typeof kept>) => { kept = { ...st, ...p }; setSt(kept); };
  const genre = GENRES.find((g) => g.id === st.genre);
  const pattern = project.patterns.find((p) => p.id === patternId), track = project.tracks.find((t) => t.id === trackId);
  const role = (id: string): Role => { const t = project.tracks.find((x) => x.id === id); return roles[id] ?? (t && roleOf(t, project)) ?? 'melody'; };
  const makers = project.tracks.filter((t) => t.kind !== 'pads');
  /* A pinned number repeats the same idea; otherwise every press is a new roll. */
  const roll = (): Dials => { const seed = st.pinned ? st.seed : newSeed(); if (seed !== st.seed) put({ seed }); return { genre: st.genre, density: st.density, complexity: st.complexity, seed }; };
  const run = (ids: string[], text: string, whole: boolean) => {
    const d = roll();
    const apply = (p: Project) => {
      if (whole && st.match && genre) { p.bpm = genre.bpm; p.swing = genre.swing; const drums = p.tracks.find((t) => ids.includes(t.id) && t.kind === 'drum'); if (drums) drums.instrumentId = genre.kitId; }
      generate(p, patternId, ids.map((id) => ({ trackId: id, role: role(id) })), d);
    };
    editWithToast(apply, text, 'fun');
    if (!getState().playing) { getState().set({ songMode: false }); transport.play(); }
  };
  const mutateIt = (ids: string[], text: string) => { const d = roll(); editWithToast((p) => vary(p, patternId, ids, st.amount, d), text, 'fun'); };
  const has = (id: string) => !!pattern?.notes[id]?.length;
  const surprise = () => { const seed = roll().seed; editWithToast((p) => surpriseMe(p, seed, st.genre), 'A whole new jam. Press play!', 'fun'); };

  return (
    <aside className="st-magic" aria-label="Magic">
      <header><h2><Icon name="sparkle" size={20} />Magic</h2><Button icon variant="ghost" aria-label="Close Magic" onClick={onClose}><Icon name="close" size={18} /></Button></header>
      <div className="st-magic-body">
        <div className="st-genres" role="group" aria-label="Style">
          {GENRES.map((g) => <button type="button" key={g.id} aria-pressed={g.id === st.genre} onClick={() => put({ genre: g.id })}><span aria-hidden="true">{g.emoji}</span>{g.name}</button>)}
        </div>
        <Button variant="primary" className="st-big" disabled={!makers.length} onClick={() => run(makers.map((t) => t.id), 'Fresh ' + (genre?.name ?? 'groove') + ' made', true)}><Icon name="sparkle" size={19} />Make everything</Button>
        {genre && <label className="st-check"><input type="checkbox" checked={st.match} onChange={(e) => put({ match: e.target.checked })} />Use {genre.name} speed ({genre.bpm}) and drums</label>}
        <Slider label="How busy" value={st.density} onChange={(density) => put({ density })} ends={['Sparse', 'Packed']} />
        <Slider label="How fancy" value={st.complexity} onChange={(complexity) => put({ complexity })} ends={['Simple', 'Wild']} />
        <div className="st-seed">
          <span>Roll</span><span className="st-num">#{st.seed}</span>
          <Button small on={st.pinned} onClick={() => put({ pinned: !st.pinned })} title="Keep this number, so the same dials always make the same music">{st.pinned ? 'Kept' : 'Keep'}</Button>
        </div>
        <h3>One track at a time</h3>
        <ul className="st-makers">
          {makers.map((t) => (
            <li key={t.id} style={{ ['--c' as string]: t.color }} className={t.id === trackId ? 'sel' : ''}>
              <span aria-hidden="true">{t.emoji}</span><b>{t.name}</b>
              {t.kind === 'drum' ? <span className="sj-dim">Beat</span> : <select className="sj-input" aria-label={'What to make for ' + t.name} value={role(t.id)} onChange={(e) => setRoles({ ...roles, [t.id]: e.target.value as Role })}>{ROLES.filter((r) => r.id !== 'beat').map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>}
              <Button small aria-label={(has(t.id) ? 'New ' : 'Make ') + role(t.id) + ' for ' + t.name} onClick={() => { getState().set({ trackId: t.id }); run([t.id], 'New ' + role(t.id) + ' for ' + t.name, false); }}>{has(t.id) ? '🎲 Again' : 'Make'}</Button>
            </li>
          ))}
        </ul>
        <h3>Change it a little</h3>
        <Slider label="Amount" value={st.amount} min={0.05} onChange={(amount) => put({ amount })} />
        <div className="st-menu">
          <Button disabled={!track || !has(track.id)} onClick={() => track && mutateIt([track.id], track.name + ' varied')}>Vary {track?.name ?? 'track'}</Button>
          <Button disabled={!makers.some((t) => has(t.id))} onClick={() => mutateIt(makers.map((t) => t.id), 'Everything varied')}>Vary all</Button>
        </div>
        <h3>Start over</h3>
        <Button className="st-big" onClick={surprise}>🎁 Surprise me with a whole song</Button>
        <p className="sj-dim st-small">Replaces your tracks and patterns. You can undo it.</p>
      </div>
    </aside>
  );
}
