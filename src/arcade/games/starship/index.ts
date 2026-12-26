/** Starship Meridian: joins rules, music, picture and pads. The ship is a chord of four live tones, and damage pulls it out of tune. */
import * as THREE from 'three';
import { clamp, damp } from '../../kit/draw';
import type { CreateGame, PadHit, PadLook, AxisSpec } from '../../types';
import { Checklist, Chord, Clamps, Dock, type Ev, Field, Giant, Mission, type MissionId, NOTES, Repair, Shield, Staging, Throttle, Tunnel } from './logic';
import { COLUMN, Glass, SYSTEMS } from './hud';
import { FIRST, Scene, type SectorId } from './scene';
import { missionSong, type PartId, soundsOf } from './songs';

const FX = ['fx:impact', 'fx:laser', 'fx:laser-big', 'fx:explosion', 'fx:force-field', 'fx:power-up', 'fx:power-down', 'fx:hit', 'fx:warp', 'fx:one-up', 'fx:buzzer', 'fx:crowd-cheer', 'fx:vinyl-stop', 'fx:glass', 'fx:zip', 'synth:glockenspiel', 'synth:kalimba', 'synth:vibraphone', 'synth:sub-bass', 'kit:industrial'];
const EMOJI = ['⚡', '⛽', '🧭', '❄️', '💨', '📡', '🗺️', '🚪'], BLUE = '#4d8dff', GOLD = '#ffb347', GREEN = '#3ddc97';
/** The healthy ship: C, G, C, E flat. Each voice goes its own way when she is hurt. */
const VOICES = [48, 55, 60, 63], BEND = [-55, 45, -80, 95], hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
const ROUTE: SectorId[] = ['ice', 'belt', 'port'];
const PARTS: PartId[] = ['drums', 'bass', 'pad', 'pulse', 'lead', 'spark'];

const createGame: CreateGame = async (host) => {
  const id = host.level as MissionId, mission = new Mission(id, host.difficulty, host.rng), scene = new Scene(host, mission, host.rng); scene.goTo(FIRST[id]);
  const glass = new Glass(host, mission, scene), song = missionSong(id), home = missionSong('home');
  await host.audio.preload([...new Set([...soundsOf(song), ...soundsOf(home), ...FX])]);
  const ship = VOICES.map((n, i) => host.audio.tone({ wave: i ? 'triangle' : 'sawtooth', freq: hz(n), gain: 0, cutoff: 420, pan: (i - 1.5) * 0.3 }));
  const engine = host.audio.tone({ wave: 'sawtooth', freq: 65, gain: 0, cutoff: 500, detune: 7 }), guide = host.audio.tone({ wave: 'triangle', freq: 65, gain: 0, cutoff: 1500 }), wind = host.audio.tone({ wave: 'noise', gain: 0, cutoff: 500 });
  let started = false, ended = -1, sent = false, tick = 0, clock = 0, beat = 0, hint = '', warps = 0, fire = 0, climb = 0, intro = 0, lastFire = -1, axesKey = '', runText = '', runUntil = -1, pristine = true, byBook = 0;
  const levels: Record<PartId, number> = { drums: 1, bass: 1, pad: 1, pulse: 1, lead: 1, spark: 1 }, where = new Map<number, THREE.Vector3>(), P3 = new THREE.Vector3();
  const note = (pad: number, sound: string, gain = 0.4, octave = 12, time?: number) => { host.audio.play(sound, { note: NOTES[pad] + octave, gain, duration: 0.5, reverb: 0.25, time }); };
  const later = (list: number[], gap: number, fn: (p: number, i: number) => void) => { list.forEach((p, i) => { const st = mission.stage; host.after(0.02 + i * gap, () => { if (mission.stage === st && !mission.over) fn(p, i); }); }); };

  const pads = () => {
    const s = mission.stage, looks: Record<number, PadLook> = {}, tone = (p: number, sound: string, octave = 12) => ({ type: 'sound', instrumentId: sound, note: NOTES[p] + octave }) as PadLook['sound'];
    if (s instanceof Checklist) for (let i = 0; i < 8; i++) { const on = s.on.includes(i), help = s.help && i === s.next; looks[i] = { label: SYSTEMS[i], emoji: EMOJI[i], color: on ? GREEN : help ? GOLD : BLUE, glow: help, sound: tone(i, 'synth:vibraphone'), volume: 0.6 }; }
    else if (s instanceof Repair) for (let i = 0; i < 8; i++) looks[i] = { label: SYSTEMS[i], emoji: EMOJI[i], color: s.turn === 'you' ? GOLD : BLUE, glow: i === s.help, off: s.turn !== 'you', sound: tone(i, 'synth:vibraphone'), volume: 0.6 };
    else if (s instanceof Staging) for (let i = 8; i < 12; i++) looks[i] = { label: 'Drop', emoji: '💥', color: GOLD, glow: s.next > 0 && s.left(beat) < 3.2, sound: { type: 'sound', instrumentId: 'kit:industrial', note: 36 }, volume: 0.8 };
    else if (s instanceof Field) { const aim = new Set(s.rocks.filter((r) => r.kind === 'rock').map((r) => s.cell(r))); for (let i = 0; i < 16; i++) looks[i] = { label: 'Fire', color: aim.has(i) ? GOLD : BLUE, glow: aim.has(i), sound: { type: 'sound', instrumentId: 'fx:laser' }, volume: 0.32 }; }
    else if (s instanceof Giant) for (let i = 0; i < 16; i++) looks[i] = { label: 'Hit', color: s.turn === 'you' ? GOLD : BLUE, glow: i === s.help, off: s.turn !== 'you', sound: tone(i, 'synth:kalimba'), volume: 0.7 };
    else if (s instanceof Chord) for (let i = 0; i < 16; i++) { const on = s.locked.includes(i); looks[i] = { label: on ? 'Yes' : i < 4 ? 'Low' : i > 11 ? 'High' : 'Note', color: on ? GREEN : i === s.help ? GOLD : ['#3d6bff', '#4d8dff', '#6fb0ff', '#9ad0ff'][Math.floor(i / 4)], glow: i === s.help, sound: tone(i, 'synth:vibraphone', 0), volume: 0.7 }; }
    else if (s instanceof Clamps) for (let i = 0; i < 4; i++) looks[i] = { label: 'Clamp ' + (i + 1), emoji: '🔩', color: i < s.n ? GREEN : i === s.n ? GOLD : BLUE, glow: i === s.n && s.next > 0, sound: { type: 'sound', instrumentId: 'kit:industrial', note: 38 }, volume: 0.7 };
    else if (s instanceof Shield) for (let i = 0; i < 16; i++) { const c = i % 4, b = s.bolts.find((x) => !x.state); looks[i] = { label: 'Wall ' + (c + 1), color: COLUMN[c], glow: b?.column === c && b.beat - beat < 1.6, sound: { type: 'sound', instrumentId: 'kit:industrial', note: 42 + 2 * (c % 2) }, volume: 0.6 }; }
    host.setPads(looks); scene.key16(Array.from({ length: 16 }, (_, i) => (looks[i] && !looks[i].off ? looks[i].color : null)));
    const hear = s instanceof Checklist || s instanceof Giant || s instanceof Repair || s instanceof Chord; host.setButtons({ A: hear ? 'Again' : s instanceof Field ? (s.power >= 8 ? 'Nova!' : null) : null });
    const axes: AxisSpec[] = s instanceof Throttle ? [{ id: 'F1', label: 'Throttle', initial: 0 }] : s instanceof Field ? [{ id: 'K1', label: 'Side', initial: 0.5 }, { id: 'K2', label: 'Up', initial: 0.5 }] : s instanceof Tunnel ? [{ id: 'K1', label: 'Side', initial: 0.5 }, { id: 'K2', label: 'Up', initial: 0.5 }, ...(s.ride < 0 ? [{ id: 'F1' as const, label: 'Jump', initial: 0.2 }] : [])] : s instanceof Dock ? [{ id: 'K1' as const, label: 'Side', initial: 0.5 }, ...(s.axes > 1 ? [{ id: 'K2' as const, label: 'Up', initial: 0.5 }] : []), { id: 'F1' as const, label: 'Closer', initial: 0.2 }, ...(s.axes > 2 ? [{ id: 'F2' as const, label: 'Roll', initial: 0.5 }] : [])] : [];
    const key = s.id + axes.map((a) => a.id).join(''); if (key !== axesKey) { axesKey = key; host.setAxes(axes); }
  };
  const say = (text: string | null, o: Parameters<typeof host.prompt>[1] = {}) => { const k = (text ?? '') + JSON.stringify(o); if (k !== hint) { hint = k; host.prompt(text, o); } };
  /** One line, one control. */
  const coach = () => {
    const s = mission.stage;
    if (s instanceof Checklist) { if (runText && (host.time < runUntil || s.help)) return say(runText, { pads: s.help && s.next >= 0 ? [s.next] : [] }); return say(s.calls[s.call]?.length > 1 && runText ? 'Now switch them on in that order' : 'The ship calls. Hit the pad it names'); }
    if (s instanceof Throttle) return say(s.charge < 0.02 ? 'Push F1 until the engine matches the note' : 'Stay with the note as it moves', { axes: ['F1'] });
    if (s instanceof Staging) return say('3, 2, 1, then hit Drop exactly on the beat', { pads: [8, 9, 10, 11] });
    if (s instanceof Field) { const iron = s.rocks.some((r) => r.kind === 'iron'), gem = s.rocks.some((r) => r.kind === 'crystal' && r.z < 100); if (s.power >= 8) return say('Nova is charged: press A', { button: 'A' }); if (iron) return say('Iron cannot be shot: steer round it', { axes: ['K1', 'K2'] }); if (gem && s.crystals < 2) return say('Fly into the crystal to mend the hull', { axes: ['K1', 'K2'] }); return say(s.kills < 6 ? 'Hit the pad where the rock is, on the beat' : null); }
    if (s instanceof Giant) return say(s.turn === 'you' ? 'Strike the same points in the same order' : 'Watch and listen: where does it crack?', s.help >= 0 ? { pads: [s.help] } : {});
    if (s instanceof Repair) return say(s.turn === 'you' ? 'Repeat it on the console' : 'The console plays its repair code', s.help >= 0 ? { pads: [s.help] } : {});
    if (s instanceof Chord) return say(s.help >= 0 ? 'This one is missing' : 'Which notes belong to the chord? A plays it', { pads: s.help >= 0 ? [s.help] : [], button: 'A' });
    if (s instanceof Tunnel) return say(s.ride < 0 ? (s.blocked ? 'Pull F1 down first' : 'Push F1 up to jump') : s.ride < 12 ? 'Keep the dot inside the ring' : null, { axes: s.ride < 0 ? ['F1'] : ['K1', 'K2'] });
    if (s instanceof Dock) return say(s.aligned ? 'The tones are still: come closer' : ['Turn K1 until the throbbing stops', 'Now K2 as well', 'And roll with F2'][s.axes - 1], { axes: s.aligned ? ['F1'] : [(['K1', 'K2', 'F2'] as const)[s.axes - 1]] });
    if (s instanceof Clamps) return say('Close clamps 1, 2, 3, 4 on four beats', { pads: [0, 1, 2, 3] });
    if (s instanceof Shield) return say('Hit the column when the ring closes', { pads: [0, 1, 2, 3] });
  };
  const goal = (): string => { const s = mission.stage; return { checklist: 'Wake the ship', throttle: 'Match the engine note', staging: 'Drop the stages', field: 'Clear a way through', giant: 'Crack the giant', chord: 'Rebuild the chord', tunnel: 'Ride the warp', dock: 'Bring the tones to rest', clamps: 'Lock the clamps', repair: 'Repair the reactor', shield: 'Hold the shield' }[s.id]; };

  /** Who plays: loud while flying, almost nothing while the player listens. */
  const mix = () => {
    const s = mission.stage, set = (o: Partial<Record<PartId, number>>, rest = 0) => { for (const p of PARTS) { levels[p] = damp(levels[p], o[p] ?? rest, 2.2, 0.1); host.music.level(p, Math.round(levels[p] * 50) / 50); } };
    if (mission.over) return set({}, 1);
    if (s instanceof Checklist) return set({ pad: 0.7, pulse: 0.12 * s.on.length, bass: s.on.length > 5 ? 0.6 : 0, spark: 0 });
    if (s instanceof Throttle) return set({ drums: clamp(s.charge * 1.4), bass: 0.35, pad: 0.4, pulse: 0.3, lead: 0 });
    if (s instanceof Staging) return set({ drums: 0.9, bass: 1, pad: 1, pulse: 1, lead: s.n ? 1 : 0, spark: s.n > 1 ? 1 : 0 });
    if (s instanceof Field) return set({ drums: 1, bass: 1, pad: 0.7, pulse: clamp(0.3 + s.chain / 8), lead: clamp((s.chain - 3) / 5), spark: s.power >= 8 ? 1 : 0.4 });
    if (s instanceof Giant || s instanceof Repair) return set({ drums: 0.55, bass: 0.4, spark: 0 });
    if (s instanceof Chord) return set({ spark: id === 'warp' ? 1 : 0 });
    if (s instanceof Tunnel) return s.ride < 0 ? set({ pad: 0.8, spark: 0.5 }) : set({ drums: 1, bass: 1, pad: 1, pulse: 1, lead: s.off < s.width ? 1 : 0.35, spark: 1 });
    if (s instanceof Dock) return set({ pad: 0.22, pulse: 0.22 * s.marker / 4 });
    if (s instanceof Clamps) return set({ drums: 1.3, bass: 0.7, pad: 0.7 });
    return set({ drums: 1, bass: 1, pad: 0.8, pulse: 0.8, lead: 0.7, spark: 1 });
  };
  const tones = () => {
    const s = mission.stage, live = ended < 0 ? 1 : Math.max(0, 1 - ended / 2.5), hurt = 1 - mission.hull / 100, listening = s instanceof Chord || s instanceof Dock || s instanceof Throttle, awake = s instanceof Checklist ? s.on.length / 2 : 4;
    // Health is a chord. Every hit bends it, every crystal pulls it back.
    ship.forEach((t, i) => t.set({ freq: hz(VOICES[i]) * 2 ** ((BEND[i] * hurt * 1.3) / 1200), gain: (started ? (listening ? 0.002 : 0.011 + 0.01 * hurt) : 0) * clamp(awake - i) * live, cutoff: 380 + 900 * hurt }, 0.3));
    if (s instanceof Throttle && !mission.over) { const f = (v: number) => hz(38 + v * 24), off = (s.rpm - s.target) * (s.inside ? 0.35 : 1); engine.set({ freq: f(s.target + off), gain: 0.05, cutoff: 350 + 1100 * s.rpm }, 0.08); guide.set({ freq: f(s.target) * 2, gain: 0.055, cutoff: 1500, pan: 0 }, 0.15); }
    else if (s instanceof Dock && !mission.over) { const pan = clamp((s.px - s.x) * 1.4, -0.9, 0.9); guide.set({ freq: 220, gain: 0.055, cutoff: 1200, pan }, 0.08); engine.set({ freq: 220 + s.throb, gain: 0.05, cutoff: 700, pan }, 0.08); }
    else { guide.set({ gain: 0 }, 0.3); engine.set({ freq: 55 + 30 * clamp(climb) + (s instanceof Tunnel && s.ride >= 0 ? 25 : 0), gain: (fire * 0.035 + (s instanceof Tunnel && s.ride >= 0 ? 0.02 : 0)) * live, cutoff: 300 + 500 * fire, pan: 0 }, 0.3); }
    wind.set({ gain: (fire * 0.05 * (1 - climb * 0.8) + (s instanceof Tunnel ? (s.ride >= 0 ? 0.022 + 0.02 * clamp(s.off - s.width) : s.charge * 0.03) : 0)) * live, cutoff: s instanceof Tunnel ? 900 + 1400 * clamp(s.off) : 260 + 500 * fire }, 0.2);
  };

  const enter = () => {
    const s = mission.stage; runText = '';
    if (mission.over) return;
    if (s instanceof Throttle) host.banner('Ignition', undefined, 1.4); else if (s instanceof Staging) { host.banner('Lift-off', undefined, 1.8); scene.rumble(0.8); host.audio.play('fx:explosion', { gain: 0.3, pitch: -7 }); }
    else if (s instanceof Giant) host.banner('Giant ahead', 'Find its weak points', 2); else if (s instanceof Shield) host.banner('Bolts incoming', 'Hold the shield', 2); else if (s instanceof Repair && mission.index) host.banner('Reactor failing', 'Repair it by ear', 2); else if (s instanceof Field && mission.index) host.banner(id === 'alert' ? 'Rocks ahead' : 'Deeper in', 'Fire on the beat', 2); else if (s instanceof Clamps) host.banner('Contact', undefined, 1.6); else if (s instanceof Chord && id === 'alert') host.banner('One more jump', 'Rebuild the chord', 2);
  };
  const at = (rock: number) => where.get(rock) ?? P3.set(0, 0, -40).clone();
  const on = (e: Ev) => {
    const s = mission.stage;
    switch (e.type) {
      case 'call': {
        runText = e.pads.map((p) => SYSTEMS[p]).join(', then '); runUntil = host.time + 1.2 + e.pads.length * 0.8; host.caption('The ship calls: ' + runText); later(e.pads, 0.5, (p) => { note(p, 'synth:vibraphone', 0.5); glass.light(p); scene.press(p); }); break;
      }
      case 'system': glass.light(e.pad); note(e.pad, 'synth:glockenspiel', 0.25); if (s instanceof Checklist && s.on.length % 2 === 0) host.audio.play('fx:power-up', { gain: 0.14 }); break;
      case 'wrong': if (e.pad >= 0) glass.light(e.pad, false); host.audio.play('fx:buzzer', { gain: 0.14 }); scene.rumble(0.3); glass.pop(e.pad < 0 ? 'Listen again' : e.hint ? (e.hint === 'up' ? 'Try higher ↑' : 'Try lower ↓') : 'Not that one', '#ff9a8c'); host.caption(e.hint ? 'Wrong note: go ' + (e.hint === 'up' ? 'higher' : 'lower') : 'Wrong: the ship buzzes'); break;
      case 'green': if (e.on) host.audio.play('synth:glockenspiel', { note: 84, gain: 0.14, duration: 0.2 }); break;
      case 'lit': host.audio.play('fx:power-up', { gain: 0.35 }); break;
      case 'count': glass.tick(e.n); host.audio.play('synth:kalimba', { note: 72, gain: 0.5 }); break;
      case 'separate': host.audio.play('fx:impact', { gain: 0.6 }); host.audio.play('fx:explosion', { gain: 0.25 }); scene.separate(e.n); glass.flash(0.4); glass.pop(e.clean ? 'Perfect release' : 'Stage ' + e.n + ' away', e.clean ? '#ffe08a' : '#4df0a8', { size: 32 }); host.caption('Stage ' + e.n + ' falls away'); break;
      case 'late': host.audio.play('fx:buzzer', { gain: 0.12 }); scene.rumble(0.35); glass.pop(e.error > 0 ? 'Too late' : 'Too early', '#ff9a8c', { size: 30 }); break;
      case 'missed': host.audio.play('fx:power-down', { gain: 0.25 }); glass.pop('Missed: here comes another count', '#ff9a8c'); break;
      case 'shot': {
        const first = at(e.hits[0]); scene.fire(e.pad, first, e.beat); e.hits.forEach((h, i) => { const p = at(h); scene.explode(p, i ? 1.3 : 1, e.beat ? '#ffb347' : '#8fb8ff'); }); note(e.pad, 'synth:kalimba', e.beat ? 0.5 : 0.2); host.audio.play('fx:explosion', { gain: 0.16, pitch: 3, pan: clamp(first.x / 40, -0.7, 0.7) });
        const [x, y] = scene.project(first); glass.pop(e.beat ? (e.chain > 2 ? '×' + e.chain : 'On beat') : 'Off beat', e.beat ? '#ffe08a' : '#c4d4f5', { x, y: y - 20, size: 20, life: 0.7 }); if (e.hits.length > 1) glass.pop('Double!', '#ffffff', { size: 30 }); if (e.chain >= 16) host.achieve('gunner'); break;
      }
      case 'empty': if (s instanceof Field) { glass.light(e.pad, false); scene.fire(e.pad, null, false); } else glass.light(e.pad % 4, false); break;
      case 'overcharge': host.audio.play('fx:power-up', { gain: 0.35 }); host.caption('The nova is charged'); break;
      case 'nova': host.audio.play('fx:laser-big', { gain: 0.45 }); host.audio.play('fx:impact', { gain: 0.6 }); glass.flash(0.6); scene.rumble(0.7); scene.wave(new THREE.Vector3(0, 0, -30), 150, '#9ad8ff', 1); e.hits.forEach((h) => scene.explode(at(h), 1.6, '#9ad8ff')); glass.pop('Nova!', '#ffffff', { size: 46 }); break;
      case 'impact': scene.impact(); glass.hurt(); host.audio.play('fx:hit', { gain: 0.7 }); host.audio.play('fx:glass', { gain: 0.2 }); glass.pop('Hull hit', '#ff6a5c', { size: 32 }); host.caption('Hull hit: the ship drones out of tune'); break;
      case 'dodge': host.audio.play('fx:zip', { gain: 0.2 }); glass.pop('Dodged', '#4df0a8'); break;
      case 'crystal': host.audio.chord('synth:glockenspiel', [72, 75, 79, 84], { gain: 0.25, strum: 0.05 }); scene.wave(new THREE.Vector3(0, 0, -9), 20, '#59f3ff', 0.7); glass.pop('Hull mended', '#8dfcff'); break;
      case 'show': glass.light(e.pad); scene.lampHit(e.pad); scene.press(e.pad); note(e.pad, s instanceof Giant ? 'synth:kalimba' : 'synth:vibraphone', 0.7); break;
      case 'turn': host.caption('Your turn'); break;
      case 'echo': glass.light(e.pad); scene.lampHit(e.pad, 1.3); if (s instanceof Giant) { const p = scene.cell(e.pad, 33); scene.fire(e.pad, p, true); scene.burst(p, 14, '#ffb347', { speed: 8, size: 0.6, life: 0.5 }); } break;
      case 'round': host.audio.chord('synth:glockenspiel', [72, 75, 79], { gain: 0.25, strum: 0.05 }); break;
      case 'cracked': if (s instanceof Giant || (e.left === 0 && giant)) { host.audio.play('fx:explosion', { gain: 0.4 }); if (e.left > 0) { scene.crack(e.left); glass.pop('It cracks', '#ffc04d', { size: 34 }); } else { scene.shatter(); glass.flash(0.5); host.audio.play('fx:impact', { gain: 0.7 }); glass.pop('Shattered!', '#ffe08a', { size: 46 }); } } else { host.audio.play('fx:power-up', { gain: 0.25 }); if (e.left) glass.pop('Reactor steadier', '#4df0a8', { size: 30 }); } break;
      case 'play': if (s instanceof Chord) { const t = [...s.target].sort((a, b) => a - b); host.caption('A chord of ' + t.length + ' notes, low to high'); later([...t, -1], 0.42, (p) => { if (p >= 0) { note(p, 'synth:vibraphone', 0.6, 0); glass.sing(p); } else { host.audio.chord('synth:vibraphone', t.map((q) => NOTES[q]), { gain: 0.4, duration: 1.6, reverb: 0.4 }); t.forEach((q) => glass.sing(q)); } }); } break;
      case 'locked': glass.sing(e.pad); note(e.pad, 'synth:glockenspiel', 0.25); glass.pop(e.left ? 'Yes!' : 'Chord complete', '#4df0a8', { size: 32 }); scene.press(e.pad); break;
      case 'chord': host.audio.chord('synth:super-saw', NOTES.filter((_, i) => chordOf?.includes(i)), { gain: 0.2, duration: 1.8, reverb: 0.5 }); host.audio.play('fx:power-up', { gain: 0.3 }); scene.wave(new THREE.Vector3(0, 0, -20), 60, '#59d0ff', 0.9); break;
      case 'jump': host.audio.play('fx:warp', { gain: 0.6 }); glass.flash(0.9); scene.rumble(0.8); glass.pop('Warp!', '#ffffff', { size: 50 }); host.caption('The drive roars'); break;
      case 'ring': if (e.clean) note([0, 2, 4, 7][Math.floor(beat) % 4] + 4, 'synth:kalimba', 0.16); break;
      case 'scrape': scene.hurtWarp(); glass.hurt(); host.audio.play('fx:hit', { gain: 0.4 }); glass.pop('Tunnel wall', '#ff6a5c'); host.caption('Scraping the wall'); break;
      case 'exit': warps++; glass.flash(1); host.audio.play('fx:impact', { gain: 0.5 }); scene.goTo(id === 'alert' ? 'home' : ROUTE[Math.min(2, warps - 1)]); if (!mission.over) host.banner(['', 'Frozen Reach', 'The Belt', 'Safe Harbour'][warps] ?? '', undefined, 2); break;
      case 'marker': host.audio.chord('synth:glockenspiel', [72, 79], { gain: 0.25, strum: 0.08 }); glass.pop(e.clean ? 'Perfectly still' : 'Ring passed', e.clean ? '#ffe08a' : '#4df0a8', { size: 30 }); break;
      case 'bump': host.audio.play('fx:hit', { gain: 0.4 }); scene.rumble(0.6); glass.hurt(); glass.pop('Scraped: line up first', '#ff6a5c'); host.caption('Metal scrapes on the guide ring'); break;
      case 'contact': host.audio.play('fx:impact', { gain: 0.4 }); scene.rumble(0.4); break;
      case 'clamp': host.audio.play('fx:hit', { gain: 0.35 }); note(e.n * 2, 'synth:glockenspiel', 0.3); glass.pop('Clamp ' + e.n, e.clean ? '#ffe08a' : '#4df0a8'); break;
      case 'docked': host.audio.play('fx:power-up', { gain: 0.35 }); break;
      case 'block': scene.block(e.column, true); glass.light(e.column); note(e.column * 2 + 2, 'synth:kalimba', 0.4); host.audio.play('fx:force-field', { gain: 0.12, pitch: e.column * 2 }); { const [x, y] = scene.project(new THREE.Vector3((e.column - 1.5) * 0.31 * 12, -3.4, -12)); glass.pop(e.perfect ? 'Perfect' : 'Good', e.perfect ? '#ffe08a' : '#c4d4f5', { x, y, size: 20, life: 0.5 }); } break;
      case 'zap': scene.block(e.column, false); glass.light(e.column, false); glass.hurt(); host.audio.play('fx:hit', { gain: 0.5 }); host.caption('A bolt gets through'); break;
    }
  };
  let giant = false, chordOf: number[] | null = null;
  /** Everything that touches the rules goes through here, so picture and stage changes stay in step. */
  const run = (fn: () => Ev[]) => {
    const s = mission.stage, i = mission.index; giant = s instanceof Giant; chordOf = s instanceof Chord ? s.target : null;
    if (s instanceof Field) { where.clear(); for (const r of s.rocks) where.set(r.id, new THREE.Vector3(r.x, r.y, -r.z)); }
    const list = fn(); list.forEach(on); if (mission.hull < 99.5) pristine = false;
    if (mission.index !== i) { if (s instanceof Checklist && !s.wrong && id === 'launch') byBook = 1; enter(); pads(); }
    if (mission.over && ended < 0) end();
  };

  const end = () => {
    ended = 0; say(null); host.setPads({}); host.setAxes([]); host.setButtons({}); scene.key16(Array.from({ length: 16 }, (_, i) => (mission.over === 'win' ? ['#4d8dff', '#ffb347', '#3ddc97', '#ff7ac8'][(i + Math.floor(i / 4)) % 4] : null))); host.hud({ score: mission.score, progress: 1 });
    if (mission.over !== 'win') { host.music.stop(); host.audio.play('fx:vinyl-stop', { gain: 0.5 }); host.audio.play('fx:power-down', { gain: 0.4 }); glass.hurt(); scene.rumble(0.9); host.banner(mission.over === 'hull' ? 'Hull lost' : 'Out of time', 'The escape pods are away. Everyone is safe', 3.4); return; }
    host.music.queue(home, { at: 'bar', loop: true }); host.audio.play('fx:crowd-cheer', { gain: 0.45 });
    host.banner({ launch: 'Orbit', debris: 'Through', warp: 'Three jumps', docking: 'Docked', alert: 'Everyone home' }[id], { launch: 'The Meridian is flying', debris: 'Clear space ahead', warp: 'The drive sings', docking: 'Not a sound but the clamps', alert: 'The crew is waking up' }[id], 4);
    if (id === 'launch' && byBook) host.achieve('book'); if (id === 'warp' && mission.stages.every((s) => !(s instanceof Chord) || !s.strain)) host.achieve('ear'); if (id === 'docking' && mission.stages.every((s) => !(s instanceof Dock) || !s.scrapes)) host.achieve('feather'); if (id !== 'launch' && pristine) host.achieve('pristine'); if (id === 'alert') host.achieve('home');
  };
  const report = () => {
    sent = true; const win = mission.over === 'win', m = mission.marks, s = mission.stage, clockText = Math.floor(mission.seconds / 60) + ':' + String(Math.floor(mission.seconds % 60)).padStart(2, '0');
    const tips: Record<string, string> = { checklist: 'Each console has its own note. Press A to hear the call again.', throttle: 'Move F1 slowly: when the two waves become one, you are there.', staging: 'Count aloud: three, two, one, and hit where zero would be.', field: 'The gold frame marks the nearest rock. Hit that pad on the kick drum.', giant: 'Hum the run while it plays, then strike. A repeats it.', chord: 'Start low and move up one pad at a time until the ship says yes.', tunnel: 'Small turns: follow the dot, not the walls.', dock: 'Leave F1 low until the throbbing stops, then push gently.', clamps: 'Four pads, left to right, one on every beat.', repair: 'Say the names in your head as they light up.', shield: 'Watch the next ring to close, not the bolt.' };
    const weak = [...mission.stages].filter((x) => x.all).sort((a, b) => a.good / a.all - b.good / b.all)[0];
    host.finish({ win, stars: mission.stars, score: mission.score, headline: win ? { launch: 'Safely in orbit', debris: 'The field is behind you', warp: 'Three jumps, one ship', docking: 'Docked and quiet', alert: 'Everyone is home' }[id] : mission.over === 'hull' ? 'The hull gave way' : 'The ship ran out of time', tip: tips[(win && weak ? weak : s).id],
      stats: [{ label: 'Hull', value: Math.round(mission.hull) + '%' + (win && m.hull ? ' ★' : '') }, { label: 'Time', value: clockText + (win && m.time ? ' ★' : '') }, { label: 'Precision', value: Math.round(mission.precision * 100) + '%' + (win && m.precision ? ' ★' : '') }] });
  };

  pads();
  return {
    frame(dt) {
      if (!started) { started = true; host.music.play(song, { loop: true }); host.banner(host.meta.levels.find((l) => l.id === id)?.name ?? '', { launch: 'You are the only one awake', debris: 'Sixteen pads, sixteen guns', warp: 'The drive runs on chords', docking: 'Listen for the throb', alert: 'Get them home' }[id], 3); }
      const spb = 60 / host.music.bpm;
      if (ended < 0) { beat = host.music.beat; run(() => mission.step(beat, spb, { k1: host.axis('K1'), k2: host.axis('K2'), f1: host.axis('F1'), f2: host.axis('F2') })); clock = Math.max(0, beat); }
      else { ended += dt; clock += dt / spb; const f = Math.floor(ended * 1.7); if (mission.over === 'win' && f !== lastFire && ended < 16) { lastFire = f; scene.firework(); if (f % 3 === 0) host.audio.play('fx:explosion', { gain: 0.07, pitch: 5 }); } if (ended > 3.6 && !sent) report(); }
      const s = mission.stage; intro = Math.min(1, intro + dt / 3.5);
      const goalClimb = id !== 'launch' ? 1 : s instanceof Throttle ? 0.05 * clamp((s.charge - 0.6) / 0.4) : s instanceof Staging ? [0.24, 0.5, 0.78, 1][s.n] : 0; climb = damp(climb, goalClimb, 0.45, dt);
      const burn = id !== 'launch' ? 0 : s instanceof Throttle ? 0.25 * s.rpm + 0.75 * s.charge : s instanceof Staging ? (ended > 0 ? Math.max(0, 1 - ended / 2) : 1) : 0; fire = damp(fire, burn, 3, dt); if (fire > 0.4 && ended < 0 && dt) scene.rumble(dt * 1.75 * (0.4 + 0.3 * fire));
      if ((tick += dt) > 0.1) { tick = 0; mix(); tones(); if (ended < 0) { pads(); coach(); host.hud({ score: mission.score, combo: s instanceof Field ? s.chain : 0, progress: clamp(mission.progress + (s instanceof Field ? s.progress(beat) : s instanceof Throttle ? s.charge : s instanceof Tunnel ? clamp(s.ride / s.beats) : s instanceof Dock ? 1 - s.dist : 0) / mission.stages.length), goal: goal() }); } }
      const danger = id === 'alert' ? (mission.over === 'win' || warps ? 0 : 1) : mission.hull < 35 ? 0.6 : 0;
      scene.frame(dt, { beat: clock, climb, fire, alert: danger, ending: mission.over === 'win' ? Math.max(0.001, ended) : 0, intro, speed: mission.over ? 4 : s instanceof Tunnel && s.ride >= 0 ? 70 : s instanceof Field ? 26 : s instanceof Staging ? 14 + 40 * climb : s instanceof Dock || s instanceof Clamps ? 1.2 : 7 });
      glass.frame(dt, ended < 0 ? clamp((host.time - 0.6) / 0.8) : Math.max(0, 1 - ended * 1.6));
    },
    pad(h: PadHit) { scene.press(h.pad); if (!started || mission.over) return; const b = host.music.beatAgo(h.ago); run(() => mission.hit({ pad: h.pad, beat: b, error: host.music.error(h.ago, Math.round(b)) })); },
    button(b, down) { if (down && started && !mission.over) run(() => mission.button(b)); },
    resize: () => scene.resize(), quality: () => scene.resize(),
    destroy() { for (const t of [...ship, engine, guide, wind]) t.stop(); scene.dispose(); },
    peek() {
      const s = mission.stage, base = { mission: id, stage: s.id, index: mission.index, stages: mission.stages.length, over: mission.over, hull: mission.hull, score: mission.score, precision: mission.precision, stars: mission.stars, seconds: mission.seconds, beat, spb: 60 / host.music.bpm, climb, software: scene.stage.software };
      if (s instanceof Checklist) return { ...base, next: s.next, waited: s.waited, wrong: s.wrong };
      if (s instanceof Throttle) return { ...base, rpm: s.rpm, target: s.target, charge: s.charge, inside: s.inside };
      if (s instanceof Staging || s instanceof Clamps) return { ...base, next: s.next, n: s.n };
      if (s instanceof Field) return { ...base, rocks: s.rocks.map((r) => ({ id: r.id, kind: r.kind, cell: s.cell(r), x: r.x, y: r.y, z: r.z, x1: r.x1, y1: r.y1 })), x: s.x, y: s.y, chain: s.chain, power: s.power, kills: s.kills, impacts: s.impacts, crystals: s.crystals };
      if (s instanceof Giant || s instanceof Repair) return { ...base, turn: s.turn, run: s.run, got: s.got, round: s.round };
      if (s instanceof Chord) return { ...base, rest: s.rest, locked: s.locked, strain: s.strain };
      if (s instanceof Tunnel) return { ...base, ride: s.ride, blocked: s.blocked, charge: s.charge, cx: s.cx, cy: s.cy, x: s.x, y: s.y, off: s.off };
      if (s instanceof Dock) return { ...base, px: s.px, py: s.py, pr: s.pr, axes: s.axes, aligned: s.aligned, blocked: s.blocked, dist: s.dist, stop: s.stop, throb: s.throb, scrapes: s.scrapes, marker: s.marker };
      if (s instanceof Shield) return { ...base, bolts: s.bolts.filter((b) => !b.state).slice(0, 6), blocked: s.blocked };
      return base;
    },
  };
};
export default createGame;
