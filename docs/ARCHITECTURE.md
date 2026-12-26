# Architecture and workstream briefs

Read docs/PLAN.md first (what and why), then this file, then src/types.ts, src/store.ts, src/bus.ts, src/defaults.ts, src/sounds/catalog.ts.

## Data flow

    MIDI / keyboard / pointer -> input/perform.ts (padDown, runs PadAction) -> audio/engine.trigger -> mixer strips -> master FX -> limiter
                                          |-> seq/transport.recorder.noteOn -> store.project.patterns
    store.project -> seq/flatten.ts -> (live) transport look-ahead -> engine.trigger
                                    -> (offline) audio/export -> WAV / MP3 / stems

- **One project, one note format.** Step grid, piano roll, generators, live recording and export all use NoteEvent in Pattern.notes[trackId]. Drum tracks use notes 36..51 (DRUM_PIECES).
- **Store** (zustand + immer) holds the project and slow UI state. Mutate the project only with edit/editPad/editTrack/editPattern; continuous drags pass a key so they merge into one undo step.
- **Never** put per-frame data (playhead, meters, MIDI activity) in the store or React state. Use bus events, engine.level(), transport.position() with requestAnimationFrame and refs.
- Select narrow slices: useStore((s) => s.project.bpm). A selector must not build a new object or array each call.
- Project data can come from files and links: render it as text only, never dangerouslySetInnerHTML.

## Rules for every workstream

1. Several people are editing this directory at the same time. **Edit only files you own.** You may create files in your own folders. Do not touch package.json, src/types.ts, src/store.ts, src/bus.ts, src/defaults.ts, src/sounds/catalog.ts, src/ui/common/* (unless you own it) or tests/e2e/fixtures.ts. If a contract truly blocks you, work around it and say so in your report.
2. Keep exported signatures exactly as in the stubs. Extra exports are fine. Other stubs may still be empty when you start: code against the signature and tolerate empty results.
3. **No git commands that change anything** (no commit, stash, checkout, reset, clean). No new dependencies.
4. Strict TypeScript. Check with: npx tsc --noEmit 2>&1 | grep -E '^(your/paths)'. Errors in other folders are other people's work in progress.
5. Unit tests beside the code as *.test.ts. Run only yours: npx vitest run src/yourfolder. Browser tests go in tests/e2e/<your-area>.spec.ts, using fixtures.ts; do not use the shared port 4173. Run your own dev server on your assigned port (npx vite --port N --strictPort) and write a temporary Playwright config or script in your scratch folder pointing at it. Stop your server by its own process id when finished; never kill by name.
6. **Look at your work.** UI owners take screenshots at 1440x900 and 390x844, open them with the Read tool, and fix what looks off. Audio owners measure numerically in real Chromium.
7. Styling: one css file per feature, class names prefixed with your area, tokens from ui/common/base.css, never raw chrome colours (pad, track and instrument colours come from data). Primitives from ui/common. CSS in your own files only.
8. UX: every action works by pointer, touch and keyboard. Touch targets are at least 36 px. Icon-only buttons have aria-label. Nothing important is hover-only or drag-only (offer click-to-assign too). Empty states say what to do next. Plain words, short labels, playful but not cluttered. Confirm only destructive things, prefer undo toasts.
9. Respect reduced motion (settings.reducedMotion and the media query). No strobing over 3 flashes a second.
10. Sources are UTF-8, no TODOs, no dead code, no placeholder features. A visible control must work.
11. Finish with a short report: what works, how you verified it (with numbers), what you did not verify, and any contract problem. Be candid about failures.

## Look and feel

Cosmic arcade: deep space ink background, saturated glowing pads, rounded chunky controls, crisp type. Pads are the brightest thing on screen; chrome stays quiet. Motion is quick and springy on touch, still otherwise. Dense views (studio) stay calm and legible. Avoid generic dashboard cards.

## Briefs

### A. Audio engine (src/audio) port 5201
- Build a graph class used by both AudioContext and OfflineAudioContext: per-track strips (gain, pan, reverb send, delay send, mute/solo), pads bus, backing bus, preview bus, metronome; master DJ filter (0.5 = off), drive, bit-crush, algorithmic reverb (generated impulse), tempo-synced delay, limiter, analyser. Sum of a busy project must not clip. Parameter changes are click-free (setTargetAtTime).
- trigger: melodic synths play live; one-shots, kit pieces and user samples render once offline into cached AudioBuffers (de-duplicate concurrent renders, LRU memory cap) then play as buffer sources with pitch, reverse, gain, pan, sends, choke. First hit before caching finishes must still sound. Voice limit about 64 with oldest-first stealing. No stuck notes; stopAll is a real panic.
- synth.cutoff / synth.resonance: a filter on melodic voices' path, neutral by default.
- Live FX (FxId): stutter, tapestop, filterdown, filterup, echoout, reverbwash, crush, gate, wobble; tempo synced, momentary, always return to clean. AudioWorklet is allowed if loaded from an inline Blob or Vite asset that works from a subpath; have a fallback.
- Export: renderProject and renderStems from flattenProject through the same graph; WAV 16/24 (dithered 16), MP3 with lamejs in a worker or yielding, progress callbacks; masterRecorder lossless; micRecorder with echo cancellation and noise suppression off, stream tracks stopped afterwards. Handle permission refusal with a readable error.
- iOS and interrupted contexts: resume on visibility and gesture.
- Test in Chromium with a temporary OscillatorNode instrument until B lands, then with real sounds: no NaN, peak at or below 1, mute/solo, pan, FX return to clean, export length.

### B. Sound design (src/sounds, not catalog.ts) port 5202
- Implement every catalogue id: 10 kits x 16 pieces, all synth: instruments, all fx: one-shots. This is the heart of the product: each must be recognisable and characterful, not a beep with a new name. Research techniques (FM, Karplus-Strong via generated buffers, formant synthesis for voices and animals, modal synthesis for bells and metal, granular noise, waveshaping). Kits must differ clearly from each other.
- Split by family into files; small DSP helper module (noise buffers cached per sample rate, envelopes, modal bank, formants, Karplus). Seeded randomness so renders repeat.
- Works in any BaseAudioContext at any sample rate, schedules from the given time, uses no global context. Melodic voices: velocity sensitive, natural release, set endTime, stop every source so nodes are collected; cheap enough for 24 voices.
- Loudness: one-shots and kit pieces peak between 0.35 and 0.95 with consistent perceived level; melodic voices peak near 0.3 per note at full velocity so chords do not clip. Tails end below -50 dB by 'duration'. Kick and snare transients start within 5 ms.
- Test page or script in Chromium renders all of them and reports peak, RMS, duration, spectral centroid, NaN and silence; correct tuning for melodic instruments (detected pitch within 15 cents for clearly pitched ones). Compare fingerprints to catch near-duplicates. Leave this as tests/e2e/sounds.spec.ts.

### C. Music brain (src/seq, src/music) port 5203
- Transport: worker-driven look-ahead (about 25 ms tick, 120 ms ahead; more when hidden), pattern loop and song mode, queued pattern changes on the bar, live edits heard on the next pass, swing, tempo changes without jumps, probability, metronome, count-in, bus step/beat fired in time with the sound. store.playing and store.recording kept in sync. Mutes for backing parts.
- Recorder: overdub into store with quantise (settings.quantize), loop-aware note lengths, each take one undo step; "Catch that!" rolling buffer that estimates length in bars and creates a pattern, also works when stopped (uses project bpm). Pads-lane notes carry instrument overrides and x settings.
- flatten, midifile, theory (diatonicChords), generate (12 genres with real idiom: ghost notes, hat rolls, syncopation, voice-led chords, bass that follows the chords, motif-based melody), surpriseMe, 12+ original backing tracks across genres with 3 to 5 parts and 4 to 8 bars including fills, 5+ demo projects with sections and an arrangement. Demo drums, bass, chords and lead should sound like finished sketches. Never copy existing songs.
- Heavy unit tests: swing, flatten vs live agreement, MIDI bytes, generators stay in range/scale/length and are deterministic by seed, recorder wrap-around.

### D. Controller (src/midi, src/input, src/ui/controller) port 5204
- MIDI: connect, hot-plug, profile auto-match, any channel, note-on velocity 0 as off, running conditions such as pitch bend and clock ignored safely, toggle buttons fire on both edges (Rec: 127 then 0 on the next press), soft takeover with pickup state exposed to the UI, velocity curves, noteOffset, "looks shifted" hint after several unknown notes near the range, learn, custom profiles, optional LED echo. Auto-connect when permission was already granted. Knob bank and pad bank inferred from incoming messages (store.bank follows).
- perform.ts, params.ts, commands.ts, keyboard.ts complete. Modes oneshot / gate / toggle / repeat, note repeat in time with transport, choke, pattern launch, live FX held while pressed, chord strum. No stuck notes on blur, bank change, unplug or reassign.
- Starrypad.tsx: a beautiful, faithful replica in our own styling (no Donner logo artwork; the words "Starrypad layout" are fine). Physical layout, landscape: top-left K1 K2; below them vertical faders F1 F2; to their right buttons A, B, FULL LEVEL stacked; then a row KNOB BANK, FADER BANK, PAD BANK; a row PLAY, NOTE REPEAT, up; a row REC, SHIFT, down; the right two thirds is the 4x4 pad grid, pad 1 bottom-left, pad 13 top-left, numbers in pad corners, glowing pad edges on a dark matte body. Mirrors hardware live (press, velocity glow, knob and fader positions). Shift, bank, note repeat and full level buttons on the unit send nothing we can see: on screen they operate the app's own equivalents, and a hint explains that.
- ControllerView: replica in edit mode plus inspector. Select by click or by touching the hardware (settings.followController). Inspector: action type picker with friendly icons, sound picker that searches and auditions, note and chord pickers with scale helper, mode, volume, pan, pitch, reverse, choke, sends, label, emoji, colour. For knobs/faders/buttons pick target. Swap/copy/paste/clear pads, multi-select for colour painting. Quick layouts: drum kit, scale, chords in key, SFX board, FX deck, mixed. Colour tools: by theme palette, rainbow, by category, match hardware banks. Printable overlay card via print css.
- MidiSetupDialog: permission, detection, guided test ("hit pad 1", "turn K1", "press play"), learn/remap, live monitor, curve, channel, offset, LED echo marked experimental. Clear guidance for unsupported browsers. CheatSheet: translucent overlay of what every control does, closes on Esc, "?" or click.

### E. Shell and visuals (src/ui/shell, viz, perform, common) port 5205
- App shell: top bar (project name and save state, transport: play, stop, record, tempo with tap, pattern, metronome, Catch that!, undo/redo, master meter), view tabs with icons, library drawer toggle, menu for dialogs, MIDI status chip that opens setup, toasts, error boundary per view, start screen that unlocks audio with one big playful button (data-testid="start" must remain and must call engine.init and midi.connect), short skippable first-run tour, PWA update toast, phone layout with bottom tabs. Drop a project file anywhere to import; open share links (hash) with a confirm.
- Themes: 12+ distinct, carefully designed (dark and light, one high-contrast, one colour-blind-safe, one "Hardware" red/green/blue), applied through CSS variables with readable contrast (4.5:1 text), custom theme editor with live preview, theme change can recolour pads on request.
- Visualizer: WebGL (2D canvas fallback) with the six VisualId scenes, reacts to engine.analyser and to voice / pad:down events with colour; capped DPR, pauses when hidden, cheap on laptops. Export a function to get its canvas for video capture.
- PerformView: big Starrypad (from D), visualiser behind, pattern launcher strip, live FX buttons (hold), macro knobs, bank switch, note repeat, surprise me, and now-playing. This is the first thing people see: make it stunning, with the pads immediately obvious. Until D lands, render against the stub.

### F. Studio (src/ui/studio) port 5206
- Track list with instrument picker (opens library or inline), mute, solo, volume, colour; pattern tabs (add, duplicate, rename, colour, length 1 to 8 bars, delete with undo); step sequencer for drum tracks (16 rows, velocity by drag or modifier, probability, per-row fill and Euclid, row audition); piano roll for melodic tracks (draw, move, resize, marquee, velocity lane, scale highlight and scale lock, zoom, copy/paste, quantise, transpose, ghost notes); pads lane viewer/editor; song arranger (drag to reorder, repeats, add, remove, loop); mixer with meters and master FX. Magic panel: genre, density, complexity, seed dice, generate per track or all, mutate, with undo.
- Smooth playhead by requestAnimationFrame; 8 bars and 1000 notes stay fluid. Usable on a phone.
- BackingDialog: browse backing tracks by genre, audition, set as backing, volume, part mutes, import into project.

### G. Library, projects, export (src/persist, src/ui/library, src/ui/projects) port 5207
- Persistence: IndexedDB (idb), debounced autosave with saveState, flush on hide, last project on boot, snapshots (last 10, automatic every few minutes of change and before risky actions), tab conflict warning by BroadcastChannel, persistent storage request, strict migrate() with size and range limits because files and links are untrusted, sample embedding in project files, share links (deflate + base64url).
- LibraryPanel: fast search, category chips, favourites, recent, my sounds; click auditions, drag to pad or track, "assign to selected pad / track" button; kits expand to pieces; loads instantly.
- SamplerDialog: record from mic with meter or import audio, waveform, trim, normalise, fade, reverse, name, emoji, save and assign to pad.
- ProjectsDialog: grid with generated art, new, demos, rename, duplicate, delete with undo, snapshots, import/export file, share link. ExportDialog: WAV, MP3, stems zip, MIDI, live take recorder, visualiser video (webm; hide when unsupported), range and tail options, progress, cancel, sensible file names.

### H. Learn (src/learn, src/ui/learn) port 5208
- LearnView: course map with stars and progress (localStorage), lesson player. Falling-note highway of the 4x4 grid in perspective or lanes that clearly shows which pad, ideally with approach rings on the pads themselves; hit judgement from bus pad:down timestamps against the audio clock with calibration offset; Perfect / Good / Early / Late feedback, combo, score, stars; wait mode (time holds until the right pad), speed 50 to 120 percent, section loop, count-in, demo playback ("show me"), results with encouragement. Works with controller, keyboard and touch.
- Lessons use setPadOverride so any project's pads stay safe and are restored on exit, unmount or error. The lesson runs its own clock from engine.now() and must stop the project transport first.
- Content: 24+ lessons in courses: First Beats, Grooves (rock, house, hip-hop, funk, trap, bossa), Finger Drumming skills, Melodies (public domain only: Twinkle Twinkle, Ode to Joy, Frere Jacques, Mary Had a Little Lamb, When the Saints, Jingle Bells, Fur Elise theme, In the Hall of the Mountain King), Chords and progressions, Silly Orchestra (tunes on farts, ducks and cats). Notes must be correct; most have original backing parts. Unit-test the judge and lesson data (in range, sorted, pads mapped, right melodies).
