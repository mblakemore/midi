/** World Tour: connects the rules (logic.ts), the songs, the 3D stage and the pads. */
import { PPQ, type FxId, type NoteEvent } from '../../../types';
import { parseChord } from '../../../music/notation';
import type { CreateGame, GameHost, PadHit, PadLook, Song } from '../../types';
import { Highway, cellAt, CUE_NAMES, type Item, type Lane } from './highway';
import { meta } from './meta';
import { Judge, planShow, rehearsalParts, rehearsalSong, RULES, Show, slice, vamp, WaitRun, type Err, type RehearseMode, type TourNote } from './logic';
import { Overlay, type OverlayState } from './overlay';
import { getSong, melodyOf, padsOf } from './songs';
import { PLAY_SHOT, v3, World } from './world';

const LIVE: Record<string, FxId[]> = { edinburgh: ['echoout', 'reverbwash'], kyoto: ['reverbwash', 'gate'], mexico: ['stutter', 'echoout'], london: ['echoout', 'gate'], vienna: ['reverbwash', 'stutter'], moscow: ['gate', 'stutter'], stlouis: ['wobble', 'echoout'], paris: ['stutter', 'gate'] };
const LIVE_NAME: Partial<Record<FxId, string>> = { echoout: 'Echo', reverbwash: 'Wash', gate: 'Gate', stutter: 'Stutter', wobble: 'Wobble' };
const FX_SOUND = ['fx:impact', 'fx:laser-big', 'fx:party-horn', 'fx:hey'];
const SHOT_CITY = { pos: v3(0, 8.4, 8), look: v3(0, 8.6, -60) }, SHOT_END = { pos: v3(0, 7.6, 13), look: v3(0, 6.6, -30) };
type Mode = 'menu' | 'listen' | 'rehearse' | 'show' | 'over';

const createGame: CreateGame = async (host: GameHost) => {
  const song = getSong(host.level), colors: [string, string] = [song.color, song.color2], tunePads = padsOf(song), rule = RULES[host.difficulty];
  const world = new World(host, song.id, colors), road = new Highway(world.s.scene, tunePads.pads, colors, host.palette.font), overlay = new Overlay(host, colors);
  road.setTempo(song.bpm * rule.rate, song.beats);
  const parts = rehearsalParts(song), whole = rehearsalSong(song), learned: boolean[] = parts.map(() => false);
  host.audio.preload([...FX_SOUND, 'fx:crowd-cheer', 'fx:applause', 'fx:right-ding', 'fx:ta-da', song.band.kit, 'kit:acoustic']).catch(() => {});

  let mode: Mode = 'menu', show: Show | null = null, beat = 0, held = false, fxOn: FxId | null = null, prompted = '', guide = -1, padKey = '', flying: { at: number; fn: () => void }[] = [], finishing = false, early = 0, late = 0, crowdGain = 0;
  /* rehearsal */
  let part = 0, how: RehearseMode = 'wait', hearing = false, run: WaitRun | null = null, judge: Judge | null = null, from = 0, band: { t: number; e: NoteEvent; p: Song['parts'][number] }[] = [], bandAt = 0, rest = 0;
  const crowdNoise = host.audio.tone({ wave: 'noise', freq: 700, gain: 0.004, cutoff: 700, reverb: 0.2 });
  const err: Err = (b) => host.music.error(0, b), soon = (seconds: number, fn: () => void) => { flying.push({ at: host.time + seconds, fn }); };
  const say = (text: string | null, o: Parameters<GameHost['prompt']>[1] = {}) => { const key = text + JSON.stringify(o); if (key !== prompted) { prompted = key; host.prompt(text, o); } };
  const look = (l: PadLook) => l;
  const notePads = (glow: number[] = []): Record<number, PadLook> => Object.fromEntries(Object.entries(tunePads.pads).map(([i, p]) => [i, look({ label: p.label, color: p.color, sound: p.action, hold: true, volume: 0.95, glow: glow.includes(Number(i)) })]));
  let fxLive = false;
  const letGo = () => { if (fxOn) host.audio.fx(fxOn, 0.01); fxOn = null; fxLive = false; };
  const setPads = (key: string, make: () => Record<number, PadLook>) => { if (key !== padKey) { padKey = key; host.setPads(make()); } };
  const speed = () => 0.5 + host.axis('F1') * 0.6;
  const at = (pad: number) => world.project(cellAt(pad));

  /* ---------- the choice before the show ---------- */
  const menu = document.createElement('div');
  menu.style.cssText = 'position:absolute;display:none;flex-direction:column;align-items:center;justify-content:center;gap:clamp(10px,2vh,20px);text-align:center;padding:12px;box-sizing:border-box;font-family:var(--font-display);color:#fff;text-shadow:0 2px 14px rgb(0 0 0 / .7);pointer-events:none';
  const line = (text: string, css: string) => { const e = document.createElement('div'); e.textContent = text; e.style.cssText = css; menu.append(e); };
  line(song.city, 'font-weight:850;font-size:clamp(44px,8vw,104px);line-height:.95;letter-spacing:-.02em');
  line(song.title, 'font-weight:750;font-size:clamp(20px,2.8vw,36px);color:#ffe9a8');
  line(song.by, 'font-weight:550;font-size:clamp(13px,1.3vw,16px);opacity:.9;margin-top:-8px');
  const row = document.createElement('div'); row.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-top:clamp(4px,3vh,34px);pointer-events:auto'; menu.append(row);
  const CHOICES = [{ label: 'Play the show', key: 'Pad 1' }, { label: 'Learn it', key: 'Pad 2' }, { label: 'Hear it', key: 'Pad 3' }];
  CHOICES.forEach((c, i) => {
    const b = document.createElement('button'), small = document.createElement('small'); b.type = 'button'; b.dataset.choice = String(i); b.append(c.label, small); small.textContent = c.key;
    b.style.cssText = 'display:grid;gap:3px;min-width:clamp(96px,12vw,170px);padding:12px 18px;border-radius:18px;border:2px solid ' + (i ? 'rgb(255 255 255 / .35)' : song.color) + ';background:' + (i ? 'rgb(12 9 30 / .78)' : 'color-mix(in srgb,' + song.color + ' 62%,#120c28)') + ';color:#fff;font:750 clamp(15px,1.4vw,20px)/1.15 var(--font-display);cursor:pointer';
    small.style.cssText = 'font-size:12px;font-weight:600;opacity:.85'; b.onclick = () => choose(i); row.append(b);
  });
  host.stage.append(menu);
  const placeMenu = () => { const f = host.safe; Object.assign(menu.style, { left: f.x + 'px', top: f.y + 'px', width: f.w + 'px', height: f.h + 'px' }); };

  function openMenu(first = false): void {
    mode = 'menu'; run = null; judge = null; hearing = false; host.music.setRate(1);
    host.music.play(vamp(song), { loop: true }); road.group.visible = false; menu.style.display = 'flex'; placeMenu();
    world.view(SHOT_CITY, 0.9, first); host.setAxes([]); host.setButtons({});
    const ready = learned.every(Boolean);
    setPads('menu', () => ({ 0: { label: 'Play', color: song.color, glow: true }, 1: { label: 'Learn', color: '#7ee787' }, 2: { label: 'Hear', color: '#22d3ee' } }));
    host.hud({ goal: song.title, progress: 0 }); say(ready ? 'You know every part. The crowd is waiting.' : 'New tune? Pad 2 teaches it. Pad 1 starts the show.', { pads: ready ? [0] : [0, 1] });
  }
  function choose(i: number): void { if (mode !== 'menu') return; host.audio.play('fx:right-ding', { gain: 0.35 }); menu.style.display = 'none'; if (i === 0) startShow(); else if (i === 1) startRehearsal(); else listen(); }
  function listen(): void {
    mode = 'listen'; judge = new Judge(parts.flatMap((p) => p.notes.map((n) => ({ ...n, state: 'wait' as const }))), 0.05, 0.05); from = 0;
    host.music.setRate(1); host.music.play(whole, { loop: false, countIn: 0, onEnd: () => openMenu() }); road.group.visible = true; road.setTempo(song.bpm, song.beats); world.view(PLAY_SHOT, 1.8);
    setPads('listen', () => notePads()); say('Listen and watch the wall. Any pad goes back.'); host.setButtons({ A: 'Back' });
  }

  /* ---------- rehearsal ---------- */
  function startRehearsal(): void { mode = 'rehearse'; road.group.visible = true; world.view(PLAY_SHOT, 1.8); host.setAxes([{ id: 'F1', label: 'Speed', initial: 0.5 }]); host.setButtons({ A: 'Hear this part', B: 'Go on stage' }); how = 'wait'; startPart(); }
  function startPart(): void {
    const p = parts[part]; hearing = false; rest = 0; run = null; judge = null; road.setTempo(song.bpm, song.beats);
    if (how === 'wait') {
      host.music.stop(); run = new WaitRun(p, song.beats === 2 ? 1 : 2); band = whole.parts.filter((x) => x.id !== 'guide').flatMap((x) => x.notes.map((e) => ({ t: e.t / PPQ, e, p: x }))).filter((x) => x.t >= p.start && x.t < p.end).sort((a, b) => a.t - b.t); bandAt = 0;
      say('Hit the glowing pad. The music waits for you.');
    } else playPart(true);
    rehearsalPads();
  }
  function playPart(mine: boolean): void {
    const p = parts[part]; run = null; hearing = !mine; from = p.start; judge = new Judge(p.notes.map((n) => ({ ...n, beat: n.beat - p.start, state: 'wait' as const })), 0.07, 0.17);
    host.music.setRate(speed()); host.music.play(slice(whole, p.start, p.end), { loop: false, countIn: song.beats, onEnd: () => endPart(mine) }); host.music.level('guide', mine ? 0.25 : 1);
    say(mine ? 'Now in time. F1 makes it slower or faster.' : 'Listen to this part.', mine ? { axes: ['F1'] } : {});
  }
  function endPart(mine: boolean): void {
    if (mode !== 'rehearse') return;
    if (!mine) { startPart(); return; }
    const a = judge?.accuracy() ?? 0, ok = a >= 0.65; rest = 1.7;
    if (ok) { learned[part] = true; world.confetti(); host.audio.play('fx:right-ding', { gain: 0.4 }); host.banner(a > 0.92 ? 'Perfect' : 'Got it', Math.round(a * 100) + '% in time', 1.4); if (learned.every(Boolean)) { host.achieve('rehearsed'); say('You know the whole tune. Hit "Go on stage"!', { pads: [15] }); } } else say(Math.round(a * 100) + '%. Nearly. Once more, or slower with F1.', { axes: ['F1'] });
    soon(1.7, () => { if (mode !== 'rehearse' || rest <= 0) return; if (ok) { const next = learned.findIndex((x) => !x); if (next < 0) { how = 'time'; part = (part + 1) % parts.length; } else { part = next; how = 'wait'; } } startPart(); });
  }
  function rehearsalPads(): void {
    const done = learned.every(Boolean), next = run?.waiting && run.next ? [run.next.pad] : [];
    setPads('reh' + how + part + done + next, () => ({ ...notePads(next), 12: { label: 'Hear it', color: '#22d3ee' }, 13: { label: how === 'wait' ? 'In time' : 'Wait', color: '#ffd23f' }, 14: { label: 'Next part', color: '#b9b2e8' }, 15: { label: 'Go on stage', color: song.color, glow: done } }));
  }
  function rehearsalKey(pad: number): void {
    if (pad === 12) { how = run ? 'wait' : how; playPart(false); rehearsalPads(); } else if (pad === 13) { how = how === 'wait' ? 'time' : 'wait'; startPart(); } else if (pad === 14) { part = (part + 1) % parts.length; how = learned[part] ? 'time' : 'wait'; startPart(); } else startShow();
  }

  /* ---------- the show ---------- */
  function startShow(): void {
    mode = 'show'; run = null; judge = null; hearing = false; rest = 0; early = late = 0; guide = -1; fxOn = null; menu.style.display = 'none';
    const plan = planShow(song, host.difficulty); show = new Show(plan, host.difficulty); beat = -0.2; show.beat = beat;
    road.group.visible = true; road.setTempo(song.bpm * rule.rate, song.beats); world.view(PLAY_SHOT, 1.3);
    host.music.setRate(rule.rate); host.music.play(plan.main, { loop: false }); host.music.queue(plan.bye, { at: 'end', loop: false }); setGuide();
    host.audio.play('fx:crowd-cheer', { gain: 0.42, reverb: 0.2 }); host.caption('The crowd cheers');
    host.setAxes([{ id: 'K1', label: 'Build', initial: 0 }]); host.setButtons({ A: 'Hey!', B: 'Live effect' }); host.banner(song.city, song.title, 2);
    host.hud({ score: 0, combo: 0, progress: 0, goal: song.title });
  }
  function setGuide(): void { const v = show && show.missRow >= 2 ? 0.9 : host.difficulty === 'chill' ? 0.4 : 0; if (v !== guide) { guide = v; host.music.level('guide', v); } }
  function stageFx(i: number, strong: boolean): void { if (i === 0) world.flame(strong ? 1.25 : 0.8); else if (i === 1) world.laser(); else if (i === 2) world.confetti(); else world.wave(); world.bump(strong ? 0.5 : 0.2); }
  function coach(s: Show): void {
    const p = s.plan, b = beat, build = p.builds.find((x) => !x.done && b >= x.from - 2), hold = p.holds.find((x) => !x.done && b >= x.from - 3), cue = p.cues.find((c) => !c.done && !c.missed && c.beat - b < 4 && c.beat - b > -0.3), first = s.judge.next(1)[0];
    if (s.phase === 'end') say('Last chord. Hit everything!');
    else if (s.phase === 'noise') say('Clap any pad on every beat. Make them want more!');
    else if (build) say(s.phase === 'build' ? 'Turn K1 to call the encore' : 'Turn K1. More turning, bigger drop', { axes: ['K1'] });
    else if (hold) say('Hold B when it lights up', { button: 'B' });
    else if (cue) say(CUE_NAMES[cue.pad - 12] + '! Top row, on the beat', { pads: [cue.pad] });
    else if (s.missRow >= 4) say('Lost? Wait for the next block to fill its frame.', { pads: first ? [first.pad] : [] });
    else if (b < p.introTo + 3) say('Hit each pad when its block fills the frame', { pads: first ? [first.pad] : [] });
    else say(null);
  }
  function showPads(s: Show): void {
    const ph = s.phase;
    if (ph === 'noise') setPads('noise', () => Object.fromEntries(Array.from({ length: 16 }, (_, i) => [i, look({ label: 'Clap', color: colors[(i + Math.floor(i / 4)) % 2], sound: { type: 'sound', instrumentId: song.band.kit, note: 39 }, volume: 0.8 })])));
    else if (ph === 'end') setPads('end', () => { const { root } = parseChord(song.home), minor = song.home.includes('m'); return Object.fromEntries(Array.from({ length: 16 }, (_, i) => [i, look({ label: i < 12 ? 'Big finish' : CUE_NAMES[i - 12], color: i % 2 ? colors[0] : colors[1], volume: 0.6, sound: i < 12 ? { type: 'chord', instrumentId: song.lead, root: 48 + root, quality: minor ? 'min' : 'maj', inversion: i % 3 } : { type: 'sound', instrumentId: 'kit:acoustic', note: 49 } })])); });
    else setPads('show', () => ({ ...notePads(), ...Object.fromEntries(CUE_NAMES.map((label, i) => [12 + i, look({ label, color: i % 2 ? colors[1] : colors[0], sound: { type: 'sound', instrumentId: FX_SOUND[i], note: 60 }, volume: 0.42 })])) }));
  }
  function end(s: Show): void {
    if (finishing) return;
    finishing = true; mode = 'over'; say(null); host.audio.filter(0.5);
    const { win, stars, accuracy } = s.result(), all = s.judge.notes;
    letGo();
    if (s.stopped) { host.music.stop(); host.audio.play('fx:vinyl-stop', { gain: 0.7 }); host.caption('The power goes off'); host.banner('Power cut', 'The crowd drifted away', 2.4); world.hype = 0; } else {
      world.view(SHOT_END, 1.1); world.flame(1.5); world.confetti(); world.fireworks(win ? 9 : 2, 0.36); host.audio.play('fx:crowd-cheer', { gain: 0.7 }); soon(0.8, () => host.audio.play('fx:applause', { gain: 0.55 })); host.caption('The crowd roars');
      host.banner(s.encore ? 'Thank you, ' + song.city + '!' : 'Good night, ' + song.city, s.encore ? 'What a night' : 'They clap politely', 2.6);
      // Chill always gets an encore; only one that was played for counts.
      if (s.encore && accuracy >= 0.5) { host.achieve('encore'); const won = new Set(host.load<string[]>('encores') ?? []); won.add(song.id); host.save('encores', [...won]); if (won.size >= meta.levels.length) host.achieve('passport'); }
      if (s.plan.builds.every((b) => b.fill > 0.9)) host.achieve('drop');
      if (s.plan.cues.every((c) => c.done)) host.achieve('pyro');
      if (win && !s.misses && host.difficulty !== 'chill') host.achieve('clean');
    }
    const bad = s.plan.marks.map((m, i) => { const to = s.plan.marks[i + 1]?.beat ?? s.plan.noise, inside = s.judge.notes.filter((n) => n.beat >= m.beat && n.beat < to); return { name: m.name, share: inside.length ? inside.filter((n) => n.state === 'miss').length / inside.length : 0 }; }).sort((a, b) => b.share - a.share)[0];
    const tip = s.stopped ? 'Pick "Learn it" first. The music waits for you there.' : bad && bad.share > 0.25 ? 'Rehearse the part "' + bad.name + '" once more.' : late > early * 2 && late > 6 ? 'You play a little late. Lean into the beat.' : early > late * 2 && early > 6 ? 'You rush a little. Let the block fill its frame.' : s.plan.builds.some((b) => b.fill < 0.5) ? 'Turn K1 during the builds for double points.' : 'Try the next difficulty, or the next city.';
    // "Take it to the studio": eight bars of four with the band, where the song is in four.
    if (song.beats !== 3) { const beats = 32, a = (s.plan.marks[2]?.beat ?? s.plan.introTo) * PPQ; host.offerJam({ name: song.title, bpm: Math.round(song.bpm), bars: beats / 4, notes: s.plan.main.parts.filter((p) => p.id !== 'helper' && p.id !== 'fx').flatMap((p) => p.notes.filter((n) => n.t >= a && n.t < a + beats * PPQ).map((n) => ({ ...n, t: n.t - a, d: Math.min(n.d, a + beats * PPQ - n.t), i: n.i ?? p.instrumentId, v: Math.min(1, Math.max(0.05, n.v * Math.min(1, p.volume * 1.5))) }))) }); }
    soon(s.stopped ? 2 : 2.3, () => {
      host.finish({ win, stars, score: s.score, headline: s.stopped ? 'The lights went out' : !win ? 'A rough night' : stars === 3 ? song.city + ' will never forget' : s.encore && accuracy >= 0.5 ? 'They wanted more' : 'A fine evening', tip,
        stats: [{ label: 'In time', value: Math.round(accuracy * 100) + '%' }, { label: 'Perfect', value: s.judge.count('perfect') + ' of ' + all.length }, { label: 'Best streak', value: String(s.best) }, { label: 'Encore', value: s.encore ? 'Yes' : 'No' }] });
    });
    soon(6, () => { host.music.setRate(1); host.music.play(vamp(song), { loop: true }); });
  }

  /* ---------- pads and buttons ---------- */
  function word(pad: number, kind: string, off: number, center = false): void {
    const p = center ? world.project(v3(0, 2.9, 0)) : at(pad), c = kind === 'perfect' ? '#7ee787' : kind === 'good' ? '#ffffff' : kind === 'early' || kind === 'late' ? '#ffc861' : '#ff8f9a';
    overlay.pop(p.x, p.y - 34, kind === 'perfect' ? 'Perfect' : kind === 'good' ? (Math.abs(off) < rule.good * 0.7 ? 'Good' : off < 0 ? 'Good, early' : 'Good, late') : kind === 'early' ? 'Too early' : kind === 'late' ? 'Too late' : 'Miss', c, kind === 'perfect' ? 25 : 21);
  }
  function pad(hit: PadHit): void {
    if (mode === 'menu') { if (hit.pad < 3) choose(hit.pad); return; }
    if (mode === 'listen') { if (host.music.beat > 0.5) openMenu(); return; }
    if (mode === 'over') { if (!finishing || host.time) world.firework(host.rng.range(-16, 16), world.mood.indoor ? 9 : host.rng.range(12, 20)); return; }
    if (mode === 'rehearse') {
      if (hit.pad > 11) { rehearsalKey(hit.pad); return; }
      const color = tunePads.pads[hit.pad]?.color, p = at(hit.pad); if (!color) return;
      if (run) { const r = run.hit(hit.pad); road.press(hit.pad, r === 'right'); if (r === 'right') { overlay.burst(p.x, p.y, color, true); world.hype = Math.min(1, world.hype + 0.03); } else if (r === 'wrong' && run.next) { const q = at(run.next.pad); overlay.pop(q.x, q.y - 34, 'This one', '#ffc861', 21); } } else if (judge && !hearing) { const r = judge.hit(hit.pad, (b) => host.music.error(hit.ago, b)); road.press(hit.pad, !!r.note); if (r.note) overlay.burst(p.x, p.y, color, r.kind === 'perfect'); if (r.kind !== 'stray') word(hit.pad, r.kind, r.off); }
      return;
    }
    const s = show; if (!s) return;
    const r = s.hit(hit.pad, (b) => host.music.error(hit.ago, b)), p = at(hit.pad), color = tunePads.pads[hit.pad]?.color ?? colors[0];
    road.press(hit.pad, r.kind !== 'stray' && r.kind !== 'early' && r.kind !== 'late');
    if (r.kind === 'perfect' || r.kind === 'good') { overlay.burst(p.x, p.y, color, r.kind === 'perfect'); word(hit.pad, r.kind, r.off); if (r.kind === 'good') { if (r.off < 0) early++; else late++; } world.bump(0.12); if (s.combo > 0 && s.combo % 25 === 0) { const q = world.project(v3(0, 5.2, 0)); overlay.pop(q.x, q.y, s.combo + ' in a row!', '#ffe27a', 38); world.wave(); } }
    else if (r.kind === 'early' || r.kind === 'late') word(hit.pad, r.kind, r.off);
    else if (r.kind === 'cue') { stageFx(hit.pad - 12, true); overlay.pop(p.x, p.y - 34, CUE_NAMES[hit.pad - 12] + '!', '#ffe27a', 28); overlay.burst(p.x, p.y, colors[0], true); }
    else if (r.kind === 'fx') { if (hit.pad > 11) stageFx(hit.pad - 12, false); }
    else if (r.kind === 'clap') { const q = world.project(v3(0, 1.4, 0)); overlay.burst(q.x, q.y, colors[0], true); overlay.pop(q.x, q.y - 40, 'Hey!', '#ffe27a', 30); world.bump(0.3); }
    else if (r.kind === 'finale') { const q = world.project(v3(0, 2.6, 0)); overlay.burst(q.x, q.y, colors[0], true); word(0, r.off < 0.06 ? 'perfect' : 'good', 0, true); world.flame(1.5); world.laser(); }
    else if (s.phase === 'end') { overlay.burst(p.x, p.y, colors[hit.pad % 2], false); if (hit.pad % 5 === 0) world.firework(host.rng.range(-16, 16), world.mood.indoor ? 9 : 15); }
    setGuide();
  }

  function events(s: Show): void {
    for (const e of s.update(beat, err, held)) {
      if (e.type === 'miss') { word(e.note.pad, 'miss', 0); setGuide(); }
      else if (e.type === 'drop') {
        host.audio.filter(0.5); const f = e.build.fill;
        if (f > 0.3) { world.flame(0.9 + f * 0.5); world.bump(0.9); world.laser(); if (f > 0.9) { world.confetti(); world.fireworks(4, 0.3); } host.audio.play('fx:crowd-cheer', { gain: 0.3 + 0.3 * f }); host.banner(f > 0.9 ? 'Massive drop' : 'Drop!', f > 0.9 ? 'Double points' : undefined, 1.3); }
      } else if (e.type === 'hold-end') { if (e.hold.held > 0.2) { world.wave(); const q = world.project(v3(-3.4, 1.4, 0)); overlay.pop(Math.max(70, q.x), q.y, e.hold.held > 0.75 ? 'Beautiful!' : 'Nice', '#ffe27a', 26); } }
      else if (e.type === 'warning') { host.banner('Win them back', 'The crowd is leaving', 1.8); host.audio.play('fx:crickets', { gain: 0.5 }); host.caption('Crickets'); }
      else if (e.type === 'encore') { if (e.earned) { host.music.queue(s.plan.encore, { at: 'end', loop: false }); host.banner('Encore!', 'They want one more', 2); host.audio.play('fx:crowd-cheer', { gain: 0.6 }); host.caption('Encore! Encore!'); world.wave(); } else host.banner('Last chord', 'No encore tonight', 1.6); setGuide(); }
      else if (e.type === 'stopped' || e.type === 'over') end(s);
    }
  }

  openMenu(true);
  const EMPTY: OverlayState = { hype: null, encore: null, fever: false, build: null, hold: null, lesson: null, pulse: 0 };
  return {
    frame(dt) {
      const now = host.time; for (const f of flying.filter((x) => x.at <= now)) f.fn(); flying = flying.filter((x) => x.at > now);
      const items: Item[] = [], lanes: Lane[] = [], state: OverlayState = { ...EMPTY }, push = (n: TourNote) => { items.push({ id: 'n' + n.id, beat: n.beat, len: n.len, pad: n.pad, kind: 'note', state: n.state === 'wait' ? 'wait' : n.state === 'miss' ? 'miss' : 'hit' }); };
      let tempo = host.music.bpm;
      if (mode !== 'over' && !(mode === 'rehearse' && run)) beat = host.music.playing ? host.music.beat : beat + (dt * tempo) / 60; else if (mode === 'over') beat += (dt * song.bpm) / 60;
      if (mode === 'show' && show) {
        const s = show, p = s.plan; events(s); showPads(s); coach(s);
        const b = s.activeBuild(), nextB = p.builds.find((x) => !x.done && x.from - beat < 4 && x.to > beat), h = p.holds.find((x) => !x.done && x.from - beat < 3 && x.to > beat);
        if (b) host.audio.filter(0.5 + 0.38 * b.fill);
        const live = s.activeHold();
        // The effect follows the button. In a marked place it lets go by itself, so the next phrase is clean.
        if (held && !fxOn) { fxOn = LIVE[song.id][Math.max(0, live ? p.holds.indexOf(live) : p.holds.findIndex((x) => !x.done)) % 2]; fxLive = !!live; host.audio.fx(fxOn, 6); }
        if (fxOn && live) fxLive = true;
        if (fxOn && fxLive && !live) { letGo(); held = false; }
        for (const n of s.judge.notes) if (n.beat - beat < 8 && n.beat - beat > -2) push(n);
        for (const c of p.cues) items.push({ id: 'c' + c.beat, beat: c.beat, len: 0, pad: c.pad, kind: 'cue', state: c.done ? 'hit' : c.missed ? 'miss' : 'wait' });
        for (const c of p.claps) items.push({ id: 'k' + c.beat, beat: c.beat, len: 0, pad: -1, kind: 'clap', state: c.done ? 'hit' : c.missed ? 'miss' : 'wait' });
        if (s.encore !== null) items.push({ id: 'end', beat: s.finale, len: 0, pad: -1, kind: 'finale', state: s.finaleHit ? 'hit' : 'wait' });
        items.sort((x, y) => x.beat - y.beat);
        for (const x of p.holds) if (!x.done && x.from - beat < 8) lanes.push({ from: x.from, to: x.to, side: -1, fill: x.held, live: x === live });
        for (const x of p.builds) if (!x.done && x.from - beat < 8) lanes.push({ from: x.from, to: x.to, side: 1, fill: x.fill, live: x === b });
        state.hype = s.hype; state.encore = s.encore; state.fever = beat < s.feverTo;
        if (nextB) state.build = { fill: nextB.fill, left: nextB.to - beat, soon: nextB.from - beat }; if (h) state.hold = { held: h.held, left: h.to - beat, soon: h.from - beat, down: held, name: LIVE_NAME[LIVE[song.id][p.holds.indexOf(h) % 2]] ?? 'Hold' };
        const ph = s.phase, e = ph === 'intro' ? 0.35 : ph === 'noise' ? 0.55 : ph === 'build' ? 0.4 + 0.5 * p.builds[p.builds.length - 1].fill : ph === 'encore' || ph === 'end' ? 1 : 0.35 + 0.18 * Number(song.passes.join('')[Math.min(song.passes.join('').length - 1, Math.max(0, Math.floor((beat - p.introTo) / song.beats)))]);
        world.energy += (e * (0.55 + 0.45 * s.hype) - world.energy) * Math.min(1, dt * 3); world.fever += ((beat < s.feverTo ? 1 : 0) - world.fever) * Math.min(1, dt * 4); world.hype = s.hype;
        const total = s.encore === false ? p.byeAt : p.finale, mark = [...p.marks].reverse().find((m) => beat >= m.beat - 0.5), name = ph === 'intro' ? song.title : ph === 'noise' ? 'Make some noise' : ph === 'build' ? 'One more?' : ph === 'encore' ? 'Encore' : ph === 'end' ? 'Finale' : (mark?.name ?? song.title);
        host.hud({ score: s.score, combo: s.combo, progress: Math.round(Math.max(0, Math.min(1, beat / total)) * 200) / 200, goal: name });
        tempo = host.music.bpm;
      } else if (mode === 'rehearse') {
        const p = parts[part]; let progress = 0;
        if (run) {
          tempo = song.bpm * speed(); const [a, b] = rest > 0 ? [run.pos, run.pos] : run.advance((dt * tempo) / 60), t0 = host.music.timeOf(0);
          for (; bandAt < band.length && band[bandAt].t < b + (run.waiting ? 0.01 : 0); bandAt++) { const x = band[bandAt]; if (x.t < a - 0.5) continue; host.audio.play(x.e.i ?? x.p.instrumentId, { note: x.e.n, velocity: x.e.v, gain: x.p.volume, pan: x.p.pan, reverb: x.p.reverb, duration: Math.min(2, (x.e.d / PPQ) * (60 / tempo)), time: t0 + Math.max(0, ((x.t - a) * 60) / tempo) }); }
          beat = run.pos; p.notes.forEach(push); progress = (run.pos - p.start) / (p.end - p.start);
          if (run.done && rest <= 0) { rest = 1.5; host.audio.play('fx:right-ding', { gain: 0.4 }); host.banner(run.wrong ? 'That is it' : 'Flawless', 'Now play it in time', 1.3); how = 'time'; soon(1.5, () => { if (mode === 'rehearse' && rest > 0) startPart(); }); }
        } else if (judge) {
          judge.sweep(err); if (hearing) auto(); judge.notes.forEach(push); progress = beat / Math.max(1, p.end - p.start);
        }
        rehearsalPads();
        world.energy += (0.32 - world.energy) * Math.min(1, dt * 2); world.fever *= 0.9; world.hype += (0.35 - world.hype) * Math.min(1, dt * 0.4);
        state.lesson = { title: 'Part ' + (part + 1) + ': ' + p.name, sub: hearing ? 'Listen' : (run ? 'The music waits for you' : 'In time') + ' at ' + Math.round(speed() * 100) + '% speed', parts: parts.length, at: part, passed: learned, progress };
        host.hud({ goal: 'Rehearsal', progress: learned.filter(Boolean).length / parts.length });
      } else if (mode === 'listen' && judge) { auto(); judge.notes.forEach(push); world.energy += (0.45 - world.energy) * Math.min(1, dt * 2); host.hud({ goal: 'Listen: ' + song.title, progress: Math.max(0, beat / whole.beats) }); }
      else if (mode === 'menu') { world.energy += (0.4 - world.energy) * Math.min(1, dt * 2); world.hype = 0.45; }
      else if (mode === 'over') { world.energy += ((show?.stopped ? 0 : 1) - world.energy) * Math.min(1, dt * 2); world.fever *= 0.98; if (!show?.stopped) world.hype = Math.min(1, world.hype + dt * 0.2); }
      const pulse = Math.exp(-4 * (((beat % 1) + 1) % 1)); state.pulse = pulse;
      road.group.visible = mode !== 'menu' && mode !== 'over'; world.dim = road.group.visible ? 1 : 0; road.stageRow(mode === 'show'); if (road.group.visible) road.frame(items, lanes, beat, dt, pulse);
      const want = 0.003 + 0.012 * world.hype * (mode === 'show' || mode === 'over' ? 1 : 0.4); if (Math.abs(want - crowdGain) > 0.001) { crowdGain = want; crowdNoise.set({ gain: want, cutoff: 500 + 1100 * world.hype }, 0.6); }
      world.frame(dt, beat); world.render(); overlay.draw(state, dt);
    },
    pad,
    axis(id, _value, delta) { if (id === 'K1' && mode === 'show') show?.turn(delta); if (id === 'F1' && mode === 'rehearse' && !run) host.music.setRate(0.5 + _value * 0.6); },
    button(id, down) {
      if (id === 'B') { held = down; if (mode === 'rehearse' && down) { held = false; startShow(); } else if (!down) letGo(); else if (mode === 'show' && down && show && !show.activeHold()) world.bump(0.15); return; }
      if (!down) return;
      if (mode === 'show') { host.audio.play('fx:hey', { gain: 0.5 }); world.wave(); } else if (mode === 'rehearse') rehearsalKey(12); else if (mode === 'listen') openMenu();
    },
    resize() { world.resize(); placeMenu(); },
    quality(q) { world.quality(q); },
    destroy() { crowdNoise.stop(); menu.remove(); road.dispose(); world.dispose(); },
    peek() {
      const s = show, j = s && mode !== 'rehearse' ? s.judge : judge;
      return {
        mode, city: song.id, beat, how: run ? 'wait' : how, part, learned, hearing, speed: speed(),
        waiting: run?.waiting ?? false, need: run?.next?.pad ?? null,
        notes: (j?.next(6) ?? []).map((n) => ({ id: n.id, pad: n.pad, beat: n.beat })),
        ...(s ? {
          phase: s.phase, hype: s.hype, encore: s.encore, score: s.score, combo: s.combo, best: s.best, misses: s.misses, strays: s.strays, accuracy: s.accuracy(), stopped: s.stopped, finaleHit: s.finaleHit, finale: s.finale,
          cues: s.plan.cues.filter((c) => !c.done && !c.missed).slice(0, 3), claps: s.plan.claps.filter((c) => !c.done && !c.missed).slice(0, 3).map((c) => c.beat), hold: !!s.activeHold(), build: s.activeBuild()?.fill ?? null,
          done: { cues: s.plan.cues.filter((c) => c.done).length, allCues: s.plan.cues.length, holds: s.plan.holds.map((h) => Math.round(h.held * 100)), builds: s.plan.builds.map((b) => Math.round(b.fill * 100)), claps: s.plan.claps.filter((c) => c.done).length, allClaps: s.plan.claps.length, perfect: s.judge.count('perfect'), good: s.judge.count('good'), notes: s.judge.notes.length },
        } : {}),
        written: melodyOf(song).bars, draw: { calls: world.s.renderer.info.render.calls, triangles: world.s.renderer.info.render.triangles, geometries: world.s.renderer.info.memory.geometries, textures: world.s.renderer.info.memory.textures }, quality: host.quality,
      };
    },
  };
  /** The computer plays: notes light up when they are due. */
  function auto(): void { for (const n of judge?.next(4) ?? []) if (err(n.beat) >= -0.01) { n.state = 'perfect'; road.press(n.pad, true); const p = at(n.pad); overlay.burst(p.x, p.y, tunePads.pads[n.pad]?.color ?? '#ffffff', false); } }
};
export default createGame;
