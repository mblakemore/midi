# The Arcade: plan, gap review and build brief

A new screen under Learn: a neon arcade with ten complete games, simulators and puzzles, all played on the Starrypad. Sound is never decoration here. In every game you win by listening or by playing in time, and several of them teach real songs.

**Promise:** hit a pad on a cabinet, and within 15 seconds you are doing something that feels great on real pads. Nobody needs to read a manual, and nobody needs the hardware: touch, mouse and keyboard work everywhere.

## 1. The ten games

| # | Game | Kind | Sound as the mechanic | Skill it trains | Graphics |
|---|---|---|---|---|---|
| 1 | Starship Meridian | Simulator | Engine pitch, warp chords, docking by beat frequency | Knob and fader control, chords | 3D |
| 2 | Abyss | Simulator | Sonar: you see only what you ping, and hear where it is | Stereo listening, calm control | 3D |
| 3 | The Vault | Puzzle | Feel tumblers by ear, copy guard rhythms | Pitch and rhythm memory | 2D |
| 4 | Signal Lost | Story puzzle | Tune a radio through noise, decode what you find | Pitch matching, patterns | 2D |
| 5 | Loop Garden | Puzzle | Rebuild a loop by ear; plants are notes | Sequencing, ear training | 2D |
| 6 | Neon Drift | Racer | Boost on the beat, the road is the song | Timing | 3D |
| 7 | Crypt of Echoes | Adventure | Parry with rhythms, cast spells by playing real tunes | Songs, call and response | 2D |
| 8 | Beat Kitchen | Frantic simulator | Every recipe is a groove, the kitchen becomes the band | Drum patterns | 2D |
| 9 | World Tour | Concert | Play famous tunes to a crowd, work the effects | Whole songs | 3D |
| 10 | Critter Grid | Reflex party | Each critter has a voice; hear it before you see it | Pad map, speed | 2D |

Across the ten: 45+ levels, three difficulties, stars, local high-score tables, achievements, tickets and a daily challenge.

## 2. Gap review

| Gap found in the first draft | Resolution |
|---|---|
| Real pads have no labels, so players cannot know what a pad does | A live pad legend (labels, colours, glow) is always on screen beside the action, larger without hardware |
| Knobs are absolute pots: the app does not know where they stand | Axes glide to the first value received; games must accept a jump at any time and never punish it |
| Knobs would also change the user's project mix | Input capture: while the arcade is open, controls reach only the arcade |
| The project's mixer (filter, mutes, volumes) would colour the games | Neutral game mix while playing, master volume kept; project mix returns on exit |
| Light touches come in very low (about a fifth of hits below velocity 16) | Games get a normalised "power" with a floor; no mechanic depends on hitting hard |
| Audio latency ruins timing games | All judging uses heard time: audio clock, output latency and the Learn timing calibration |
| setTimeout and Date keep running when paused | Games may only use host time, host.after and the music clock. The host freezes all of them |
| Coming back from pause mid-song is unfair | 3-2-1 count-in on resume, exact position kept |
| Unplugged controller, hidden tab, open dialog | The host pauses |
| The screen sleeps when only MIDI is used | Screen wake lock while playing |
| Sound-only puzzles exclude deaf and hard of hearing players, and noisy rooms | Sound captions plus a visual echo of every cue the puzzle needs; captions on by default |
| Colour as the only cue | Shape, label or position always repeats it |
| Flashing | No more than 3 flashes a second; reduced motion removes shake, roll and speed lines |
| Too hard, too easy | Chill (cannot fail), Normal, Expert. Normal level 1 is won by most people first try |
| Weak laptops, software rendering | Host measures frame time and lowers quality; games obey quality 0, 1, 2 |
| 3D library size | three.js runs only with a 3D game. Its file is fetched quietly afterwards so the arcade also works offline |
| No WebGL | Message with the 2D games offered; never a blank screen |
| Songs and copyright | Traditional and public-domain tunes only, original arrangements; no brand names |
| Ten games built by different hands feel like ten apps | One host: same lobby, pause, results, legend, prompts, sounds of UI. One art direction (section 4) |
| Games cannot be tested by hand each time | Every game exposes peek(); each has a bot that wins through real MIDI messages |
| A crash in one game | Contained: error card with restart and leave |
| Navigation without mouse | The hub, lobby, pause and results all work from pads and buttons |
| Record and Play already mean things | In the arcade Play = pause or carry on, Record = pause menu, Record again = restart |
| Tickets as pressure | No timers, streak loss or purchases. Tickets only unlock trophies for show |

**Enhancements added in review:** daily challenge (same seed for everyone that day), pad-entered initials on the score table, "Take it to the studio" (turn what you played into a pattern), new World Tour songs also appear as Learn lessons, an "Arcade" design in Starrypad lights that colours the pads like the cabinets, animated attract-mode cabinets, fullscreen.

## 3. Structure

    src/arcade/types.ts        contracts (read this first)
    src/arcade/host.ts         runs one game: time, input, pause, results
    src/arcade/music.ts        look-ahead music player with a heard-time beat clock
    src/arcade/audio.ts        one-shots, notes, continuous tones, live effects, filter
    src/arcade/progress.ts     stars, scores, achievements, tickets, daily (localStorage, validated)
    src/arcade/registry.ts     the cabinet list
    src/arcade/kit/            shared helpers: draw.ts (2D), three.ts (3D stage)
    src/arcade/games/<id>/     meta.ts (light, loaded with the hub), index.ts (default export: CreateGame), logic.ts + logic.test.ts, more files as needed
    src/ui/arcade/             hub, lobby, stage, legend, pause, results
    tests/e2e/arcade-<id>.spec.ts

Rules of a game:
1. index.ts default-exports a CreateGame. It adds its own canvas or DOM to host.stage and returns a Game.
2. Rules live in logic.ts as pure code with unit tests: no DOM, no audio, no host. Seeded randomness only (host.rng).
3. Time: use dt, host.time, host.after, host.every and host.music. Never setTimeout, setInterval, Date, performance.now or your own requestAnimationFrame.
4. Anything on the beat uses host.music.beat and host.music.error(hit.ago, targetBeat). dt is clamped and will drift from the music.
5. All sound goes through host.audio and host.music. No AudioContext of your own.
6. destroy() removes everything the host does not own (WebGL resources above all).
7. peek() returns plain JSON that is enough for a bot to play and win.
8. Pads: call host.setPads with a label for every pad that does something. Empty pads stay dark. Change the map when the situation changes; mark the one that matters with glow.
9. Teach by doing: level 1 introduces one control at a time with host.prompt. No text walls. Any text on screen for more than a glance is under 15 words.
10. The chill difficulty can not be lost. A run lasts 2 to 6 minutes. Every level ends in host.finish.

## 4. Art and sound direction

Cosmic neon arcade: deep ink backgrounds, saturated light, glow used on the things that matter. Each game has its own world and two-colour identity on top of that; it must be recognisable from a thumbnail. Every hit answers within a frame: light, a little motion, a sound in key with the music. Sound effects are pitched to the current chord or scale. Depth and atmosphere: parallax, fog, particles, soft shadows, light spill. Type: var(--font-display), large. No emoji as main characters or scenery: draw them. (Emoji are fine on pad labels and in menus.)

Moments that make it special: an entrance (title card over a living scene), one rising climax per level, and a proper celebration at the end.

## 5. Game briefs

### 1. Starship Meridian (starship) 3D, simulator
You are the only crew awake on a small starship. Cockpit view: window with real 3D space outside, consoles whose lights match the pads.
Missions: **Launch** (checklist: flip systems on pads as the ship's voice calls them, hold throttle F1 in the green while engine pitch rises, stage separation on a count), **Debris Field** (K1 roll/yaw, K2 pitch, fire pads by quadrant: 16 pads are a 4x4 aiming grid over the window; chain on beat for overcharge), **Warp** (nav computer plays a chord: rebuild it from pad notes, three jumps, harder chords), **Docking** (K1, K2, F1, F2 are lateral, vertical, distance, roll; two tones beat against each other and fall still when aligned), **Red Alert** (all of it: reactor events, repair sequences, shields, final warp home).
Systems talk through sound: every console has its own note, together they make a chord when the ship is healthy. Damage detunes the chord.
Stars: hull, time, precision.

### 2. Abyss (abyss) 3D, simulator
A research submarine in total darkness. A sonar ping sends an expanding ring that paints the sea floor, wrecks and creatures for a few seconds. K1 steers, F1 thrust, F2 depth, pads are pings of different pitch: low travels far and blurry, high is near and sharp. Echoes come back panned and delayed by true distance.
Dives: **Reef** (learn pinging, find three beacons), **Kelp Maze**, **The Wreck** (find the black box by its heartbeat), **Whale Road** (answer a whale's phrases on pads to gain its trust; it leads you), **Hadal Gate** (a huge ancient thing wakes to loud pings: creep, use quiet ones).
Oxygen gives gentle pressure; noise attracts trouble. Wonder more than horror.

### 3. The Vault (vault) 2D, puzzle
A stylish heist in five rooms: noir silhouettes, laser light, big mechanical locks. **Combination** (K1 turns the dial; each tumbler has a faint click whose pitch and stereo place lead you), **Laser Hall** (step on beat; lasers sweep to the bass line), **The Guard** (repeat his whistle and footstep patterns to pass), **Harp Lock** (order 8 strings by pitch, swapping pads), **The Big One** (three locks at once while the alarm rhythm closes in).
Each heist reshuffles by seed. Stars: quiet, quick, no mistakes. Vault contents become trophies.

### 4. Signal Lost (signal) 2D, story puzzle
Night shift at a remote listening station, winter 1986. A radio, an oscilloscope, a notebook. K1 tunes, K2 fine-tunes, F1 filter, F2 gain. Between static you find signals: a numbers station, a music box, morse, a lost pilot, something else. Each solved signal gives a page of the notebook and moves a five-chapter story with a real ending (two endings).
Puzzles: match waveforms (Lissajous on the scope locks when the interval is right), decode rhythm into letters with a chart, rebuild a melody on pads from fragments, find a frequency hidden in a tune, conduct a three-way call.
Mood is everything: lamp light, snow at the window, tape hiss. Text on paper, short, well written.

### 5. Loop Garden (garden) 2D, calm puzzle
A floating garden bed of 4x4 plots, one per pad: sixteen steps of a loop, read left to right, bottom row first, as the pads are numbered. Plants are sounds. The garden spirit hums a loop; plant the same one. Visitors (bees, moths, snails) are the playhead. Water (K1) sets the tempo, sun (F1) opens the filter.
Twelve puzzles in four seasons: one voice, two voices, melody by scale rows, polyrhythm and rests. Hints cost nothing but a star. **Free garden**: no goal, everything grows, day turns to night. "Take it to the studio" exports the loop as a pattern.

### 6. Neon Drift (drift) 3D, racer
Hover racer on a ribbon of light through a city that is built by the song: bars become gates, bass lifts the road, the drop opens the sky. K1 steers. Pads on the beat boost, bottom row = lanes, upper rows = drift left, jump, drift right, overdrive. Faders: F1 throttle. On-beat chains fill overdrive, which opens the filter and adds a music layer.
Four tracks with different genres and worlds, three rivals, a ghost of your best run, and an endless mode that speeds up. Losing the beat thins the music, never stops the car.

### 7. Crypt of Echoes (crypt) 2D, adventure
A lantern-lit side-view descent. Enemies are musical: each shows a rhythm, you answer it on time to parry, then strike. Pads: bottom row = drum attacks, two middle rows = an eight-note scale for spells, top row = items. Spells are real public-domain melodies learned as you go (first notes of Greensleeves lights the lantern, Ode to Joy heals, Mountain King summons, and so on): the more notes you play right, the stronger.
Three floors with a boss each (Skeleton Drummer, The Choir, The Organ King), a shop, relics that bend the rules, seeded rooms, five to eight minutes a floor at most.

### 8. Beat Kitchen (kitchen) 2D, simulator
A tiny night diner. Orders arrive as tickets, and each ticket is a groove: chop, sizzle, whisk, bell, plate. Cook a dish by playing its pattern in time; keep two pans going and the kitchen turns into a full band. K1 = heat (listen to the sizzle: too quiet is raw, a crackle is burning), K2 = seasoning by ear, pads are stations. Customers are expressive characters who nod to the beat; the critic wants syncopation.
Five shifts from Breakfast to Festival Night, plus a rush-hour endless mode. Funny, fast, forgiving. Uses kit:kitchen and friends.

### 9. World Tour (tour) 3D, songs
A concert tour through eight cities, each a stage with lights and a crowd that reacts to how you play. Each stop is a full public-domain tune from that region with an original arrangement: melody on pads, backing band behind you. Learn it first (sections, slower, waiting) then perform it. Hype: B holds a live effect at the right moment, K1 is the build filter, top row fires stage effects.
At least eight new songs, distinct from the ones already in Learn. All of them are also added to Learn as a new course "World Tour", with the same data. Correct melodies are the point: check them note by note against well-known sources.

### 10. Critter Grid (critters) 2D, reflex party
Sixteen burrows, one per pad. Critters pop up with a voice just before they show; bonk the rude ones, never the sleeping baby. Each species has its own rule (double tap, hold to tickle, hit on the beat, follow the tunnel sound). Boss: Baron von Toot, whose silly noises form a pattern to play back.
Six stages, party mode for two to four players who pass the pad round, endless mode. Big squash and stretch, silly sounds, instant restarts.

## 6. Build order

1. Foundation: contracts, host, music clock, audio, progress, capture, stage UI, test hooks (one person, before anyone else starts).
2. Six builders in parallel: A starship + drift, B abyss + signal, C vault + garden, D crypt + kitchen, E tour + Learn course, F hub, lobby, results + critters.
3. Integration: full test run, visual review of every game, performance, independent play-test and song check, fixes.

## 7. Rules for builders

- Read this file, src/arcade/types.ts, src/arcade/host.ts, src/arcade/kit/*, and docs/ARCHITECTURE.md (rules 3, 4, 5, 6, 8, 9, 10 there apply).
- **Edit only your game folders, your e2e specs, and files named in your task.** Do not change shared arcade files, package.json, types.ts, store.ts or other people's games. If the host lacks something, work around it and report it.
- No git commands that change anything. No new dependencies. No network use at run time.
- Use your own dev server port. Never kill processes by name; stop only what you started, by process id.
- meta.ts must stay light: no three.js, no game code. poster() draws one frame of animated cabinet art on a 2D canvas, cheap enough for ten at once.
- three.js: import from 'three' only inside your game, use kit/three.ts for the stage, dispose what you make.
- **Look at your work** with screenshots at 1440x900 and 390x844, at several moments of play, and keep improving until you would show it to a friend. Play it through with a bot on normal and check that a deliberately poor player does badly.
- Report: what works, how you verified it, what you did not, what you would still improve. Be candid.

## 8. Working on a game

- Own server: `NO_HMR=1 VITE_CACHE=node_modules/.vite-<yours> npx vite --port <yours> --strictPort`. The server on port 5174 is the owner's: leave it running, and do not bypass Vite's lock. Open `http://localhost:<port>/#arcade/<game>/<level>?difficulty=normal&seed=1` (press Start first; in tests use openLevel).
- Your browser test: `E2E_URL=http://localhost:<port>/ npx playwright test arcade-<id> --workers=2 --output=/tmp/<yours>`. Never run the whole suite or `vite build` while others work: they share dist.
- tests/e2e/arcade.ts has enterApp, openLevel, playBot and peek. A bot is a function that sees peek() and answers with real MIDI messages. Import test and expect from './fixtures', which also fails a test on any console error.
- `window.__starjam.arcade` is the running host: game, time, music, phase, last (the result).
- Other people's folders may be half written: ignore type errors outside your files. **Your own meta.ts is imported by everyone, so write it whole and valid, early.**
- Sounds: ids are in src/sounds/catalog.ts. Sounds are rendered at first use, so call host.audio.preload(ids) at the start for everything that must be on time.
- Music: src/music/notation.ts turns text into notes: beat(length, { kick: 'x...x...' }), progression, comp, bassLine, arpeggio, tune. Look at src/music/styles.ts for examples of good patterns. Write music with a shape: an intro, a build, a drop, a turn, not one bar on repeat.
- On-beat judging that feels fair on real pads: perfect within 0.05 s, good within 0.12 s, chill wider. Always through host.music.error(hit.ago, beat).
- Headless browsers draw 3D in software: expect about 5 to 20 frames a second there. Rules must not depend on the frame rate (dt is capped at 0.05 s, so world time runs slower than music when frames are slow; keep beat-bound things on the beat clock).
- In each spec: the level opens without errors, a bot wins level 1 on normal in under 90 seconds, a player who does nothing does not win on normal, and leaving cleans up. Beat all other levels with a bot in your own scripts and report the results.
