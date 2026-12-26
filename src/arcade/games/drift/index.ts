/** Neon Drift: joins rules, music, picture and pads. */
import { clamp, damp } from '../../kit/draw';
import type { CreateGame, PadHit, PadLook, Stars } from '../../types';
import { ordinal, RaceHud } from './hud';
import { buildChart, Race, START, type GhostRun, type RaceEvent } from './logic';
import { coda, harmonyFor, songFor, soundsOf, type PartId } from './songs';
import { TRACKS } from './tracks';
import { World } from './world';

const SOUNDS = ['fx:impact', 'fx:laser-big', 'fx:force-field', 'fx:power-up', 'fx:hit', 'fx:zip', 'fx:glass', 'fx:crowd-cheer', 'fx:vinyl-stop', 'fx:warp', 'fx:one-up', 'fx:referee', 'synth:glockenspiel', 'synth:super-saw', 'synth:sub-bass'];
const readGhost = (v: GhostRun | null): GhostRun | null => (v && Array.isArray(v.d) && Array.isArray(v.x) && v.d.length > 20 && v.d.length < 2000 && [...v.d, ...v.x].every((n) => typeof n === 'number' && Number.isFinite(n)) ? v : null);

const createGame: CreateGame = async (host) => {
  const track = TRACKS[host.level], endless = !!track.endless, chart = buildChart(track.sections, host.difficulty, host.rng), key = 'ghost.' + host.level;
  const ghost = endless ? null : readGhost(host.load<GhostRun>(key)), race = new Race(chart, { difficulty: host.difficulty, rivals: track.rivals[host.difficulty], endless, ghost });
  const world = new World(host, track, race, host.rng), hud = new RaceHud(host, race, track, world), song = songFor(host.level), chords = harmonyFor(host.level);
  await host.audio.preload([...soundsOf(song), ...SOUNDS]);
  const engine = host.audio.tone({ wave: 'sawtooth', freq: 55, gain: 0, cutoff: 300, detune: 9 }), air = host.audio.tone({ wave: 'noise', gain: 0, cutoff: 500 });
  let vb = 0, started = false, ended = -1, endBeat = 0, sent = false, tick = 0, stage = 0, wasFlow = 0, hint = '', count = -1, place = 0, best = false, lastFire = -1;
  const taught = { jump: new Set<number>(), bend: new Set<number>(), wall: new Set<number>() };
  const chord = (b = race.beat) => chords[clamp(Math.floor(b / 4), 0, chords.length - 1)];
  const tone = (i: number, octave = 72) => { const c = chord(), n = Math.min(c.length, 4); return octave + c[0] + ((c[((i % n) + n) % n] - c[0] + 12) % 12) + 12 * Math.floor(i / n); };
  const chime = (i: number, gain: number, sound = 'synth:glockenspiel') => { host.audio.play(sound, { note: tone(i), gain, duration: 0.3, reverb: 0.3 }); };

  const pads = () => {
    const looks: Record<number, PadLook> = {}, b = race.beat, bend = chart.bends.find((x) => b > x.from - 2.5 && b < x.to - 0.5 && race.drift !== x), jump = chart.jumps.some((j) => b > j - 1.6 && b < j + 0.3), hot = race.ready;
    const cold = b < START + 12 || race.flow < 0.25;
    for (let i = 0; i < 4; i++) looks[i] = { label: 'Lane', emoji: String(i + 1), color: track.look.right, sound: { type: 'sound', instrumentId: 'kit:synthwave', note: 37 }, volume: 0.5 };
    looks[4] = { label: 'Drift left', emoji: '↩️', color: '#ff9f1c', glow: bend?.dir === -1, sound: { type: 'sound', instrumentId: 'kit:synthwave', note: 44 }, volume: 0.6 };
    looks[7] = { label: 'Drift right', emoji: '↪️', color: '#ff9f1c', glow: bend?.dir === 1, sound: { type: 'sound', instrumentId: 'kit:synthwave', note: 44 }, volume: 0.6 };
    for (const i of [5, 6]) looks[i] = { label: 'Jump', emoji: '⤴️', color: '#3ddc97', glow: jump, sound: { type: 'sound', instrumentId: 'kit:synthwave', note: 45 }, volume: 0.6 };
    for (let i = 8; i < 12; i++) looks[i] = { label: 'Boost', emoji: '⚡', color: track.look.left, glow: cold && !bend && !jump, sound: { type: 'sound', instrumentId: 'kit:synthwave', note: 39 }, volume: 0.55 };
    for (let i = 12; i < 16; i++) looks[i] = { label: hot || race.driving ? 'Fire!' : 'Charge', emoji: '🔥', color: '#ffd23f', glow: hot, off: !hot && !race.driving, sound: { type: 'sound', instrumentId: 'kit:synthwave', note: 49 }, volume: 0.6 };
    host.setPads(looks); host.setButtons({ A: 'Fire', B: 'Jump' });
  };
  const say = (text: string | null, o: Parameters<typeof host.prompt>[1] = {}) => { const k = (text ?? '') + JSON.stringify(o); if (k !== hint) { hint = k; host.prompt(text, o); } };
  /** The one thing to know now. The first races say everything, later ones only what is new. */
  const coach = () => {
    const b = race.beat, first = host.level === 'harbor' ? 2 : 1, soon = (at: number | undefined) => at !== undefined && at - b < 6 && at - b > -0.4;
    const bend = chart.bends.find((x) => x.to > b), jump = chart.jumps.find((x) => x > b - 0.4), wall = chart.barriers.find((x) => x.beat > b)?.beat;
    const teach = (kind: keyof typeof taught, at: number) => { const s = taught[kind]; if (s.size < first) s.add(at); return s.has(at); };
    if (b < START + (host.level === 'harbor' ? 14 : 2)) return say('Tap Boost each time the ring closes on your car', { pads: [8, 9, 10, 11] });
    if (race.ready) return say('Overdrive is full: hit the top row', { pads: [12, 13, 14, 15], button: 'A' });
    if (jump !== undefined && soon(jump) && teach('jump', jump)) return say('Arrows on the road: hit Jump', { pads: [5, 6], button: 'B' });
    if (bend && soon(bend.from) && teach('bend', bend.from)) return say(bend.dir < 0 ? 'Bend ahead: hit Drift left' : 'Bend ahead: hit Drift right', { pads: [bend.dir < 0 ? 4 : 7] });
    if (wall !== undefined && soon(wall) && teach('wall', Math.floor(wall / 8))) return say('Red blocks: change lane', { pads: [0, 1, 2, 3], axes: ['K1'] });
    if (host.level === 'harbor' && b > START + 22 && b < START + 32) return say('Follow the gold: K1 or the bottom row', { pads: [0, 1, 2, 3], axes: ['K1'] });
    if (race.flow < 0.18 && b > START + 16) return say('The band is fading: tap on the beat', { pads: [8, 9, 10, 11] });
    return say(null);
  };

  const mix = () => {
    const f = race.over ? 0.8 : race.flow, on = (from: number, span: number) => clamp((f - from) / span), up = race.driving ? 1 : 0, set = (id: PartId, v: number) => host.music.level(id, v);
    set('drums', 0.82 + 0.18 * f); set('bass', 0.62 + 0.38 * f); set('chords', 0.25 + 0.75 * on(0.12, 0.3)); set('arp', on(0.3, 0.25)); set('lead', Math.max(on(0.5, 0.2), up) * (1 + 0.15 * up)); set('extra', Math.max(on(0.75, 0.2), up * 1.2)); set('fx', 1);
    // Silence closes the filter, overdrive opens everything.
    wasFlow = damp(wasFlow, f, 3, 0.1); host.audio.filter(race.driving ? 0.5 : 0.36 + 0.14 * clamp(wasFlow * 1.5));
  };

  const on = (e: RaceEvent) => {
    switch (e.type) {
      case 'go': host.audio.play('fx:warp', { gain: 0.45 }); hud.pop('GO!', '#ffe08a', 2.2); world.boost(true); break;
      case 'boost': {
        world.boost(e.grade === 'perfect'); chime(e.chain % 8, e.grade === 'perfect' ? 0.34 : 0.22); if (e.grade === 'perfect') host.audio.play('synth:super-saw', { note: tone(0, 48), gain: 0.16, duration: 0.12 });
        hud.pop(e.grade === 'perfect' ? 'Perfect' : 'Good', e.grade === 'perfect' ? '#ffe08a' : '#a8ecff'); if (e.chain % 8 === 0 && e.chain <= 24) { hud.pop('×' + Math.min(4, 1 + e.chain / 8) + ' flow', '#ffffff', 1.3); host.audio.play('fx:one-up', { gain: 0.25 }); } if (e.chain >= 24) host.achieve('chain'); break;
      }
      case 'off': hud.pop(e.late ? 'Late' : 'Early', '#ff9db0', 0.85); if (e.broke > 6) { host.audio.play('fx:record-scratch', { gain: 0.2 }); hud.pop('Chain lost', '#ff9db0', 1.1); } break;
      case 'orb': world.collect(e.i); chime(e.i % 5, 0.2, 'synth:music-box'); break;
      case 'crash': case 'trip': if (e.type === 'crash') world.hitBarrier(e.i); else world.hitBarrier2(e.i); world.crash(0.75); host.audio.play('fx:hit', { gain: 0.6 }); host.audio.play('fx:glass', { gain: 0.25 }); hud.pop('Crash', '#ff7a5c', 1.15); host.caption('Crash: metal and glass'); break;
      case 'smash': if (e.i >= 0) world.hitBarrier(e.i); else world.hitBarrier2(-1 - e.i); host.audio.play('fx:glass', { gain: 0.4 }); hud.pop('Smash +200', '#ffe08a', 1.1); break;
      case 'near': hud.pop('Close!', '#ffffff', 0.8); break;
      case 'jump': host.audio.play('fx:zip', { gain: 0.3 }); break;
      case 'cleared': hud.pop('Clean jump', '#7dffb8', 1.1); chime(7, 0.3); break;
      case 'drift': host.audio.play('fx:force-field', { gain: 0.3 }); hud.pop('Drift', '#ffcf7a', 1.1); break;
      case 'wide': world.crash(0.4); host.audio.play('fx:hit', { gain: 0.3 }); hud.pop('Wide', '#ff9db0', 1.05); break;
      case 'drifted': world.boost(true); host.audio.play('fx:laser-big', { gain: 0.22 }); hud.pop(e.full ? 'Full drift!' : 'Drift out', '#ffcf7a', 1.2); break;
      case 'ready': host.audio.play('fx:power-up', { gain: 0.35 }); host.caption('Overdrive is ready'); break;
      case 'drive': if (e.on) { host.audio.play('fx:impact', { gain: 0.5 }); hud.pop('Overdrive!', '#ffe08a', 1.9); world.crash(0.35); if (race.drives >= 3) host.achieve('overdrive'); } break;
      case 'pass': hud.pop((e.ahead ? 'Passed ' : 'Lost to ') + e.name, e.ahead ? '#7dffb8' : '#ff9db0', 1.25); host.audio.play(e.ahead ? 'fx:one-up' : 'fx:slide-down', { gain: 0.3 }); break;
      case 'finish': case 'empty': case 'dawn': end(e.type); break;
    }
  };

  const end = (how: 'finish' | 'empty' | 'dawn') => {
    ended = 0; endBeat = vb; place = race.place; say(null); host.setPads({}); host.setAxes([]); host.setButtons({});
    if (how === 'empty') { host.music.stop(); host.audio.play('fx:vinyl-stop', { gain: 0.6 }); host.banner('Out of energy', Math.floor((race.beat - START) / 4) + ' bars', 3); return; }
    host.audio.play('fx:crowd-cheer', { gain: 0.5 }); host.audio.play('fx:impact', { gain: 0.5 });
    if (how === 'dawn') { host.banner('Sunrise', 'You drove all night', 3.4); host.achieve('dawn'); return; }
    race.score += [0, 5000, 3000, 1500, 0][place]; host.banner(ordinal(place) + ' place', ['', 'The city is yours', 'One car length away', 'On the podium', 'The city wants a rematch'][place], 3.4);
    host.hud({ score: race.score, progress: 1 });
    const old = ghost?.d.at(-1) ?? 0; best = race.d > old; if (best) host.save(key, race.run);
    if (ghost && best) host.achieve('ghost'); if (!race.crashes) host.achieve('clean'); if (place === 1 && host.difficulty === 'expert') host.achieve('first');
  };
  const report = () => {
    sent = true;
    const total = race.perfect + race.good + race.off, sure = total ? Math.round((100 * (race.perfect + race.good)) / total) : 0, bars = Math.max(0, Math.floor((race.beat - START) / 4)), chill = host.difficulty === 'chill';
    const stars = (endless ? (bars >= 80 ? 3 : bars >= 48 ? 2 : bars >= 24 ? 1 : 0) : [0, 3, 2, 1, chill ? 1 : 0][place]) as Stars, win = stars > 0;
    const tip = total < 20 ? 'Every beat is a boost: tap any pad as the ring closes.' : race.crashes > 4 ? 'The small map on the left shows blocks early. Move one beat before them.' : race.drives === 0 ? 'Fill the bar with beats and gems, then hit the top row.' : sure < 75 ? 'Listen to the kick drum and tap with it, not after it.' : race.perfect < race.good ? 'Nearly there: aim for the centre of the beat to turn Good into Perfect.' : 'Try more throttle on F1, and start every drift on the first arrow.';
    host.finish({ win, stars, score: race.score, headline: endless ? (race.over === 'dawn' ? 'You saw the dawn' : bars + ' bars into the night') : place === 1 ? 'First across the line' : ordinal(place) + ' of 4', tip,
      stats: [{ label: 'On the beat', value: sure + '%' }, { label: 'Longest chain', value: String(race.best) }, { label: 'Crashes', value: String(race.crashes) }, ...(ghost && !endless ? [{ label: 'Your ghost', value: best ? 'Beaten' : 'Still ahead' }] : [])] });
  };

  const hit = (pad: number, ago: number) => { if (!started || race.over) return; const b = host.music.beatAgo(ago); race.hit(pad, b, host.music.error(ago, Math.round(b))); };
  host.setAxes([{ id: 'K1', label: 'Steer', initial: 0.375 }, { id: 'F1', label: 'Speed', initial: 0.8 }]);
  pads();
  return {
    frame(dt) {
      if (!started) {
        started = true; host.music.play(song, { loop: false }); host.music.queue(coda(host.level), { at: 'end', loop: true });
        host.banner(host.meta.levels.find((l) => l.id === host.level)?.name ?? '', { harbor: 'Boost on the beat', market: 'Mind the barriers', canyon: 'Breathe with the bass', sky: 'Leave the planet', endless: 'How long can you hold the beat?' }[host.level], 3);
      }
      const spb = 60 / host.music.bpm;
      if (ended < 0) {
        const beat = host.music.beat; race.step(beat, host.axis('K1'), host.axis('F1'), spb);
        vb = Math.max(0, vb + dt / spb); vb += (beat - vb) * (Math.abs(beat - vb) > 0.5 || !dt ? 1 : 0.14); if (beat < 0) vb = 0;
      } else {
        ended += dt; const long = race.over === 'empty' ? 5 : 58; vb = endBeat + long * (1 - Math.exp((-ended * (track.bpm / 60)) / long));
        const f = Math.floor(ended * 2.2); if (race.over !== 'empty' && f !== lastFire && place < 4 && ended < 14) { lastFire = f; world.firework(['#ffe08a', track.look.left, track.look.right, '#ffffff'][f % 4]); if (f % 3 === 0) host.audio.play('fx:explosion', { gain: 0.08, pitch: 5 }); }
        if (ended > 3.4 && !sent) report();
      }
      race.drain().forEach(on);
      const b = race.beat, n = Math.floor(b);
      if (ended < 0 && n !== count) {
        count = n; if (n >= START - 4 && n < START) { hud.pop(String(START - n), '#ffffff', 2); host.audio.play('kit:synthwave', { note: 37, gain: 0.5 }); }
        // The endless road turns up the tempo every eight bars.
        if (endless && n >= START && Math.floor((n - START) / 32) !== stage) { stage = Math.floor((n - START) / 32); host.music.setRate(Math.min(1.5, 1 + stage * 0.045)); hud.pop('Faster', '#ffe08a', 1.8); host.audio.play('fx:power-up', { gain: 0.3 }); }
      }
      if ((tick += dt) > 0.1) {
        tick = 0; mix();
        if (ended < 0) { pads(); coach(); host.hud({ score: race.score, combo: race.chain, progress: endless ? race.energy : clamp((b - START) / (chart.finish - START)), goal: endless ? 'Keep the energy up' : b < START ? 'Get ready' : 'Finish in the first three' }); }
        const root = 32.703 * 2 ** ((chord()[0] % 12) / 12), pace = clamp(race.kick + (race.driving ? 0.4 : 0), -0.4, 1.2), live = ended < 0 ? 1 : Math.exp(-ended * 0.7);
        // The engine sings the root of the chord. Out of the pocket it sags out of tune.
        engine.set({ freq: root * 2 * 2 ** ((-70 * (1 - clamp(race.flow * 1.6)) + pace * 30) / 1200) * (race.driving ? 1.5 : 1), gain: (0.022 + 0.018 * host.axis('F1')) * live, cutoff: 260 + 900 * clamp(host.axis('F1') * 0.4 + pace) }, 0.16);
        air.set({ gain: (0.006 + 0.02 * clamp(pace) + (race.air >= 0 ? 0.02 : 0)) * live, cutoff: 700 + 2600 * clamp(pace) }, 0.14);
      }
      const sect = chart.sections.find((s) => b >= s.from && b < s.to)?.kind, open = race.over ? 1 : sect === 'drop' || sect === 'drop2' ? 1 : sect === 'build' || sect === 'build2' ? 0.12 : 0.42;
      const energy = race.over === 'empty' ? Math.exp(-ended) : 1, dawn = endless ? clamp((b - chart.finish + 96) / 96) : 0;
      world.frame(dt, vb, { intro: clamp(vb / (START - 1.4)), outro: Math.max(0, ended), dawn, space: host.level === 'sky' ? clamp((b - 150) / 130) : 0, open, energy });
      hud.frame(dt, ended < 0 ? clamp((vb - 3) / 2) : Math.max(0, 1 - ended * 2));
    },
    pad: (h: PadHit) => hit(h.pad, h.ago),
    button(id, down) { if (down) hit(id === 'A' ? 12 : 5, 0); },
    resize: () => world.resize(), quality: () => world.resize(),
    destroy() { engine.stop(); air.stop(); host.music.setRate(1); world.dispose(); },
    peek() {
      const b = race.beat, near = <T extends { beat: number }>(l: T[]) => l.filter((o) => o.beat > b && o.beat < b + 3);
      return { beat: b, start: START, finish: chart.finish, x: race.x, lane: Math.round(race.x + 1.5), safe: chart.safe.slice(Math.max(0, Math.floor(b)), Math.floor(b) + 4), orbs: near(chart.orbs), walls: near(chart.barriers), jump: chart.jumps.find((j) => j > b - 0.3) ?? null, bend: chart.bends.find((x) => x.to > b) ?? null, drifting: !!race.drift,
        ready: race.ready, driving: race.driving, place: race.place, chain: race.chain, best: race.best, flow: race.flow, energy: race.energy, meter: race.meter, score: race.score, perfect: race.perfect, good: race.good, off: race.off, crashes: race.crashes, drives: race.drives, d: race.d, rivals: race.rivals.map((r) => r.d - race.d), over: race.over, software: world.stage.software };
    },
  };
};
export default createGame;
