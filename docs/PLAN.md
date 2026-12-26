# StarJam: product and build plan

A browser music toy that is also a real groovebox, built around the Donner Starrypad.
Static site, GitHub Pages, no server, no accounts, no downloads. Every sound is synthesised in code, so there are no sample licences and it works offline.

**Design promise:** plug in, press a pad, hear something great within 10 seconds. Everything deeper is one click away, never in the way.

## 1. Hardware facts (researched, not assumed)

| Control | Factory MIDI | Source |
|---|---|---|
| Pads 1-16, bank A / B / C | Notes 36-51 / 52-67 / 68-83. Pad 1 is **bottom-left**, 16 top-right. Channel 10 | Cubase driver script, Donner Editor screenshots |
| K1, K2 | CC 28, 9 (bank A), 12, 13 (B), 14, 15 (C), channel 1 | Cubase driver, Ardour map (bank A) |
| F1, F2 | CC 20, 21 (A), 22, 23 (B), 24, 25 (C) | same |
| A, B | CC 26, 27 momentary | all three |
| Play | CC 60 momentary | all three |
| Rec | CC 62 **toggle** (127, then 0 on the *next* press) | all three |
| Knob/Fader/Pad Bank, Note Repeat, Full Level, Shift, up/down | Internal to the device; not editable in Donner's editor and absent from every known map | Editor, Cubase thread |
| Port name | STARRYPAD, or STARRYPAD (MIDI IN) | Cubase driver |
| Pad colours | Stored in the unit: 8 fixed colours, one at rest and one when hit, per pad and bank. Set by SysEx, about 0.65 s per full write. Not suited to live feedback | [starrypad-interface](https://github.com/ingo-eichhorst/starrypad-interface) (MIT), checked there on firmware V20210207 |

None of this has been checked against a physical unit yet. That is why setup includes a live test and MIDI learn.

## 2. Features

1. **Play**: giant virtual Starrypad, audio-reactive visuals, scenes, live FX. Works with controller, mouse, touch or computer keyboard.
2. **Controller**: Starrypad replica that mirrors the hardware live. Hit a pad or move a knob to select it, then assign sound, note, chord, pattern, live FX or command. Drag sounds onto pads, swap pads, copy/paste, one-click layouts (kit, scale, chords, SFX board), colour painting. Cheat-sheet overlay on "?" from any screen, plus a printable card.
3. **Sounds**: 10 drum kits, 30+ playable instruments, 90+ one-shots (bells, whistles, cartoon, animals, body noises, sci-fi, UI, horror, ambience). Search, tags, favourites, instant audition. Record your own through the mic or drop in a file.
4. **Studio**: step sequencer, piano roll, song arranger, mixer. All edit the same notes, which are also what live recording writes.
5. **Magic**: beat, bassline, chord and melody generators by genre; mutate; Euclidean rhythms; scale lock so nothing sounds wrong.
6. **Learn**: falling-note highway aligned to the pads, wait mode, practice speed, loop, scoring and stars. Lessons run from "first beat" to full public-domain songs, with backing.
7. **Backing tracks**: 12+ styles with per-part mutes, following project tempo. Importable into the project for editing.
8. **Record and export**: overdub with quantise and count-in; "Catch that!" recovers what you just played; WAV, MP3, stems zip, MIDI, project file, share link, visualiser video.
9. **Projects**: autosave, project browser, duplicate, snapshots, undo/redo, import/export, demo projects.
10. **Themes**: 12 themes, custom theme editor, per-pad / per-category / per-bank colours and palette fills.

## 3. Gap review (second pass) and what changed

| Gap in the first draft | Resolution now in the plan |
|---|---|
| Rec is a toggle: treating CC value 0 as "release" would ignore every second press | Device profile stores a mode per button; toggle buttons fire on **both** edges |
| Hardware octave/transpose moves pad notes silently | Notes outside the profile raise a one-tap "your Starrypad looks shifted" hint with correction |
| Set hardware pad colours from the app | Starrypad lights window: read, back up, change colour bytes only, write, read back. Refuses units whose setup has an unknown shape, and the Mini. Optional *experimental* LED echo (note-out), off by default and labelled as unverified |
| Shift, banks, Note Repeat and Full Level are not known to send MIDI | Overlay shows them as device-only with an explanation. Bank is inferred from the incoming note. App has its own note repeat and full level |
| Units re-programmed in Donner's editor would not match | Profiles match any channel, plus MIDI learn, custom profiles and generic controller support |
| Safari has no Web MIDI; permission can be refused | Feature detection, clear message, full use through keyboard and touch |
| Browsers block audio before a gesture; a MIDI hit is not a gesture | Friendly start screen; hint if pads are hit first |
| Background tabs throttle timers and break the beat | Scheduler clock runs in a Worker with look-ahead |
| Knob jumps when software and hardware disagree | Soft takeover (pickup), on by default, with ghost marker |
| Reassigning a pad would alter past recordings | Recorder stores the resolved instrument and note, never the pad number |
| Export could sound different from live | One graph implementation runs on both AudioContext and OfflineAudioContext |
| Synthesising one-shots live is costly | One-shots are rendered once to buffers and cached |
| Many voices can clip or damage ears | Voice limit, master limiter, panic button |
| Autosave plus two tabs loses work | Tab ownership warning through BroadcastChannel |
| Browser may evict storage | Request persistent storage; visible "back up project" export |
| Schema will evolve | schemaVersion and a migration chain from day one, imports validated |
| Copyrighted songs | Public-domain melodies and original material only |
| Flashing visuals | Honours reduced motion; intensity control; no strobing |
| Colour alone carries meaning | Pads also carry emoji and label; colour-blind-safe theme |
| GitHub Pages serves from /midi/ | Relative base path, hash-only links, tested from a subpath |

## 4. Enhancements added in review

"Catch that!" retrospective capture; follow-the-controller editing; printable pad card; momentary punch FX (stutter, tape stop, filter sweeps, echo out, crush); chord strum and latch; surprise-me button; share links; visualiser video; MIDI monitor; installable offline app; first-run tour.

**Later, not in v1:** collaborative jams, community pack sharing, audio-track timeline editing, Ableton Link (not reachable from a browser).

## 5. Structure

See ARCHITECTURE.md. Contracts, store and catalogue are written before any feature work, so builders work in parallel on separate folders.

| Workstream | Owns |
|---|---|
| A Audio engine | src/audio |
| B Sound design | src/sounds (except catalog.ts) |
| C Music brain | src/seq, src/music |
| D Controller | src/midi, src/input, src/ui/controller |
| E Shell and visuals | src/ui/shell, theme, viz, perform, common |
| F Studio | src/ui/studio |
| G Library, projects, export UI | src/persist, src/ui/library, src/ui/projects |
| H Learn | src/learn, src/ui/learn |
| I Integration and QA | tests/e2e, cross-cutting fixes |

## 6. Test plan and definition of done

- Unit: timing, swing, theory, generators, MIDI parsing, toggle buttons, migration, MIDI file bytes.
- Audio, in real Chromium: every catalogue sound renders non-silent, finite, under full scale, and ends; mix export equals expected length.
- End to end, with a simulated Starrypad sending the real byte sequences: connect, play, assign, record, sequence, save, reload, export, lesson scoring.
- Visual: screenshots of every view at desktop and phone sizes, in several themes, reviewed by eye.
- Build served from /midi/ with no console errors.
- **Not automatable here:** how it sounds to human ears, and behaviour on a physical Starrypad. Both need the owner.
