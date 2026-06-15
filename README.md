# DissectMotion

Scroll. Split. Reveal.

Production-ready React + Vite product showcase using a sticky full-screen canvas,
GSAP ScrollTrigger, and a preloaded image sequence.

## Install

```bash
npm install
```

The app depends on React, Vite, GSAP, and a dev-only `ffmpeg-static` helper for
local frame extraction.

## Extract Frames

Requested FFmpeg command:

```bash
ffmpeg -i input.mp4 -vf fps=30 frames/frame_%04d.jpg
```

For this Vite project, export frames into `public/frames`:

```bash
ffmpeg -i input.mp4 -vf fps=30 public/frames/frame_%04d.jpg
npm run frames:manifest
```

Or use the bundled local FFmpeg helper:

```bash
npm run frames:extract -- input.mp4 public/frames
```

The bundled helper exports high-quality JPG frames, upscales to a 1920px-wide
sequence for crisp canvas rendering, and removes the baked-in lower-right symbol
from the supplied watch footage.

Frames should be named:

```text
frame_0001.jpg
frame_0002.jpg
frame_0003.jpg
```

## Run Locally

```bash
npm run dev
```

Open the local Vite URL printed by the command.

## Build

```bash
npm run build
```

## Deploy On Vercel

Use these settings:

```text
Framework Preset: Vite
Install Command: npm install
Build Command: npm run build
Output Directory: dist
```
