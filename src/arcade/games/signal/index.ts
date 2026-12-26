/** Signal Lost: five nights at a listening station. Sets the room, then lets the chapter's puzzles follow one another. */
import type { CreateGame, PadLook } from '../../types';
import { hard, makeNight, SCALE, starsFor, toFreq, type ChapterId } from './logic';
import { PROGRAMMES, answers, beam, choice, digits, figures, morse, reply, switchboard, torn, tuning, type Desk, type Phase } from './phases';
import { createScene, doodle } from './scene';
import { homeSong, nightSong } from './song';

const createGame: CreateGame = async (host) => {
  const id = host.level as ChapterId, night = makeNight(id, host.difficulty, host.rng), scene = createScene(host), { view } = scene;
  await host.audio.preload(['kit:acoustic', 'fx:camera', 'fx:wind-chimes']);
  const wind = host.audio.tone({ wave: 'noise', gain: 0.006, cutoff: 240 }), hum = host.audio.tone({ wave: 'triangle', freq: 100, gain: 0.006, cutoff: 300 });
  let at = -1, phases: Phase[] = [], score = 0, stopped = false, waiting = false, run = 0, left = 0, ending: 'answer' | 'silence' | null = null, look: Record<number, PadLook> = {};

  const desk: Desk = {
    host, night, scene, slips: 0, hints: 0, get playing() { return left > 0; },
    say(words) { if (words) host.caption(words); },
    slip(words) { desk.slips++; host.caption(words); host.audio.play('kit:acoustic', { note: 41, gain: 0.4 }); },
    good(points = 100) { score += points; host.hud({ score: Math.round(score) }); },
    write(...lines) { view.page = { lines, born: host.time }; },
    next(wait = 1.5) { if (waiting) return; waiting = true; host.after(wait, () => { waiting = false; go(at + 1); }); },
    tone(f, seconds, gain = 0.2, pan = 0) { const t = host.audio.tone({ wave: 'sine', freq: f, gain, pan, reverb: 0.15 }); host.after(seconds, () => t.stop(0.03)); },
    note(which, step, o = {}) { host.audio.play(which, { note: SCALE[step] + (o.up ?? 0), gain: o.gain ?? 0.5, pan: o.pan, duration: o.duration ?? 0.4, reverb: 0.4, delay: 0.12 }); },
    hush(level) { for (const part of ['keys', 'low', 'far', 'drops']) host.music.level(part, level); },
    play(steps, done) { const mine = ++run; left = steps.length; for (const s of steps) host.after(s.at, () => { if (mine !== run) return; s.go(); }); host.after(Math.max(...steps.map((s) => s.at)) + 0.35, () => { if (mine !== run) return; left = 0; done?.(); }); },
    pads(next) { look = next; host.setPads(look); },
  };
  const go = (to: number) => {
    phases[at]?.end?.(); run++; left = 0; at = to; const p = phases[at];
    if (!p) { finish(); return; }
    view.sheet = null; host.hud({ goal: p.goal, progress: at / phases.length }); p.start();
  };
  const finish = () => {
    if (stopped) return; stopped = true;
    const stars = starsFor(desk.slips, desk.hints, host.difficulty); score += Math.max(0, 1000 - desk.slips * 60 - desk.hints * 120);
    if (!desk.slips && !desk.hints) host.achieve('by-ear');
    host.hud({ score: Math.round(score), progress: 1 });
    const words: Record<ChapterId, [string, string]> = { shift: ['First night done', 'Tomorrow, listen for a music box.'], box: ['The lullaby is whole', 'The end of one strip is the start of the next.'], key: ['Message received', 'Say the beeps aloud: short is “di”, long is “dah”.'], lark: ['Lark Two came home', 'Small turns keep the tone steady.'], last: [ending === 'answer' ? 'The Answer' : 'The Silence', ending === 'answer' ? 'There is another ending, for those who only listen.' : 'There is another ending, for those who reply.'] };
    host.finish({ win: true, stars, score: Math.round(score), headline: words[id][0], stats: [{ label: 'Slips', value: String(desk.slips) }, { label: 'Hints', value: String(desk.hints) }, ...(id === 'last' ? [{ label: 'Endings found', value: ((host.load<string[]>('endings') ?? []).length || 1) + ' of 2' }] : [])], tip: words[id][1] });
  };
  /** The last page. The room itself tells it. */
  const end = (answer: boolean) => {
    ending = answer ? 'answer' : 'silence'; host.save('endings', [...new Set([...(host.load<string[]>('endings') ?? []), ending])]); host.achieve(ending); view.sheet = null; waiting = true; view.scope.title = '';
    if (answer) {
      desk.write('I played it, once.', 'And everyone who was ever lost on this band played it back.', 'Good night, Edda. We hear you.'); host.banner('You answer', undefined, 2); fade = { snow: 0, aurora: 1, dawn: 0, lamp: 0.75 }; host.music.play(homeSong(false), { loop: true }); view.scope.hum = 1;
      host.after(4, () => host.caption('Hundreds of voices join in')); host.after(6, () => host.banner('The whole band sings', 'And the sky with it', 3.5));
    } else {
      desk.write('I switched it off.', 'The snow had been singing all along.', 'In the morning, the last page was written. Not by me.'); host.banner('You switch it off', undefined, 2); fade = { snow: 0.15, aurora: 0, dawn: 1, lamp: 0 }; power = 0; host.music.play(homeSong(true), { loop: true }); hum.set({ gain: 0 }, 1);
      host.after(4, () => host.caption('Wind, and very softly, her tune')); host.after(6, () => host.banner('Morning', 'Quiet is an answer too', 3.5));
    }
    host.after(10.5, () => { waiting = false; at = phases.length; finish(); });
  };
  let fade = { snow: 1, aurora: 0, dawn: 0, lamp: 1 }, power = 1;

  const s = night.stations, small = hard(host.difficulty);
  const page = (...lines: string[]) => () => desk.write(...lines);
  const story: Record<ChapterId, () => Phase[]> = {
    shift: () => [
      tuning(desk, [{ station: s[0], programme: PROGRAMMES.weather, found: page('Weather for the outer islands:', 'gale, snow, then more snow.') }], { goal: 'Find the weather service' }),
      tuning(desk, [{ station: s[1], programme: PROGRAMMES.whistle, found: page('A whistler. No ship near.', 'Edda underlined this one twice.') }, { station: s[2], programme: PROGRAMMES.numbers, found: page('A voice that counts.', 'Every winter, the same night.') }], { goal: 'Two more are out there', first: 'Two more. K1 finds them, K2 sharpens.' }),
      digits(desk, 'pips'),
      tuning(desk, [{ station: s[3], programme: PROGRAMMES.call, found: page('Somebody breathes in.', '“Good evening, Kestrel Point.”') }], { goal: 'Tune to ' + toFreq(night.code).toFixed(2), first: 'The numbers are a place. Tune to ' + toFreq(night.code).toFixed(2) + '.' }),
    ],
    box: () => [
      tuning(desk, [{ station: s[0], programme: PROGRAMMES.box, found: page('A music box, far out at sea,', 'with nobody there to wind it.') }], { goal: 'Find the music box' }),
      figures(desk), torn(desk),
      answers(desk, [night.answer], { goal: 'Finish the lullaby', id: 'synth:music-box', up: 12, who: 'The last line', end: ['I played the last line.', 'The box stopped, as if it was listening.'] }),
    ],
    key: () => [
      tuning(desk, [{ station: s[0], programme: PROGRAMMES.key, found: page('Somebody keys by hand.', 'Slowly, as if for a beginner.') }], { goal: 'Find the morse key' }),
      morse(desk), reply(desk),
    ],
    lark: () => [
      tuning(desk, [{ station: s[0], programme: PROGRAMMES.pilot, found: page('Lark Two, a mail plane.', 'Lost in snow, this night, in 1962.') }], { goal: 'Find the pilot' }),
      switchboard(desk), beam(desk),
    ],
    last: () => [
      digits(desk, 'wrong note'),
      tuning(desk, [{ station: s[1], programme: PROGRAMMES.far, found: page('Very far away.', 'It knows our songs.') }], { goal: 'Tune to ' + toFreq(night.code).toFixed(2), first: 'Tune to ' + toFreq(night.code).toFixed(2) }),
      answers(desk, night.echoes, { goal: 'Talk with it', id: 'synth:theremin', up: 0, who: 'It sings', end: ['It learns from me.', 'Or I from it.', 'Now it waits.'], each: (i) => { view.aurora = 0.12 * (i + 1); fade.aurora = 0.12 * (i + 1); } }),
      choice(desk, end),
    ],
  };
  phases = story[id]();
  const opening: Record<ChapterId, string[]> = {
    shift: ['Kestrel Point, 14 January 1986.', 'Edda Voss kept this book for twenty years.', 'Tonight it is mine.'], box: ['Second night. The wind sings in the mast.', 'Something else sings too.'], key: ['Third night. The heater ticks.', 'No: that is not the heater.'], lark: ['Fourth night. Worst storm so far.', 'A voice says my call sign.'], last: ['Last night of the shift.', 'Edda\'s tune is back on the air.', 'One note is wrong each time.'],
  };
  host.setButtons({ A: 'Hint', B: 'Again' }); host.hud({ score: 0, progress: 0, goal: 'Night ' + (['shift', 'box', 'key', 'lark', 'last'].indexOf(id) + 1) + ' of 5' });
  host.music.play(nightSong(), { loop: true }); desk.hush(0.8); desk.write(...opening[id]); host.banner(host.meta.levels.find((l) => l.id === id)?.name ?? '', 'Winter 1986', 2.6); view.lamp = 0; view.power = 0; desk.pads({});
  host.after(0.5, () => host.audio.play('fx:camera', { gain: 0.25 })); host.after(small ? 3 : 3.4, () => { if (at < 0) go(0); });
  let clock = 0;
  view.doodle = doodle(['shift', 'box', 'key', 'lark', 'last'].indexOf(id), () => host.time - view.page.born - 0.8);

  return {
    frame(dt) {
      if (dt > 0) {
        clock += dt; const to = 1 - Math.exp(-dt * 0.7), on = clock > 0.5 ? 1 : 0;
        view.lamp += (fade.lamp * on - view.lamp) * (1 - Math.exp(-dt * (fade.lamp ? 5 : 1.6))); view.power += ((clock > 1.4 ? power : 0) - view.power) * (1 - Math.exp(-dt * 3)); view.aurora += (fade.aurora - view.aurora) * to; view.dawn += (fade.dawn - view.dawn) * to * 0.6; if (id !== 'lark') view.snow += (fade.snow - view.snow) * to;
        wind.set({ gain: 0.004 + 0.007 * view.snow * (1 + Math.sin(clock * 0.6) * 0.6), cutoff: 210 + 160 * Math.sin(clock * 0.37) }, 0.3);
        if (!stopped) phases[at]?.frame?.(dt);
      }
      scene.frame(dt);
    },
    pad(hit) { if (!stopped && !waiting) phases[at]?.pad?.(hit); },
    button(b, down) {
      if (!down || stopped || waiting) return; const p = phases[at]; if (!p) return;
      if (b === 'B') p.again?.(); else { desk.hints++; p.hint(); }
    },
    resize() { scene.resize(); }, quality() { scene.resize(); },
    destroy() { phases[at]?.end?.(); wind.stop(); hum.stop(); },
    peek() { const p = phases[at]; return { chapter: id, phase: at, waiting, stopped, slips: desk.slips, hints: desk.hints, ending, freq: Math.round(view.freq * 1000) / 1000, ...(p && !waiting && !stopped ? p.peek() : { kind: 'wait' }) }; },
  };
};
export default createGame;
