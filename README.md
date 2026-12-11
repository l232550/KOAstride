# KOAstride

Browser-based physiotherapy exercise game for knee osteoarthritis. The first playable slice is **Kick the Ball**: a seated knee extension, tracked with the webcam, that kicks a ball.

Your camera picture is processed in the browser. It is not recorded or uploaded. A MediaPipe pose model is downloaded so pose detection can run locally.

## Run

```bash
npm install
npm run dev
```

Open http://localhost:5173 in Chrome or Edge.

`npm run build` typechecks the project and writes a production build to `dist/`.

Add `?demo=1` to drive the game with a sample leg instead of a camera. That path is for development only.

## What this version includes

- Welcome, exercise selector (**Kick the Ball** and **Climb the Hill**), pain check-in, guide, and hands-free camera setup
- Local pose tracking with hip, knee, and ankle landmarks (`Auto` / `Left` / `Right` leg selection)
- A 2D knee-angle estimate and repetition counters for seated knee extension and mini-squat / sit-to-stand
- Two playable games: **Kick the Ball** and **Climb the Hill**
- Automatic session completion at **20 repetitions** (with an option to stop anytime) and an encouraging summary stored in IndexedDB on this computer

## What is intentionally not in yet

Open the Gate, Steady the Boat, the cognitive tasks, and adaptive progression wait until this tracking loop is reliable. Movement targets in `src/config.ts` are demonstration settings for the prototype. They are not a physiotherapy prescription.

## Stack

TypeScript, Vite, Phaser 3, MediaPipe Pose Landmarker, and IndexedDB. No Python, OpenCV, or application server.
