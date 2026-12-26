/** The five dives. Each one says what answers a ping, where to go, and what has to be understood there. */
import type { GameHost, PadHit, PadLook } from '../../types';
import { clamp } from '../../kit/draw';
import { CELL, EYE, NOTES, PINGS, PULSES, PULSE_WORDS, breathOut, cellAt, cellPos, clearWay, disturb, dist, echoOf, floorAt, follow, nearestPulse, nextPulse, rowOf, route, whereWords, wrap, type DiveId, type Echo, type P2, type Plan, type Spot, type Sub } from './logic';
import type { Overlay } from './overlay';
import type { World } from './world';

export interface Echoer { id: string; at: P2; name: string; color: string; /** What the player is here for. */ main?: boolean; note?: number; kind?: string; gone?: () => boolean }
export interface Core {
  host: GameHost; plan: Plan; world: World; over: Overlay; sub: Sub;
  air: number; slips: number; hints: number; score: number; opened: number; allowed: number;
  /** Engines off: something needs calm hands now. */
  hold: boolean;
  say(text: string, force?: boolean): void;
  add(points: number): void; refill(v: number): void;
  note(note: number, o?: { id?: string; pan?: number; gain?: number; duration?: number }): void;
  whale(note: number, pan: number, gain: number, seconds: number): void;
  /** Sonar pads, with changes for some of them. */
  pads(change?: (pad: number) => Partial<PadLook> | undefined): void;
  win(headline: string, tip: string, extra?: { label: string; value: string }[]): void;
  lose(headline: string, tip: string): void;
}
export interface Dive {
  title: string;
  goal(): string; progress(): number; nav(): Spot | null; echoers(): Echoer[];
  frame(dt: number): void; after?(dt: number): void;
  /** True when the hit was used up and no ping should go out. */
  pad?(hit: PadHit): boolean | void;
  pinged?(pad: number, row: number): void; heard?(e: Echoer, n: Echo, row: number): void;
  again?(): void; bumped?(): void;
  peek(): Record<string, unknown>;
}
const WORDS = ['low', 'low', 'middle', 'middle', 'high', 'high', 'very high', 'very high'];

/** Something sings a phrase and waits for it to come back. */
function song(core: Core, o: { from: () => P2; light: (pad: number) => void; title: () => string; done: () => void }) {
  const { host, over } = core;
  let phrase: number[] = [], at = 0, singing = 0, misses = 0, firstTry = true, idle = 0, active = false, step = 0.62, lit = -1, round = 0;
  const looks = () => core.pads((i) => (i < 8 ? undefined : { label: 'Sing ' + 'ACDFGACD'[i - 8], color: i < 12 ? '#69e2ff' : '#ffb4f2', glow: lit === i || (!singing && active && misses >= (host.difficulty === 'expert' ? 3 : 1) && phrase[at] === i) }));
  const show = () => { Object.assign(over.board, { show: active, lit, next: !singing && misses >= (host.difficulty === 'expert' ? 3 : 1) ? phrase[at] : -1, done: at, total: phrase.length, title: singing ? o.title() : 'Your turn' }); looks(); };
  const s = {
    get active() { return active; }, get listening() { return active && !singing; }, get firstTry() { return firstTry; },
    begin(p: number[]) { phrase = p; at = 0; misses = 0; firstTry = true; active = true; s.sing(); },
    sing() {
      if (!active || singing) return;
      singing = phrase.length; at = 0; idle = 0; const mine = ++round; step = host.difficulty === 'expert' ? 0.5 : 0.62;
      core.say(o.title() + ': ' + phrase.map((p) => WORDS[p - 8]).join(', '));
      host.prompt('Listen…');
      phrase.forEach((pad, i) => {
        host.after(0.5 + i * step, () => { if (mine !== round) return; const n = echoOf(core.sub, o.from(), 9999); lit = pad; core.whale(NOTES[pad], n.pan, 0.9, step); core.note(NOTES[pad], { id: 'synth:glass-pad', pan: n.pan, gain: 0.35, duration: step * 0.8 }); o.light(pad); show(); });
        host.after(0.5 + (i + 0.78) * step, () => { if (mine === round) { lit = -1; show(); } });
      });
      host.after(0.5 + phrase.length * step, () => { if (mine === round) { singing = 0; host.prompt('Your turn: play it back', { pads: misses ? [phrase[0]] : [] }); show(); } });
      show();
    },
    /** Returns true when the note belonged to the answer. */
    hit(pad: number): boolean {
      if (!active || singing || pad < 8) return false;
      idle = 0;
      const r = follow(phrase, at, pad); at = r.at;
      if (r.wrong) { misses++; firstTry = false; core.slips++; core.say('Not quite. Listen again'); at = 0; singing = -1; const mine = ++round; host.after(1.1, () => { if (mine === round) { singing = 0; s.sing(); } }); }
      else { o.light(pad); core.add(50); }
      show();
      if (r.done) { round++; active = false; lit = -1; over.board.show = false; core.pads(); host.prompt(null); o.done(); }
      return true;
    },
    frame(dt: number) { if (active && !singing) { idle += dt; if (idle > 8) s.sing(); } },
    stop() { round++; active = false; singing = 0; lit = -1; over.board.show = false; core.pads(); },
    peek: () => ({ singing: active && singing !== 0, answer: active && !singing ? phrase.slice(at) : null }),
  };
  return s;
}
const sparkle = (core: Core, notes: number[], gap = 0.12) => notes.forEach((n, i) => core.host.after(i * gap, () => core.note(n, { gain: 0.5, pan: (i % 2 ? 1 : -1) * 0.3 })));

export const DIVES: Record<DiveId, (core: Core) => Dive> = {
  /* ---------- three beacons, one control at a time ---------- */
  reef(core) {
    const { host, plan, world, sub } = core, found = [false, false, false], notes = [74, 77, 81];
    let step = 0, count = 0, last: Echo | null = null, ending = false;
    host.prompt('Hit a bottom pad. Listen for an answer.', { pads: [0, 1, 2, 3] });
    core.pads((i) => (i < 4 ? { glow: i === 0 } : undefined));
    const near = () => plan.beacons.map((b, i) => ({ b, i, d: dist(sub, b) })).filter((x) => !found[x.i]).sort((a, b) => a.d - b.d)[0];
    const read = (i: number) => {
      found[i] = true; count++; world.keep('beacon' + i, 1.1); world.flash('beacon' + i, 1.6); core.refill(0.2); core.add(500);
      sparkle(core, [0, 1, 2, 3].map((k) => notes[i] + [0, 3, 7, 12][k])); core.over.flash('#ffc65c'); host.music.level(['bells', 'air', 'air'][i], 1);
      if (count === 3) { ending = true; core.hold = true; host.prompt(null); host.banner('The reef is awake', 'All three beacons answer', 3); core.over.flash('#6affd0'); [0, 1, 2].forEach((k) => host.after(0.6 + k * 0.7, () => { world.flash('beacon' + k, 1.8); core.note(notes[k], { gain: 0.7 }); world.ping(0, world.stage.scene.position.clone().set(plan.beacons[k].x, world.ground(plan.beacons[k]) + plan.beacons[k].h, plan.beacons[k].z), 1); })); host.after(3.6, () => core.win('Three voices found', core.hints ? 'Try it without asking for a bearing.' : 'Long pings show the way, sharp ones show the shapes.', [{ label: 'Beacons', value: '3 of 3' }])); return; }
      step = 3; host.banner(count === 1 ? 'Beacon found' : 'One more', undefined, 1.6); host.prompt('Ping far again to find the next one', { pads: [0, 1, 2, 3] }); core.pads((k) => (k === 0 ? { glow: true } : undefined));
    };
    return {
      title: 'You see only what you can hear', goal: () => 'Beacons ' + count + ' of 3', progress: () => count / 3,
      echoers: () => plan.beacons.map((b, i) => ({ id: 'beacon' + i, at: b, name: 'Beacon', color: '#ffc65c', main: !found[i], note: found[i] ? undefined : notes[i], gone: () => false })),
      nav: () => near()?.b ?? null,
      heard(e, n) {
        if (!e.main) return;
        if (step === 0 || step === 3) { step = step === 0 ? 1 : 4; last = n; core.pads(); if (Math.abs(n.rel) < 0.4) host.prompt('It answered straight ahead. Push F1 to go.', { axes: ['F1'] }); else host.prompt('It answered ' + whereWords(n.rel) + '. Turn K1 towards it.', { axes: ['K1'] }); }
        else last = n;
      },
      pinged(_pad, row) {
        const t = near(); if (!t) return;
        const dy = Math.abs(world.ground(t.b) + t.b.h - sub.y);
        if (t.d < PINGS[row].scan && dy < 9) host.after(t.d / 62, () => { if (!found[t.i]) read(t.i); });
        else if (t.d < 18 && dy < 9) host.prompt('Closer, or use a top pad', { pads: [12, 13, 14, 15] });
      },
      frame() {
        const t = near(); if (!t || ending) return;
        const rel = echoOf(sub, t.b, 9999).rel;
        if (step === 1 && last && Math.abs(rel) < 0.45) { step = 2; host.prompt('Straight ahead. Push F1 to go.', { axes: ['F1'] }); }
        if ((step === 2 || step === 4 || step === 1) && t.d < 19) {
          const dy = world.ground(t.b) + t.b.h - sub.y;
          if (Math.abs(dy) >= 8.5) host.prompt(dy > 0 ? 'It is above you. Raise F2.' : 'It is below you. Lower F2.', { axes: ['F2'] });
          else host.prompt('Close! A top pad reads it.', { pads: [12, 13, 14, 15] });
        } else if (step === 2 && sub.speed > 6) { step = 4; host.prompt('Keep pinging to see where you are'); host.after(4, () => { if (step === 4) host.prompt(null); }); }
      },
      peek: () => ({ found: count, scan: (near()?.d ?? 99) < 15 }),
    };
  },

  /* ---------- a maze you hear ---------- */
  kelp(core) {
    const { host, plan, world, sub, over } = core, m = plan.maze as NonNullable<Plan['maze']>, spots = m.drones.map((c) => ({ ...cellPos(m, c), h: 9 })), exit = { ...cellPos(m, m.exit), h: 10 }, found = [false, false];
    core.allowed = 5; let done = false, told = 0;
    host.prompt('Ping. Open ways stay silent and turn green.', { pads: [4, 5, 6, 7] });
    const left = () => found.filter((f) => !f).length;
    const goals = (): Spot[] => (left() ? spots.filter((_, i) => !found[i]) : [exit]);
    const path = () => { const here = cellAt(m, sub); return goals().map((g) => ({ g, cells: route(m, here, cellAt(m, g)) })).sort((a, b) => a.cells.length - b.cells.length)[0]; };
    const take = (i: number) => {
      found[i] = true; world.hide('drone' + i); core.refill(0.25); core.add(500); sparkle(core, i ? [77, 81, 84, 89] : [74, 77, 81, 86]); over.flash('#ffc65c'); host.music.level(i ? 'air' : 'bells', 1);
      if (left()) host.banner('Drone aboard', 'One more is singing', 1.8); else { world.keep('exit', 1); host.banner('Both aboard', 'Now follow the deep chime out', 2); }
    };
    return {
      title: 'Walls answer. Openings do not.', goal: () => (left() ? 'Lost drones ' + (2 - left()) + ' of 2' : 'Find the way out'), progress: () => (2 - left()) / 3 + (done ? 1 / 3 : 0),
      echoers: () => [...spots.map((at, i) => ({ id: 'drone' + i, at, name: 'Drone', color: i ? '#ff9cc4' : '#ffc65c', main: true, note: i ? 77 : 74, gone: () => found[i] })).filter((_, i) => !found[i]), { id: 'exit', at: exit, name: 'The way out', color: '#6affd0', main: !left(), note: left() ? undefined : 62 }],
      nav: () => { const p = path(); return p.cells.length > 1 ? { ...cellPos(m, p.cells[1]), h: 9 } : p.g; },
      pinged(_pad, row) {
        const square = Math.round(sub.heading / (Math.PI / 2)) * (Math.PI / 2), free = [-1, 0, 1].map((k) => clearWay(m, sub, square + (k * Math.PI) / 2)), names = ['left', 'ahead', 'right'], open = names.filter((_, i) => free[i] > CELL);
        over.ways(square, free);
        // The kelp answers from each side after the true distance; an opening gives a breath of air instead.
        free.forEach((d, i) => host.after((2 * Math.min(d, 60)) / 62, () => { if (d <= CELL) core.note(45 + row * 2, { id: 'synth:marimba', pan: i - 1, gain: 0.75 }); else core.note([69, 74, 76][i], { id: 'synth:flute', pan: i - 1, gain: 0.22, duration: 0.35 }); }));
        host.after(0.9, () => core.say(open.length ? 'Open: ' + open.join(', ') : 'Dead end. Turn round.', false));
        spots.forEach((s, i) => { if (!found[i] && dist(sub, s) < PINGS[row].scan && route(m, cellAt(m, sub), cellAt(m, s)).length <= 2) host.after(0.3, () => { if (!found[i]) take(i); }); });
      },
      bumped() { if (told++ === 0) host.prompt('Ease off F1 and turn with K1', { axes: ['F1', 'K1'] }); },
      frame() {
        if (host.time > 7 && host.time < 7.2) host.prompt('Follow the chimes. K1 turns, F1 moves.', { axes: ['K1', 'F1'] });
        if (host.time > 14 && host.time < 14.2) host.prompt(null);
        spots.forEach((s, i) => { if (!found[i] && dist(sub, s) < 5.5) take(i); });
        if (!left() && !done && dist(sub, exit) < 6) {
          done = true; core.hold = true; core.add(500); world.flash('exit', 2); over.flash('#6affd0'); sparkle(core, [62, 69, 74, 77, 81, 86, 89], 0.14); host.banner('Open water', 'The kelp lets go', 2.6);
          for (let i = 0; i < 3; i++) host.after(i * 0.6, () => world.ping(0, world.stage.scene.position.clone().set(exit.x, world.ground(exit) + 10, exit.z), 1));
          if (core.slips <= 2) host.achieve('no-scratch');
          host.after(3, () => core.win('Out of the maze', core.slips > 5 ? 'Turn first, then push the engine.' : 'You heard your way through.', [{ label: 'Scrapes', value: String(core.slips) }]));
        }
      },
      peek: () => ({ found: 2 - left(), scan: goals().some((g) => dist(sub, g) < 14), cell: cellAt(m, sub) }),
    };
  },

  /* ---------- the heartbeat in the wreck ---------- */
  wreck(core) {
    const { host, plan, world, sub, over } = core, checked = new Set<number>(), need = { chill: 4, normal: 6, expert: 9 }[host.difficulty], names = ['ship\'s log', 'captain\'s compass', 'black box'];
    core.allowed = 5; let phase: 'seek' | 'tap' | 'open' = 'seek', which = 0, showAt = 0, /** Misses on this box: the lock grows more patient with each. */ rough = 0, hits = 0, misses = 0, lastBeat = -99, from = 0, warned = false, close = false;
    const target = () => plan.boxes[which], box = () => plan.crates[target()], pulse = () => PULSES[which];
    const angler = { x: plan.wreck.x + 34, z: plan.wreck.z - 12, mood: 'roam' as 'roam' | 'hunt' | 'flee', to: { x: plan.wreck.x, z: plan.wreck.z } as P2, left: 0, turn: 0, growl: 0, y: 0 }, trouble = host.difficulty !== 'chill';
    host.prompt('Ping far to find the wreck', { pads: [0, 1, 2, 3] });
    const loud = () => { if (phase === 'tap') return { g: 1, pan: 0, rel: 0 }; const n = echoOf(sub, box(), 130); return { g: n.gain && 0.12 + 0.88 * clamp(1 - n.dist / 120) ** 1.6, pan: n.pan, rel: n.rel }; };
    host.music.onBeat((b) => {
      if (phase === 'open') return;
      const { g, pan } = loud(), now = ((b % 2) + 2) % 2, then = (now + 1) % 2;
      if (!g) return;
      for (const o of pulse()) {
        const id = target(), light = () => { if (phase === 'open' || id !== target()) return; const l = loud(); over.pulse(l.rel, l.g * 0.9, '#ff4d5e'); world.flash('crate' + id, 0.4 + l.g * 0.5); };
        if (Math.floor(o) === now) { if (o === now) light(); else host.after(((o - now) * 60) / host.music.bpm, light); }
        // The next beat is given to the audio clock, so it falls exactly on time.
        if (Math.floor(o) === then) { const time = host.music.timeOf(b + 1 + o - then); host.audio.play('kit:808', { note: 36, gain: g * 0.85, pan, pitch: which * 2, time }); host.audio.play('kit:acoustic', { note: 41, gain: g * 0.42, pan, pitch: which * 3 - 5, time }); }
      }
      if (phase === 'seek' && b % 6 === 0) { const n = echoOf(sub, box(), 9999); core.say('A heartbeat, ' + whereWords(n.rel) + (n.dist < 25 ? ', very near' : n.dist < 60 ? ', near' : ', far'), false); }
    });
    const here = () => plan.crates.map((c, i) => ({ c, i, d: dist(sub, c) })).filter((x) => !checked.has(x.i)).sort((a, b) => a.d - b.d)[0];
    const check = (i: number) => {
      if (checked.has(i) || phase !== 'seek') return;
      if (i !== target()) {
        core.note(41, { id: 'synth:marimba', gain: 0.8 });
        if (plan.boxes.includes(i)) { core.say('Something sleeps in this one'); host.prompt('Not yet. Go where the beat gets louder.'); return; }
        checked.add(i); core.slips++; world.keep('crate' + i, 0.12); core.say('Only silt. No heartbeat in this one'); host.prompt('Empty. Go where the beat gets louder.'); return;
      }
      phase = 'tap'; core.hold = true; hits = 0; rough = 0; showAt = host.time + 2; from = Math.ceil(host.music.beat) + 1; core.add(300); world.keep('crate' + i, 0.8); core.refill(0.12);
      host.banner('The ' + names[which], 'It opens to its own pulse', 2); core.say('Its pulse: ' + PULSE_WORDS[which]); host.prompt(which ? 'Listen, then tap the same rhythm' : 'Tap any pad with the heartbeat', { pads: [5, 6, 9, 10] });
      core.pads((k) => ({ label: 'Tap', color: k % 2 ? '#ff4d5e' : '#ff8a5c', glow: k === 5, sound: { type: 'sound', instrumentId: 'kit:808', note: 36 } }));
    };
    const unlock = () => {
      checked.add(target()); world.keep('crate' + target(), 1.2); world.flash('crate' + target(), 1.6); core.add(500); over.flash('#ffc65c');
      if (which === 2) { open(); return; }
      host.banner(['The log is open', 'The needle turns'][which], ['Another heart has started', 'One heart left'][which], 2); sparkle(core, [62, 65, 69, 74]); host.music.level(['bells', 'air'][which], 1);
      which++; phase = 'seek'; hits = 0; core.hold = false; over.tap.show = false; core.pads(); host.prompt('Follow the new heartbeat', { axes: ['K1', 'F1'] });
    };
    const open = () => {
      phase = 'open'; over.tap.show = false; core.add(1000); core.pads(); host.prompt(null); if (!misses) host.achieve('steady-heart');
      host.banner('The ship remembers', 'One by one, the lamps come back', 3); host.music.level('air', 1); host.music.level('bells', 1.2); world.keep('ports', 1.3); 
      world.focus.at.set(plan.wreck.x, world.ground(plan.wreck) + 9, plan.wreck.z); world.focus.back = 26; focusTo = 0.85;
      sparkle(core, [50, 57, 62, 65, 69, 74, 77, 81], 0.22); [0, 1, 2].forEach((k) => host.after(0.4 + k * 1.1, () => { core.note(38 + k * 7, { id: 'synth:tubular-bells', gain: 0.8, duration: 2 }); world.ping(k ? 1 : 0, world.focus.at.clone(), 1); }));
      host.after(4.6, () => core.win('The black box is yours', misses ? 'Tap a little calmer: feel the beat before you hit.' : 'A steady hand on a steady heart.', [{ label: 'Off-beat taps', value: String(misses) }]));
    };
    let focusTo = 0;
    const cinema = (dt: number) => { world.focus.weight += (focusTo - world.focus.weight) * (1 - Math.exp(-dt * 1.4)); };
    return {
      title: 'Find the black box by its heartbeat', goal: () => (phase === 'seek' ? 'Follow the heartbeat · ' + which + ' of 3' : phase === 'tap' ? 'In time ' + hits + ' of ' + need : 'Lights!'), progress: () => (phase === 'open' ? 1 : (which + (phase === 'tap' ? hits / need : 0)) / 3),
      echoers: () => [{ id: 'ports', at: plan.wreck, name: 'The wreck', color: '#8fc7ff', main: dist(sub, plan.wreck) > 48, note: 50 }, ...plan.crates.map((at, i) => ({ id: 'crate' + i, at, name: 'A crate', color: checked.has(i) ? '#5f6f80' : '#ff9d5c', kind: undefined, main: !checked.has(i) && dist(sub, at) < 42, note: checked.has(i) ? undefined : 57 + i * 2 }))],
      nav: () => (phase === 'seek' ? { ...box(), h: 4.5 } : null),
      pad(hit) {
        if (phase !== 'tap') return phase === 'open';
        const b = nearestPulse(pulse(), host.music.beatAgo(hit.ago)), late = host.music.error(hit.ago, b), room = Math.min(0.32, { chill: 0.24, normal: 0.16, expert: 0.11 }[host.difficulty] + rough * 0.03);
        if (b < from || b === lastBeat) return true;
        if (Math.abs(late) <= room) { hits++; lastBeat = b; core.add(Math.abs(late) < 0.06 ? 60 : 30); core.note(62 + [0, 3, 5, 7, 10, 12, 15, 17][Math.min(7, hits - 1)], { gain: 0.6 }); core.say(Math.abs(late) < 0.06 ? 'Together' : late > 0 ? 'A little late' : 'A little early'); if (hits >= need) unlock(); }
        else { misses++; core.slips += 0.5; if (rough++ < 2 && host.difficulty !== 'chill') hits = Math.max(0, hits - 1); core.say(late > 0 ? 'Too late' : 'Too early'); }
        return true;
      },
      pinged(_pad, row) {
        const t = here(); if (t && phase === 'seek' && t.d < PINGS[row].scan * 0.72) host.after(0.25, () => check(t.i));
        if (trouble && row < 2 && dist(sub, angler) < 95 && angler.mood !== 'flee') { angler.mood = 'hunt'; angler.to = { x: sub.x, z: sub.z }; angler.left = 14; if (!warned) { warned = true; host.prompt('Loud pings bring company. Use the top pads here.', { pads: [8, 9, 10, 11, 12, 13, 14, 15] }); core.say('Something turned towards you'); } }
      },
      frame(dt) {
        cinema(dt);
        if (!close && dist(sub, plan.wreck) < 55) { close = true; if (!warned) host.prompt('One crate has a heartbeat. Follow the beat.', { axes: ['K1', 'F1'] }); host.music.level('bells', 0.8); }
        const t = here(); if (phase === 'seek' && t && t.d < 14 && t.d > 4) host.prompt('A crate. A top pad looks inside.', { pads: [12, 13, 14, 15] });
        if (phase === 'tap') { const b = host.music.beat, near = Math.abs(nearestPulse(pulse(), b) - b); Object.assign(over.tap, { show: host.time > showAt, hand: (((b % 2) + 2) % 2) / 2, beats: pulse().map((o) => o / 2), glow: Math.max(0, 1 - near * 5), done: hits, total: need }); }
        // The angler: it goes where it heard you, not where you are.
        angler.left -= dt; const pace = { roam: 3.2, hunt: 8.8, flee: 13 }[angler.mood], d = dist(angler, angler.to);
        if (d < 3 || angler.left < 0) { if (angler.mood !== 'roam' || d < 3) angler.to = { x: plan.wreck.x + Math.sin(host.time * 1.3) * 42, z: plan.wreck.z + Math.cos(host.time * 0.9) * 42 }; angler.mood = 'roam'; angler.left = 16; }
        const want = Math.atan2(angler.to.x - angler.x, -(angler.to.z - angler.z)); angler.turn += wrap(want - angler.turn) * (1 - Math.exp(-dt * 2.4));
        angler.x += Math.sin(angler.turn) * pace * dt; angler.z -= Math.cos(angler.turn) * pace * dt;
        const floor = world.ground(angler), high = angler.mood === 'hunt' ? Math.max(floor + 4, sub.y) : floor + 9; angler.y = angler.y ? angler.y + (high - angler.y) * (1 - Math.exp(-dt)) : high;
        if (trouble) world.place('angler', world.stage.scene.position.clone().set(angler.x, angler.y, angler.z), -angler.turn);
        const n = echoOf(sub, angler, 60);
        if (trouble && angler.mood === 'hunt' && n.gain) {
          world.keep('angler', 0.7); angler.growl -= dt;
          if (angler.growl < 0) { angler.growl = 1.5; core.note(33, { id: 'synth:reese-bass', pan: n.pan, gain: 0.25 + n.gain * 0.5, duration: 0.9 }); over.pulse(n.rel, n.gain * 0.7, '#58e0ff'); over.blip(angler, '#58e0ff', false); core.say('Something swims closer, ' + whereWords(n.rel), false); }
          if (n.dist < 6.5 && phase === 'seek') { angler.mood = 'flee'; angler.left = 9; angler.to = { x: sub.x + (angler.x - sub.x) * 12 + 20, z: sub.z + (angler.z - sub.z) * 12 - 60 }; core.air = Math.max(0.05, core.air - 0.1); core.slips++; over.flash('#58e0ff'); host.audio.play('fx:impact', { gain: 0.5 }); host.banner('Bitten!', 'It heads for the last loud ping', 1.8); }
        } else world.keep('angler', 0.2);
      },
      after: cinema,
      peek: () => ({ phase, hits, need, which, scan: phase === 'seek' && dist(sub, box()) < 10, due: phase === 'tap' ? nextPulse(pulse(), Math.max(from - 0.01, lastBeat, host.music.beat - 0.15)) : null, quiet: trouble && dist(sub, plan.wreck) < 90 }),
    };
  },

  /* ---------- the whale ---------- */
  whale(core) {
    const { host, plan, world, sub, over } = core, count = plan.phrases.length, at: P2 = { x: plan.stops[0].x, z: plan.stops[0].z };
    core.allowed = 3; let stage = 0, clean = true, turn = 0, y = world.ground(at) + 14, phase: 'go' | 'sing' | 'end' = 'go', call = 2, finale = false, focusTo = 0;
    host.setButtons(host.size.w < 480 ? { A: '?', B: '↻' } : { A: 'Where?', B: 'Again' });
    host.prompt('Something sings out there. Ping, and find her.', { pads: [0, 1, 2, 3] });
    const goal = () => plan.stops[Math.min(stage, count)];
    const talk = song(core, {
      from: () => at, title: () => 'She sings', light: () => world.flash('whale', 1.3),
      done() {
        if (!talk.firstTry) clean = false;
        stage++; phase = 'go'; core.refill(0.2); core.add(400); core.hold = false; over.flash('#7fb8ff'); world.flash('whale', 1.8);
        [0, 0.35, 0.7].forEach((s, i) => host.after(0.4 + s, () => { const n = echoOf(sub, at, 9999); core.whale([62, 69, 74][i], n.pan, 0.8, 0.8); }));
        host.music.level('bells', Math.min(1.2, stage * 0.4)); host.music.level('air', stage > 1 ? 1 : 0);
        if (stage < count) { host.banner(['She heard you', 'She trusts you', 'She slows down for you', 'Almost there'][stage - 1], 'Follow her', 1.8); host.prompt('Follow her. Ping to see where she goes.', { axes: ['K1', 'F1'] }); }
        else { host.banner('Come and see', 'She dives into the dark ahead', 2.2); host.prompt('Follow her once more', { axes: ['K1', 'F1'] }); }
      },
    });
    const meet = () => {
      phase = 'end'; finale = true; core.hold = true; focusTo = 0.9; world.focus.back = 15; host.prompt(null); host.banner('The family', 'They were all listening', 3.4); host.music.level('air', 1.5); if (clean) host.achieve('fluent');
      [1, 2, 3].forEach((i) => { world.keep('pod' + i, 0.9); host.after(i * 0.7, () => { core.whale([57, 62, 69][i - 1], (i - 2) * 0.7, 1, 1.6); world.flash('pod' + i, 1.6); }); });
      [0, 1, 2, 3].forEach((i) => host.after(0.6 + i * 1.1, () => { world.ping(i % 2, world.stage.scene.position.clone().set(at.x, y, at.z), 1); core.note([74, 77, 81, 86][i], { gain: 0.6 }); }));
      host.after(5.4, () => core.win('The road is open', clean ? 'Every phrase at the first try. She will remember you.' : 'Hum each phrase once before you play it.', [{ label: 'Phrases', value: count + ' of ' + count }]));
    };
    const move = (dt: number) => {
      const g = goal(), d = dist(at, g), n = echoOf(sub, at, 9999);
      // She waits for you rather than vanish.
      const pace = d < 2 ? 0 : n.dist > 52 ? 3 : 10.5, want = d < 2 ? Math.atan2(sub.x - at.x, -(sub.z - at.z)) + 1.35 : Math.atan2(g.x - at.x, -(g.z - at.z));
      turn += wrap(want - turn) * (1 - Math.exp(-dt * 1.1)); if (d >= 2) { const k = Math.min(1, (pace * dt) / d); at.x += (g.x - at.x) * k; at.z += (g.z - at.z) * k; }
      const gap = dist(sub, at); if (gap < 17 && gap > 0.1) { const k = Math.min(1, dt * 1.6) * (17 - gap) / gap; sub.x += (sub.x - at.x) * k; sub.z += (sub.z - at.z) * k; }
      y += (world.ground(at) + g.h + 2 + Math.sin(host.time * 0.5) * 1.2 - y) * (1 - Math.exp(-dt * 0.8));
      const p = world.stage.scene.position.clone(); world.place('whale', p.set(at.x, y, at.z), -turn);
      const home = plan.stops[count]; if (stage >= count) [1, 2, 3].forEach((i) => { const a = host.time * 0.12 + i * 2.1; world.place('pod' + i, p.set(home.x + Math.cos(a) * 21, world.ground(home) + 12 + i * 4, home.z - 14 + Math.sin(a) * 16), -(a + Math.PI) + Math.PI); });
      if (focusTo) { world.focus.at.set(home.x, world.ground(home) + 16, home.z - 8); world.focus.weight += (focusTo - world.focus.weight) * (1 - Math.exp(-dt)); }
    };
    return {
      title: 'Answer her, and follow', goal: () => (phase === 'sing' ? 'Sing it back' : stage < count ? 'Find the whale · ' + stage + ' of ' + count : 'Follow her home'), progress: () => stage / (count + 1),
      echoers: () => [{ id: 'whale', at, name: 'The whale', color: '#a8ccff', main: true, note: 62 }],
      nav: () => (phase === 'go' ? { ...at, h: 13 } : null),
      pad(hit) { if (phase === 'end') return true; if (talk.hit(hit.pad)) { world.ping(3, world.stage.scene.position.clone().set(sub.x, sub.y, sub.z), 0.8); return true; } return talk.active && hit.pad >= 8; },
      again: () => { talk.sing(); },
      frame(dt) {
        move(dt); talk.frame(dt);
        const n = echoOf(sub, at, 160), there = dist(at, goal()) < 3;
        if (phase === 'go') {
          call -= dt; if (call < 0) { call = 5.5; core.whale(50, n.pan, 0.3 + n.gain * 0.6, 1.3); host.after(0.7, () => core.whale(57, n.pan, 0.3 + n.gain * 0.5, 1.1)); over.pulse(n.rel, 0.4 + n.gain * 0.4, '#7fb8ff'); over.blip(at, '#a8ccff', true); world.flash('whale', 0.8); core.say('A whale calls, ' + whereWords(n.rel), false); }
          if (there && n.dist < 27) { if (stage < count) { phase = 'sing'; core.hold = true; world.focus.at.set(at.x, y, at.z); talk.begin(plan.phrases[stage]); } else if (!finale) meet(); }
        } else if (phase === 'sing') { world.focus.at.set(at.x, y, at.z); world.focus.weight += (0.45 - world.focus.weight) * (1 - Math.exp(-dt * 1.5)); }
        if (phase === 'go') world.focus.weight *= Math.exp(-dt * 2);
      },
      after: move,
      peek: () => ({ phase, stage, count, ...talk.peek() }),
    };
  },

  /* ---------- the sleeper ---------- */
  hadal(core) {
    const { host, plan, world, sub, over } = core, breath = host.audio.tone({ wave: 'noise', gain: 0, cutoff: 180, reverb: 0.8 }), deep = host.audio.tone({ wave: 'sine', freq: 41, gain: 0, reverb: 0.5 });
    core.allowed = 4; let wake = 0.08, most = 0, lives = 3, phase: 'creep' | 'sing' | 'eye' | 'lullaby' | 'end' = 'creep', hidden = false, focusTo = 0, taught = false, gateSung = -1;
    if (host.difficulty !== 'chill') host.hud({ lives, maxLives: 3 });
    host.setButtons(host.size.w < 480 ? { A: '?', B: '↻' } : { A: 'Where?', B: 'Again' }); over.sleeper.show = true;
    host.prompt('Low pads are loud. High pads are quiet.', { pads: [8, 9, 10, 11, 12, 13, 14, 15] });
    const rise = (v: number) => {
      if (phase === 'eye' || phase === 'lullaby' || phase === 'end') return;
      wake += v; most = Math.max(most, wake);
      if (wake < 1) return;
      wake = 0.2; core.slips += 2; host.audio.play('fx:sub-drop', { gain: 0.8 }); core.whale(38, 0, 1.4, 1.8); over.flash('#ff8a4a'); talk.stop(); gateSung = -1;
      sub.z = Math.min(6, sub.z + 24); sub.speed = 0; phase = 'creep'; core.hold = false; core.say('A roar rolls through the trench');
      if (host.difficulty !== 'chill') { lives--; host.hud({ lives, maxLives: 3 }); if (lives <= 0) { core.lose('It woke up', 'Ping with the top rows, or while it breathes out.'); return; } }
      host.banner('It stirred', 'Its breath pushed you back', 2); host.prompt('Ping while it breathes out: that hides you');
    };
    const talk = song(core, {
      from: () => (phase === 'lullaby' ? EYE : plan.gates[core.opened] ?? EYE), title: () => (phase === 'lullaby' ? 'It hums' : 'The stones hum'),
      light: (pad) => { if (phase === 'lullaby') { world.flash('crown', 1.2); return; } world.flash('rune' + core.opened + '-' + pad, 1.8); },
      done() {
        core.hold = false;
        if (phase === 'lullaby') { finish(); return; }
        const i = core.opened++; phase = 'creep'; core.refill(0.25); core.add(500); world.keep('gate' + i, 0); world.flash('gate' + i, 1.6); host.after(0.7, () => world.hide('gate' + i)); sparkle(core, [62, 69, 74, 81]);
        host.music.level('bells', (i + 1) * 0.4); host.banner(['First gate', 'Second gate', 'Last gate'][i], i < 2 ? 'Go on, slowly' : 'Do not stop now', 1.8); host.prompt(i < 2 ? 'Creep on. A fast engine is loud too.' : 'It is right ahead', { axes: ['F1'] });
      },
    });
    const finish = () => {
      phase = 'end'; core.hold = true; host.prompt(null); host.music.level('air', 1.5); host.music.level('bells', 1.3); core.add(1000); if (most < 0.65) host.achieve('tiptoe');
      host.banner('It sings along', 'And the whole trench lights up', 3.6); over.flash('#b79bff');
      [50, 57, 62, 69, 74, 81].forEach((n, i) => host.after(i * 0.45, () => { core.whale(n, (i % 3) - 1, 0.7, 1.8); core.note(n + 12, { gain: 0.5 }); world.ping(i % 3, world.focus.at.clone(), 0.55); }));
      host.after(6, () => core.win('Good night, giant', most < 0.65 ? 'It never even turned over.' : 'Try the top rows: they are almost silent.', [{ label: 'Loudest moment', value: Math.round(Math.min(1, most) * 100) + '%' }]));
    };
    const scene = (dt: number) => {
      const open = phase === 'end' ? 0.55 : phase === 'eye' || phase === 'lullaby' ? 1 : 0; world.eye.open += (open - world.eye.open) * (1 - Math.exp(-dt * 0.9)); world.eye.look = Math.sin(host.time * 0.5) * 0.35;
      world.bloomField += ((phase === 'end' ? 1 : 0) - world.bloomField) * (1 - Math.exp(-dt * 0.8)); world.focus.weight += (focusTo - world.focus.weight) * (1 - Math.exp(-dt * 1.1));
    };
    return {
      title: 'It is asleep. Keep it that way.', goal: () => (phase === 'sing' || phase === 'lullaby' ? 'Hum it back' : phase === 'creep' ? 'Gates ' + core.opened + ' of 3' : 'Hold still'), progress: () => core.opened / 4 + (phase === 'end' ? 0.25 : 0),
      echoers: () => [...plan.gates.map((at, i) => ({ id: 'gate' + i, at, name: 'A gate', color: '#b79bff', main: i === core.opened, note: i === core.opened ? 57 : undefined })).slice(core.opened), ...(core.opened > 2 ? [{ id: 'crown', at: EYE, name: 'Something enormous', color: '#ffb45c', main: true, note: 50 }] : [])],
      nav: () => (phase !== 'creep' ? null : core.opened < 3 ? { ...plan.gates[core.opened], h: 9 } : { x: 0, z: -262, h: 13 }),
      pad(hit) { if (phase === 'end' || phase === 'eye') return true; if (talk.hit(hit.pad)) { rise(disturb(rowOf(hit.pad), hidden, host.difficulty) * 0.3); return true; } return talk.active && hit.pad >= 8; },
      pinged(_pad, row) {
        const v = disturb(row, hidden, host.difficulty); rise(v);
        if (hidden && row < 2) core.say('Hidden in its breath', false); else if (v > 0.1) { core.say('It stirs. That was loud', false); core.note(36, { id: 'synth:reese-bass', gain: 0.4, duration: 0.8 }); }
      },
      again: () => talk.sing(),
      frame(dt) {
        const b = host.music.beat, out = breathOut(b), k = ((b % 4) + 4) % 4, swell = Math.sin((Math.PI * k) / 4);
        if (out !== hidden) { hidden = out; if (out) core.say('It breathes out. Loud pings are hidden now', false); }
        breath.set({ gain: phase === 'end' ? 0.03 : out ? 0.03 + swell * 0.15 : 0.008 + swell * 0.02, cutoff: out ? 240 + swell * 260 : 700 }, 0.15); deep.set({ gain: 0.05 + (out ? swell * 0.09 : 0) }, 0.15);
        if (host.axis('F1') > 0.72 && !out && !core.hold && phase === 'creep') { rise(dt * 0.05); if (!taught && wake > 0.4) { taught = true; host.prompt('The engine is loud. Ease F1 back.', { axes: ['F1'] }); } }
        wake = Math.max(0.04, wake - dt * 0.04); Object.assign(over.sleeper, { wake, hidden, breath: k / 4 });
        scene(dt); talk.frame(dt);
        const gate = plan.gates[core.opened];
        if (phase === 'creep' && gate && gateSung !== core.opened && dist(sub, gate) < 22) { gateSung = core.opened; phase = 'sing'; core.hold = true; talk.begin(plan.runes[core.opened]); }
        if (phase === 'creep' && !gate && sub.z < -246) {
          phase = 'eye'; core.hold = true; over.sleeper.show = false; host.prompt(null); focusTo = 0.8; world.focus.at.set(EYE.x, floorAt('hadal', plan.seed, 0, EYE.z + 24) + 19, EYE.z); world.focus.back = 12;
          host.audio.play('fx:sub-drop', { gain: 0.6 }); host.after(0.6, () => host.banner('It was never asleep', 'It was waiting for an answer', 3.2)); host.after(4, () => { phase = 'lullaby'; talk.begin(plan.lullaby); });
        }
      },
      after: scene,
      peek: () => ({ phase, opened: core.opened, wake, hidden, lives, ...talk.peek() }),
    };
  },
};
