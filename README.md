# KOAstride

Browser-based physiotherapy exercise game for knee osteoarthritis.

**Live Demo:** https://koastridephysio.vercel.app The first playable slice is **Kick the Ball**: a seated knee extension, tracked with the webcam, that kicks a ball.

Your camera picture is processed in the browser. It is not recorded or uploaded. A MediaPipe pose model is downloaded so pose detection can run locally.

## Run

```bash
npm install
npm run dev
```

Open http://localhost:5173 in Chrome or Edge.

`npm run build` typechecks the project and writes a production build to `dist/`.

Add `?demo=1` to drive the game with a sample leg instead of a camera. That path is for development only.

## Games

1. **Open the Gate** — *Heel slides or knee flexion*
   - Start with your leg extended (`≥ 155°`), slide your heel back to bend your knee (`≤ 105°`) to open the gate, then straighten to score.
2. **Kick the Ball** — *Seated knee extension*
   - Bend your knee (`≤ 115°`), straighten (`≥ 155°`), hold briefly to charge kick power, and bend back down to kick.
3. **Climb the Hill** — *Mini-squat or sit-to-stand*
   - Start standing tall (`≥ 162°`), bend gently into a mini-squat (`≤ 128°`), and stand back up to climb uphill.
4. **Steady the Boat** — *Single-leg balance*
   - Stand tall on your supporting leg (`≥ 158°`), bend the other knee behind you (`≤ 155°`, with or without chair support), and hold steady for **5 seconds** per rep.

Each game completes automatically at **20 repetitions** (or **5 repetitions** in `?demo=1` demo mode) and opens an encouraging session summary.

## What this version includes

- Welcome intro screen, exercise selector (**Open the Gate**, **Kick the Ball**, **Climb the Hill**, and **Steady the Boat**), pain check-in, guide, hands-free camera setup, and **About** dialog
- Gentle Web Audio sound effects (welcome chime, rep chimes, victory fanfare, and party-popper summary sound)
- Local pose tracking with hip, knee, and ankle landmarks (`Auto` / `Left` / `Right` leg selection)
- A 2D knee-angle estimate and repetition counters for all four exercises
- Four playable games: **Open the Gate**, **Kick the Ball**, **Climb the Hill**, and **Steady the Boat**
- Automatic session completion at **20 repetitions** (with an option to stop anytime) and an encouraging summary stored in IndexedDB on this computer

## What is intentionally not in yet

The cognitive tasks and adaptive progression wait until this tracking loop is reliable. Movement targets in `src/config.ts` are demonstration settings for the prototype. They are not a physiotherapy prescription.

## Stack

TypeScript, Vite, Phaser 3, MediaPipe Pose Landmarker, and IndexedDB. No Python, OpenCV, or application server.
