# SFX Board

A dark, keyboard-driven sound effects board built with Next.js and shadcn/ui.

## Features

- **Add sounds** from any audio file, with a name, category, volume and preview.
- **Loop** a sound, and optionally **blend** the loop: each pass fades in at its start and out at its end, overlapping the next pass with an equal-power crossfade so there's no audible seam. Fade length is adjustable.
- **Keyboard keys**: give each sound a key. Press it to play; press again to stop a loop. `Esc` stops everything.
- **Mixer**: a master fader plus one fader and mute per category (e.g. SFX, Background).
- **Output device** selection (Chrome and Edge, via `AudioContext.setSinkId`).
- **Saved in the browser**: audio files live in IndexedDB, mixer settings in localStorage. Nothing leaves your machine.
- Fits the viewport with no page scrolling; the sound grid scrolls on its own.

## Run

```bash
npm install
npm run dev
```

Open http://localhost:3000.
