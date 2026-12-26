/** Abyss: a submarine that sees by sound. Runs a dive: input, echoes, air, and hands the rest to the dive in dives.ts. */
import type { CreateGame, PadLook } from '../../types';
import { clamp } from '../../kit/draw';
import { DIVES, type Core, type Echoer } from './dives';
import { NOTES, NOTE_NAMES, PINGS, SPEED, TOP_SPEED, drive, echoOf, heightOf, makePlan, rowOf, rudder, starsFor, under, whereWords, type DiveId, type Sub } from './logic';
import { createOverlay } from './overlay';
import { seaSong } from './song';
import { createWorld } from './world';

const NAMES = { manta: 'A manta ray', turtle: 'A turtle', jelly: 'A moon jelly', fish: 'A cloud of fish' };

const createGame: CreateGame = async (host) => {
  const id = host.level as DiveId, plan = makePlan(id, host.seed, host.difficulty, host.rng);
  await host.audio.preload(['kit:808', 'kit:acoustic', 'fx:sub-drop', 'fx:magic-wand', 'fx:impact']);
  const world = createWorld(host, plan), over = createOverlay(host);
  const sub: Sub = { ...plan.start, heading: plan.heading, speed: 0, y: under(plan, plan.start.x, plan.start.z) + heightOf(0.3) };
  const engine = host.audio.tone({ wave: 'sawtooth', freq: 46, gain: 0.02, cutoff: 150, detune: 9 }), water = host.audio.tone({ wave: 'noise', gain: 0.012, cutoff: 260 });
  const seen = new Set<string>();
  let pings = 0, bumpedAt = -9, airWarned = false, stopped = false, lastCaption = -9, ended = false;

  const core: Core = {
    host, plan, world, over, sub, air: 1, slips: 0, hints: 0, score: 0, opened: 0, hold: false, allowed: 3,
    say(text, force = true) { if (force || host.time - lastCaption > 1.2) { lastCaption = host.time; host.caption(text); } },
    add(points) { core.score += points; host.hud({ score: core.score }); },
    refill(v) { core.air = Math.min(1, core.air + v); },
    note(note, o = {}) { host.audio.play(o.id ?? 'synth:glockenspiel', { note, gain: o.gain ?? 0.5, pan: o.pan ?? 0, reverb: 0.7, delay: 0.25, duration: o.duration ?? 0.5 }); },
    whale(note, pan, gain, seconds) {
      const f = 440 * 2 ** ((note - 69) / 12), a = host.audio.tone({ wave: 'sine', freq: f * 0.9, gain: 0, pan, reverb: 0.9, detune: 7 }), b = host.audio.tone({ wave: 'triangle', freq: f * 0.45, gain: 0, pan, cutoff: 700, reverb: 0.8 });
      a.set({ freq: f, gain: gain * 0.16 }, 0.16); b.set({ freq: f / 2, gain: gain * 0.2 }, 0.2);
      host.after(seconds * 0.72, () => { a.set({ gain: 0, freq: f * 0.985 }, 0.3); b.set({ gain: 0 }, 0.35); }); host.after(seconds * 0.72 + 0.6, () => { a.stop(); b.stop(); });
    },
    pads(change) {
      const looks: Record<number, PadLook> = {};
      for (let i = 0; i < 16; i++) { const k = PINGS[rowOf(i)]; looks[i] = { label: k.name + ' ' + NOTE_NAMES[i], color: k.color, sound: { type: 'note', instrumentId: 'synth:vibraphone', note: NOTES[i] }, volume: 0.75, ...change?.(i) }; }
      host.setPads(looks);
    },
    win(headline, tip, extra = []) {
      if (ended) return; ended = true; stopped = true;
      const stars = starsFor({ air: core.air, slips: core.slips, hints: core.hints, allowed: core.allowed }), air = Math.round(core.air * 1000);
      core.score += air; host.hud({ score: core.score, progress: 1 });
      host.finish({ win: true, stars, score: core.score, headline, stats: [...extra, { label: 'Air left', value: Math.round(core.air * 100) + '%' }, { label: 'Pings', value: String(pings) }, { label: 'Creatures', value: String(seen.size) }], tip });
    },
    lose(headline, tip) { if (ended) return; ended = true; stopped = true; host.finish({ win: false, stars: 0, score: core.score, headline, stats: [{ label: 'Progress', value: Math.round(dive.progress() * 100) + '%' }, { label: 'Pings', value: String(pings) }], tip }); },
  };
  host.setAxes([{ id: 'K1', label: 'Rudder', initial: 0.5 }, { id: 'F1', label: 'Engine', initial: 0 }, { id: 'F2', label: 'Height', initial: 0.3 }]);
  host.setButtons({ A: 'Where?' });
  core.pads();
  const dive = DIVES[id](core);
  host.music.play(seaSong(id), { loop: true });
  for (const [part, v] of [['bells', 0], ['air', 0]] as const) host.music.level(part, v);
  host.banner(host.meta.levels.find((l) => l.id === id)?.name ?? '', dive.title, 3);
  host.hud({ score: 0, progress: 0, goal: dive.goal(), note: 'Air 100%' });

  const creatures: Echoer[] = plan.creatures.map((c, i) => ({ id: 'creature' + i, at: c, color: '#9be8ff', name: NAMES[c.kind], kind: c.kind }));
  /** The echo of one thing, when it arrives. */
  const hear = (e: Echoer, row: number, pad: number) => {
    if (stopped || e.gone?.()) return;
    const n = echoOf(sub, e.at, PINGS[row].range * 1.15); if (!n.gain) return;
    // Sounds from behind come back lower and duller.
    if (e.note !== undefined) core.note(e.note - (n.behind ? 12 : 0), { pan: n.pan, gain: 0.25 + 0.6 * n.gain, id: n.behind ? 'synth:vibraphone' : 'synth:glockenspiel' });
    else core.note(NOTES[pad] + (n.behind ? 0 : 12), { pan: n.pan, gain: 0.12 + 0.24 * n.gain, id: 'synth:kalimba', duration: 0.25 });
    const p = world.position(e.id), dy = p ? p.y - sub.y : 0;
    over.blip(e.at, e.color, !!e.main, Math.abs(dy) > 6 ? Math.sign(dy) : 0);
    if (e.main) { over.mark(e.id, e.color); core.say(e.name + ', ' + whereWords(n.rel) + ', ' + Math.round(n.dist) + ' m' + (n.dist < 40 && dy > 7 ? ', above you' : n.dist < 40 && dy < -7 ? ', below you' : '')); host.achieve('first-echo'); }
    if (e.kind && n.dist < 58 && !seen.has(e.id)) {
      seen.add(e.id); core.add(100); world.keep(e.id, 0.3); if (!e.main) core.say(e.name + ', ' + whereWords(n.rel), false);
      if (new Set(creatures.filter((c) => seen.has(c.id)).map((c) => c.kind)).size >= 3) host.achieve('naturalist');
    }
    dive.heard?.(e, n, row);
  };
  const ping = (pad: number, quiet = false) => {
    const row = rowOf(pad), k = PINGS[row], from = world.stage.scene.position.clone().set(sub.x, sub.y, sub.z);
    world.ping(row, from, quiet ? 0.6 : 1); over.ping(row, sub);
    for (const e of [...dive.echoers(), ...creatures]) {
      const n = echoOf(sub, e.at, k.range); if (!n.gain) continue;
      host.after(n.delay / 2, () => world.flash(e.id, e.main ? 1 : 0.55));
      host.after(n.delay, () => hear(e, row, pad));
    }
  };
  // The first light of the dive, before anybody has touched a pad.
  host.after(0.9, () => { const p = world.stage.scene.position.clone().set(sub.x, sub.y, sub.z); world.ping(1, p, 0.9); over.ping(1, sub); core.whale(50, 0, 0.6, 1.2); });

  return {
    frame(dt) {
      const k1 = host.axis('K1'), f1 = host.axis('F1'), thrust = core.hold || stopped ? 0 : f1;
      if (dt > 0) {
        const bump = drive(sub, plan, core.hold || stopped ? 0.5 : k1, thrust, host.axis('F2'), dt, core.opened);
        if (bump > 0.45 && host.time - bumpedAt > 1.4) { bumpedAt = host.time; core.slips++; if (host.difficulty !== 'chill') core.air = Math.max(0.02, core.air - 0.015); host.audio.play('kit:acoustic', { note: 41, gain: 0.5 }); core.say(id === 'kelp' ? 'Leaves scrape along the hull' : 'Rock scrapes along the hull'); dive.bumped?.(); }
        const load = sub.speed / TOP_SPEED;
        engine.set({ freq: 40 + load * 46, gain: 0.012 + load * 0.03, cutoff: 130 + load * 260 }); water.set({ gain: 0.01 + load * 0.035, cutoff: 200 + load * 900 });
        if (!stopped) {
          core.air = Math.max(host.difficulty === 'chill' ? 0.25 : 0, core.air - dt / plan.air);
          if (core.air < 0.2 && !airWarned && host.difficulty !== 'chill') { airWarned = true; host.banner('Air is low', 'Head straight for the goal', 1.8); core.note(62, { gain: 0.5 }); }
          if (core.air > 0.3) airWarned = false;
          dive.frame(dt);
          if (core.air <= 0) { over.flash('#ff5c79'); core.lose('Back to the surface', 'Use a bottom pad to find the way, then go at full engine.'); }
          host.hud({ note: 'Air ' + Math.ceil(core.air * 100) + '%', goal: dive.goal(), progress: dive.progress() });
        } else dive.after?.(dt);
      }
      world.frame(dt, sub, thrust, rudder(k1));
      const to = world.stage.scene.position;
      over.frame(dt, sub, (which) => { const p = world.position(which); return p ? world.project(p) : null; }); to.set(0, 0, 0);
    },
    pad(hit) {
      if (stopped) return;
      pings++;
      const f = 440 * 2 ** ((NOTES[hit.pad] - 69) / 12), t = host.audio.tone({ wave: 'sine', freq: f, gain: 0.1 + 0.05 * hit.power, reverb: 0.9 });
      t.set({ gain: 0 }, [1.6, 1.2, 0.8, 0.5][rowOf(hit.pad)]); host.after(1.5, () => t.stop());
      if (dive.pad?.(hit) === true) return;
      ping(hit.pad); dive.pinged?.(hit.pad, rowOf(hit.pad));
    },
    button(b, down) {
      if (!down || stopped) return;
      if (b === 'B') { dive.again?.(); return; }
      const to = dive.nav(); if (!to) return;
      core.hints++; over.arrow(to); const n = echoOf(sub, to, 9999); core.say('Computer: ' + whereWords(n.rel) + ', ' + Math.round(n.dist) + ' m'); core.note(74, { pan: n.pan, gain: 0.5 });
    },
    resize() { world.resize(); },
    quality() { world.resize(); },
    destroy() { engine.stop(); water.stop(); world.dispose(); },
    peek() {
      const to = dive.nav(), n = to && echoOf(sub, to, 9999), v = (x: number) => Math.round(x * 1000) / 1000;
      return { dive: id, x: v(sub.x), z: v(sub.z), heading: v(sub.heading), speed: v(sub.speed), h: v(sub.y - under(plan, sub.x, sub.z)), air: v(core.air), slips: core.slips, hints: core.hints, pings, seen: seen.size, stopped, nav: n && to ? { rel: v(n.rel), dist: v(n.dist), f2: v(clamp((to.h - heightOf(0)) / (heightOf(1) - heightOf(0)))) } : null, travel: SPEED, ...dive.peek() };
    },
  };
};
export default createGame;
