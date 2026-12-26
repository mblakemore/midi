/** Song timeline: patterns in order, with a picture of what every track does. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { uid } from '../../defaults';
import { transport } from '../../seq/transport';
import { getState, useStore } from '../../store';
import { TICKS_PER_BAR, type SongSlot } from '../../types';
import { Button, Icon, Segmented, useFrame } from '../common';
import { clamp } from './notes';
import { NotePreview, useSize } from './parts';
import { addPattern } from './PatternTabs';
import { useStudio } from './state';

const time = (s: number) => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');

export default function SongArranger({ narrow }: { narrow: boolean }) {
  const project = useStore((s) => s.project), songMode = useStore((s) => s.songMode), playing = useStore((s) => s.playing), set = useStore((s) => s.set);
  const { slotId, set: setStudio } = useStudio();
  const { song, patterns, tracks } = project;
  const box = useRef<HTMLDivElement>(null), line = useRef<HTMLDivElement>(null), { w } = useSize(box);
  const label = narrow ? 52 : 140;
  const slots = useMemo(() => {
    let at = 0;
    return song.flatMap((slot, index) => {
      const pattern = patterns.find((p) => p.id === slot.patternId); if (!pattern) return [];
      const bars = pattern.bars * slot.repeats, start = at; at += bars;
      return [{ slot, index, pattern, bars, start }];
    });
  }, [song, patterns]);
  const total = slots.reduce((n, s) => n + s.bars, 0), ppb = clamp((w - label - 90) / Math.max(1, total), narrow ? 40 : 46, 150);
  const chosen = slots.find((s) => s.slot.id === slotId);
  const edit = (fn: (song: SongSlot[]) => void, key?: string) => getState().edit((p) => fn(p.song), { key });

  const add = (patternId: string, last = false) => {
    const slot = { id: uid('slot'), patternId, repeats: 1 };
    edit((s) => { s.splice(chosen && !last ? chosen.index + 1 : s.length, 0, slot); });
    setStudio({ slotId: slot.id });
    if (!playing) set({ songMode: true });
  };
  const repeats = (by: number) => chosen && edit((s) => { s[chosen.index].repeats = clamp(chosen.slot.repeats + by, 1, 16); });
  const moveTo = (from: number, to: number) => edit((s) => { const [x] = s.splice(from, 1); s.splice(to > from ? to - 1 : to, 0, x); });
  const copy = () => { if (!chosen) return; const slot = { ...chosen.slot, id: uid('slot') }; edit((s) => { s.splice(chosen.index + 1, 0, slot); }); setStudio({ slotId: slot.id }); };
  const remove = () => { if (!chosen) return; const next = slots[slots.indexOf(chosen) + 1] ?? slots[slots.indexOf(chosen) - 1]; edit((s) => { s.splice(chosen.index, 1); }); setStudio({ slotId: next?.slot.id ?? null }); };
  const open = (patternId: string) => { set({ patternId }); setStudio({ mode: 'make' }); };

  /* ---- drag to reorder ---- */
  const drag = useRef<{ index: number; x: number; to: number; live: boolean } | null>(null);
  const [drop, setDrop] = useState<{ index: number; to: number } | null>(null);
  const dropAt = (clientX: number) => {
    const b = box.current; if (!b) return 0;
    const bar = (clientX - b.getBoundingClientRect().left + b.scrollLeft - label) / ppb;
    return slots.find((s) => bar < s.start + s.bars / 2)?.index ?? song.length;
  };
  const down = (e: React.PointerEvent, index: number, id: string) => {
    if (e.button !== 0) return;
    if (id !== slotId) { setStudio({ slotId: id }); if (e.pointerType === 'touch') return; }
    e.currentTarget.setPointerCapture(e.pointerId); drag.current = { index, x: e.clientX, to: index, live: false };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    if (!d.live && Math.abs(e.clientX - d.x) < 6) return;
    const b = box.current, r = b?.getBoundingClientRect();
    if (b && r) { if (e.clientX > r.right - 30) b.scrollLeft += 14; else if (e.clientX < r.left + label + 30) b.scrollLeft -= 14; }
    d.live = true; d.to = dropAt(e.clientX); setDrop({ index: d.index, to: d.to });
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current; drag.current = null; setDrop(null);
    if (d?.live && e.type === 'pointerup' && d.to !== d.index && d.to !== d.index + 1) moveTo(d.index, d.to);
  };

  /* ---- playhead ---- */
  useEffect(() => { if (!playing && line.current) line.current.style.opacity = '0'; }, [playing]);
  useFrame(() => {
    const p = transport.position(), el = line.current, b = box.current, s = slots.find((x) => x.index === p.songIndex);
    if (!el || !b) return;
    const here = p.playing && getState().songMode && s?.pattern.id === p.patternId;
    el.style.opacity = here ? '1' : '0';
    if (!here || !s) return;
    const repeat = (p.repeat ?? 0) % s.slot.repeats, x = (s.start + repeat * s.pattern.bars + p.tick / TICKS_PER_BAR) * ppb;
    el.style.transform = 'translateX(' + x + 'px)';
    if (useStudio.getState().follow && !drag.current && b.scrollWidth > b.clientWidth + 2 && (x < b.scrollLeft || x > b.scrollLeft + b.clientWidth - label - 20)) b.scrollLeft = x - 40;
  }, playing);

  const dropX = drop ? (slots.find((s) => s.index === drop.to)?.start ?? total) * ppb : 0;
  return (
    <div className="st-arr">
      <div className="st-arr-top">
        <div className="st-arr-add"><span className="sj-dim">{chosen ? 'Add after the selected part' : 'Add to the song'}</span>
          <div className="st-chips">
            {patterns.map((p) => <button type="button" key={p.id} className="st-patchip" style={{ ['--c' as string]: p.color }} onClick={() => add(p.id)} aria-label={'Add ' + p.name + ' to the song'}><Icon name="plus" size={15} />{p.name}</button>)}
            <Button variant="ghost" onClick={() => { addPattern(); setStudio({ mode: 'make' }); }}>New pattern…</Button>
          </div>
        </div>
        <div className="st-arr-mode">
          <Segmented label="What Play does" value={songMode ? 'song' : 'loop'} options={[{ value: 'loop', label: 'Loop pattern' }, { value: 'song', label: 'Play song' }]} onChange={(v) => set({ songMode: v === 'song' })} />
          <span className="st-num sj-dim">{total} {total === 1 ? 'bar' : 'bars'}, {time((total * 240) / project.bpm)}</span>
        </div>
      </div>
      {slots.length ? (
        <div ref={box} className="st-arr-box" onClick={(e) => { if (!(e.target as Element).closest('.st-slot,button')) setStudio({ slotId: null }); }}>
          <div className="st-arr-in" style={{ ['--label' as string]: label + 'px', width: label + total * ppb + 90 }}>
            <div className="st-arr-ruler"><span className="st-arr-side" />
              {Array.from({ length: total }, (_, i) => <span key={i} style={{ width: ppb }}>{ppb > 34 || i % 4 === 0 ? i + 1 : ''}</span>)}</div>
            <div className="st-arr-slots"><span className="st-arr-side" />
              {slots.map(({ slot, pattern, bars, index }) => (
                <button type="button" key={slot.id} className={'st-slot' + (slot.id === slotId ? ' sel' : '') + (drop?.index === index ? ' moving' : '')} style={{ width: bars * ppb, ['--c' as string]: pattern.color }} aria-pressed={slot.id === slotId}
                  aria-label={'Part ' + (index + 1) + ': ' + pattern.name + ', ' + (slot.repeats === 1 ? 'once' : slot.repeats + ' times')} title={pattern.name}
                  onPointerDown={(e) => down(e, index, slot.id)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={(e) => { if (e.detail === 0) setStudio({ slotId: slot.id }); }} onDoubleClick={() => open(pattern.id)}
                  onKeyDown={(e) => { if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (slot.id === slotId) remove(); } }}>
                  <span>{pattern.name}</span>{slot.repeats > 1 && <b>×{slot.repeats}</b>}
                </button>
              ))}
              <button type="button" className="st-arr-plus" aria-label="Add the current pattern to the end" title="Add the current pattern" onClick={() => { setStudio({ slotId: null }); add(getState().patternId, true); }}><Icon name="plus" size={18} /></button>
              {drop && <i className="st-arr-drop" style={{ transform: 'translateX(' + dropX + 'px)' }} />}
            </div>
            {tracks.map((t) => (
              <div className={'st-arr-lane' + (t.mute ? ' muted' : '')} key={t.id}>
                <span className="st-arr-side" style={{ ['--c' as string]: t.color }}><span aria-hidden="true">{t.emoji}</span>{!narrow && <span>{t.name}</span>}</span>
                {slots.map(({ slot, pattern, bars }) => (
                  <span key={slot.id} className={'st-arr-clip' + (slot.id === slotId ? ' sel' : '')} style={{ width: bars * ppb, ['--c' as string]: t.color }}>
                    {pattern.notes[t.id]?.length ? Array.from({ length: slot.repeats }, (_, i) => <span key={i} className={'st-arr-rep' + (i ? ' again' : '')}><NotePreview notes={pattern.notes[t.id]} pattern={pattern} color={t.color} drum={t.kind === 'drum'} /></span>) : null}
                  </span>
                ))}
              </div>
            ))}
            <div ref={line} className="st-playline" />
          </div>
        </div>
      ) : (
        <div className="st-blank"><span className="st-blank-art" aria-hidden="true">🧱</span><strong>Your song is empty</strong><p>Tap a pattern above to add it. Stack a few to build an intro, a verse and a big finish.</p></div>
      )}
      {chosen && (
        <div className="st-arr-edit" role="toolbar" aria-label="Selected part" style={{ ['--c' as string]: chosen.pattern.color }}>
          <strong>{chosen.pattern.name}</strong>
          <div className="st-group"><Button icon aria-label="Fewer repeats" disabled={chosen.slot.repeats <= 1} onClick={() => repeats(-1)}><Icon name="minus" size={17} /></Button><span className="st-num">plays {chosen.slot.repeats}×</span><Button icon aria-label="More repeats" disabled={chosen.slot.repeats >= 16} onClick={() => repeats(1)}><Icon name="plus" size={17} /></Button></div>
          <div className="st-group"><Button icon aria-label="Move earlier" disabled={chosen.index === 0} onClick={() => moveTo(chosen.index, chosen.index - 1)}><Icon name="left" size={18} /></Button><Button icon aria-label="Move later" disabled={chosen.index === song.length - 1} onClick={() => moveTo(chosen.index, chosen.index + 2)}><Icon name="right" size={18} /></Button></div>
          <Button onClick={copy}>Duplicate</Button><Button onClick={() => open(chosen.pattern.id)}>Edit notes</Button><Button variant="danger" onClick={remove}>Remove</Button>
        </div>
      )}
    </div>
  );
}
