# StarJam

A beat machine, sound toy and learning studio for the Donner Starrypad, running entirely in your browser. No install, no account, no sample downloads: every sound is synthesised.

- **Play:** on-screen Starrypad, live effects, six audio-reactive visuals
- **Controller:** assign sounds, notes, chords, patterns, effects and commands to every pad, knob, fader and button
- **Lights:** paint the real pads, or match them to a theme, and store it in the Starrypad
- **Studio:** step sequencer, piano roll, song arranger, mixer and beat generators
- **Learn:** 67 play-along lessons with scoring
- **Arcade:** ten games, simulators and puzzles played on the pads, knobs and faders: fly a starship, race on the beat, crack a vault by ear, tour the world with real songs. On the controller, Play pauses and Record twice restarts. The design is in [docs/ARCADE.md](docs/ARCADE.md)
- **Sounds:** 10 drum kits, 38 instruments, 106 one-shots, plus your own recordings
- **Export:** WAV, MP3, stems, MIDI, video, project files and share links

## Use it with a Starrypad

Plug it in, open the page in Chrome or Edge, press Start and allow MIDI. Safari has no Web MIDI, so use touch or the keyboard there. If a control does something unexpected, open the MIDI chip at the top right: Check tests each control and Teach learns new ones.

Keyboard: `ZXCV` `ASDF` `QWER` `1234` are the pads, Space plays, `?` shows the cheat sheet.

## Develop

    npm install
    npm run dev        # local server
    npm test           # unit tests
    npx playwright install chromium && npm run test:e2e
    npm run build      # static site in dist/

## Publish

Push to `main`. In the repository settings, set Pages > Source to "GitHub Actions" once; `.github/workflows/deploy.yml` does the rest.

The pad colour feature relies on the protocol documented by [starrypad-interface](https://github.com/ingo-eichhorst/starrypad-interface).

Design notes: [plan](docs/PLAN.md), [architecture](docs/ARCHITECTURE.md). Not affiliated with Donner.
