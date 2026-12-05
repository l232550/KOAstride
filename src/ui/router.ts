import { EXTENDED_ANGLE, FLEXED_ANGLE, MIN_LANDMARK_VISIBILITY } from "../config";
import { KneeExtensionCoach } from "../exercise/kneeExtension";
import { setKickAngle, startKickGame } from "../game/kickGame";
import { PoseTracker, type PreferredSide } from "../pose/PoseTracker";
import { live, resetLiveSession } from "../session";
import { latestSession, saveSession } from "../storage/db";
import type { PoseFrame, SessionRecord } from "../types";

const tracker = new PoseTracker();
const coach = new KneeExtensionCoach();

const AUTO_START_MS = 3000;

let playing = false;
let paused = false;
let game: { destroy: (removeCanvas: boolean) => void } | null = null;
let stableSince: number | null = null;
let countdownStart: number | null = null;
let autoStartPaused = false;
let screen = "welcome";
let saved = false;
let modelWarning = "";

const PAIN_WORDS = [
  "No pain",
  "Very mild",
  "Mild",
  "Uncomfortable",
  "Moderate",
  "Distracting",
  "Distressing",
  "Severe",
  "Very severe",
  "Extreme",
  "Worst pain",
];

export function startApp(): void {
  tracker.onFrame = (frame) => {
    if (playing && !paused) {
      coach.tick(frame, performance.now());
      if (frame.angle != null && frame.confidence >= MIN_LANDMARK_VISIBILITY && live.startedAt) {
        live.angleSum += frame.angle;
        live.angleSamples += 1;
        live.peakAngle = live.peakAngle == null ? frame.angle : Math.max(live.peakAngle, frame.angle);
      }
    }
    setKickAngle(playing ? frame.angle : null);
    updateLiveReadouts(frame);
  };
  tracker.onError = (message) => setStatus(message);
  window.addEventListener("pagehide", () => tracker.stopCamera());
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && playing) setStopDialog(true);
  });

  if (!isDemo()) {
    void tracker.prepare().catch(() => {
      modelWarning =
        "The pose model could not be downloaded. Check your connection, then refresh the page.";
      setStatus(modelWarning);
    });
  }
  void showWelcome();
}

function isDemo(): boolean {
  return new URLSearchParams(location.search).has("demo");
}

function app(): HTMLElement {
  const root = document.querySelector<HTMLElement>("#app");
  if (!root) throw new Error("App root is missing.");
  return root;
}

function mount(html: string): void {
  const preview = document.querySelector("#preview");
  const park = document.querySelector("#park");
  if (preview && park) park.appendChild(preview);
  app().innerHTML = html;
}

function shell(body: string, step: string): string {
  return `
    <div class="page">
      <header class="top">
        <div class="brand">
          <span class="mark" aria-hidden="true"></span>
          <div>
            <strong>KOAstride</strong>
            <small>Move. Think. Progress.</small>
          </div>
        </div>
        ${step ? `<p class="step">${step}</p>` : ""}
      </header>
      ${isDemo() ? `<p class="demo-banner">Practice motion is on. The camera is not being used.</p>` : ""}
      ${body}
    </div>
  `;
}

function focusHeading(): void {
  document.querySelector<HTMLElement>("h1")?.focus();
}

async function showWelcome(): Promise<void> {
  screen = "welcome";
  playing = false;
  document.body.classList.remove("playing");
  mount(shell(
    `
    <div class="hero" aria-hidden="true">
      <i class="sun"></i>
      <i class="cloud"></i>
      <i class="hill"></i>
      <i class="hill far"></i>
      <i class="ball"></i>
    </div>
    <section class="card stack">
      <h1 tabindex="-1">Welcome</h1>
      <p>KOAstride turns a seated knee exercise into a small game. You sit side-on to your webcam, straighten your knee, and kick a ball.</p>
      <div class="disclaimer">
        <p>This is a student prototype, not a medical device. It does not diagnose your knee, and the angle on screen is an estimate from a flat camera image — not a clinical measurement.</p>
        <p>Follow the plan your physiotherapist gave you. Stop if pain increases.</p>
        <p>Your camera picture stays on this computer. It is not recorded or uploaded. A pose model is downloaded so the app can run without a server.</p>
      </div>
      <p id="history" class="note">Checking this computer for a saved session…</p>
      <div class="actions">
        <button class="btn" id="begin" type="button">Begin</button>
      </div>
    </section>
    `,
    "",
  ));
  document.querySelector("#begin")?.addEventListener("click", begin);
  focusHeading();
  const history = document.querySelector("#history");
  if (!history) return;
  try {
    const last = await latestSession();
    history.textContent = last
      ? `Last session on this computer: ${last.reps} kicks, score ${last.score}.`
      : "No sessions saved on this computer yet.";
  } catch {
    history.textContent = "Saved sessions are unavailable in this browser.";
  }
}

function begin(): void {
  resetLiveSession();
  coach.reset();
  saved = false;
  stableSince = null;
  countdownStart = null;
  autoStartPaused = false;
  showPain("before");
}

function showPain(when: "before" | "after"): void {
  screen = when === "before" ? "pain-before" : "pain-after";
  const title = when === "before" ? "How is your knee pain right now?" : "How is your knee pain after that?";
  const step = when === "before" ? "Step 1 of 3" : "Almost done";
  mount(shell(
    `
    <section class="card stack">
      <h1 tabindex="-1">${title}</h1>
      <p>Choose a number from 0 to 10. This stays on this computer with your session.</p>
      <div class="pain-grid" id="pain-grid">
        ${PAIN_WORDS.map((_, index) => `<button type="button" aria-pressed="false">${index}</button>`).join("")}
      </div>
      <p id="pain-caption" class="note" aria-live="polite">Choose the number that fits right now.</p>
      <p id="pain-warning" class="warning" hidden>${
        when === "before"
          ? "Pain is high. Check with your physiotherapist before you exercise. You can still continue, or press Not now."
          : "Pain is still high. Let your physiotherapist know before you do more."
      }</p>
      <div class="actions">
        <button class="btn" id="pain-next" type="button" disabled>${when === "before" ? "Continue" : "See my session"}</button>
        <button class="btn secondary" id="pain-skip" type="button">Prefer not to say</button>
        ${when === "before" ? `<button class="btn secondary" id="pain-cancel" type="button">Not now</button>` : ""}
      </div>
    </section>
    `,
    step,
  ));

  let selected: number | null = null;
  const caption = document.querySelector("#pain-caption");
  const warning = document.querySelector<HTMLElement>("#pain-warning");
  const next = document.querySelector<HTMLButtonElement>("#pain-next");
  document.querySelectorAll<HTMLButtonElement>("#pain-grid button").forEach((button) => {
    button.addEventListener("click", () => {
      selected = Number(button.textContent);
      document.querySelectorAll("#pain-grid button").forEach((other) => {
        other.setAttribute("aria-pressed", other === button ? "true" : "false");
      });
      if (caption) caption.textContent = `${selected} — ${PAIN_WORDS[selected] ?? ""}`;
      if (warning) {
        const jumped = when === "after" && live.painBefore != null && selected >= live.painBefore + 2;
        if (when === "after" && jumped && selected < 7) {
          warning.textContent = "Your pain went up after exercising. Rest your knee and mention this to your physiotherapist.";
          warning.hidden = false;
        } else {
          warning.textContent =
            when === "before"
              ? "Pain is high. Check with your physiotherapist before you exercise. You can still continue, or press Not now."
              : "Pain is still high. Let your physiotherapist know before you do more.";
          warning.hidden = selected < 7;
        }
      }
      if (next) next.disabled = false;
    });
  });
  next?.addEventListener("click", () => acceptPain(when, selected));
  document.querySelector("#pain-skip")?.addEventListener("click", () => acceptPain(when, null));
  document.querySelector("#pain-cancel")?.addEventListener("click", () => {
    void showWelcome();
  });
  focusHeading();
}

function acceptPain(when: "before" | "after", value: number | null): void {
  if (when === "before") {
    live.painBefore = value;
    showInstructions();
    return;
  }
  live.painAfter = value;
  void showDone();
}

function showInstructions(): void {
  screen = "instructions";
  const preferred = tracker.getPreferredSide();
  mount(shell(
    `
    <section class="card stack">
      <h1 tabindex="-1">How to play: Kick the ball</h1>
      <p>Read these steps before you step back to your chair. This round uses a seated knee extension — the character's leg follows your knee.</p>
      <ol class="steps">
        <li>Turn on your camera on the next screen, then sit sideways about two metres back.</li>
        <li>Start with your knee bent.</li>
        <li>Straighten your knee toward the ball.</li>
        <li>Hold it there to charge a stronger kick, then bend again to kick.</li>
        <li>When your pose is steady on the next screen, the game starts automatically in 3 seconds.</li>
      </ol>
      <div class="side-picker" role="group" aria-label="Which leg to track">
        <span class="note">Leg to track (you can leave this on Auto):</span>
        <button class="chip" type="button" data-side="auto" aria-pressed="${preferred === "auto"}">Auto</button>
        <button class="chip" type="button" data-side="left" aria-pressed="${preferred === "left"}">Left</button>
        <button class="chip" type="button" data-side="right" aria-pressed="${preferred === "right"}">Right</button>
      </div>
      <div class="disclaimer">
        <p>Stop if anything hurts, feels unstable, or makes you dizzy. Demonstration targets are ~${FLEXED_ANGLE}° bent and ~${EXTENDED_ANGLE}° straight, not a clinical prescription.</p>
      </div>
      <div class="actions">
        <button class="btn" id="to-camera" type="button">Continue to camera setup</button>
        <button class="btn secondary" id="back-pain" type="button">Back</button>
      </div>
    </section>
    `,
    "Step 2 of 3",
  ));
  bindSidePicker();
  document.querySelector("#to-camera")?.addEventListener("click", showCamera);
  document.querySelector("#back-pain")?.addEventListener("click", () => showPain("before"));
  focusHeading();
}

function showCamera(): void {
  screen = "camera";
  stableSince = null;
  countdownStart = null;
  autoStartPaused = false;
  const preferred = tracker.getPreferredSide();
  mount(shell(
    `
    <section class="card stack">
      <h1 tabindex="-1">Set up your camera</h1>
      <p>Turn on your camera, then sit sideways about two metres away with your whole leg in view. Once steady, the game starts automatically so you don't have to walk back to click.</p>
      <div class="layout">
        <div class="stack">
          <div id="preview-slot"></div>
          <div class="side-picker" role="group" aria-label="Which leg to track">
            <span class="note">Leg to track:</span>
            <button class="chip" type="button" data-side="auto" aria-pressed="${preferred === "auto"}">Auto</button>
            <button class="chip" type="button" data-side="left" aria-pressed="${preferred === "left"}">Left</button>
            <button class="chip" type="button" data-side="right" aria-pressed="${preferred === "right"}">Right</button>
          </div>
        </div>
        <div class="stack">
          <p class="angle-hero" id="check-angle" aria-live="polite">—</p>
          <div class="range-meter" aria-hidden="true">
            <div class="range-track"><div id="setup-range-fill"></div></div>
            <div class="range-labels"><span>Bent (${FLEXED_ANGLE}°)</span><span>Straight (${EXTENDED_ANGLE}°)</span></div>
          </div>
          <p id="check-side" class="note">Leg not visible yet</p>
          <p id="check-framing" class="note" aria-live="polite"></p>
          <ul class="checks">
            <li id="status-camera">Camera on</li>
            <li id="status-leg">Hip, knee and ankle visible</li>
            <li id="status-steady">Held steady for a moment</li>
          </ul>
          <div id="auto-start-box" class="auto-start">
            <div class="auto-start-head">
              <strong id="auto-start-text" aria-live="polite">Waiting for your leg to appear in view…</strong>
              <button class="chip" id="pause-autostart" type="button" hidden>Pause</button>
            </div>
            <div class="range-track" aria-hidden="true"><div id="auto-start-fill"></div></div>
          </div>
          <p id="camera-status" class="note" aria-live="polite">${modelWarning || "The camera stays off until you turn it on."}</p>
          <div class="actions">
            <button class="btn" id="start-camera" type="button">${isDemo() ? "Start practice motion" : "Turn on camera"}</button>
            <button class="btn" id="continue-btn" type="button" disabled>Start now</button>
            <button class="btn secondary" id="back-instructions" type="button">Back</button>
          </div>
        </div>
      </div>
      <p class="note">Demonstration targets, not a prescription: a bent knee is about ${FLEXED_ANGLE}°, and a straightened knee is about ${EXTENDED_ANGLE}°. Your physiotherapist should set the ranges that are right for you.</p>
    </section>
    `,
    "Step 3 of 3",
  ));
  placePreview();
  bindSidePicker();
  if (tracker.isLive()) {
    const button = document.querySelector<HTMLButtonElement>("#start-camera");
    if (button) button.hidden = true;
    markCheck("status-camera", true);
    updateAutoStartUI(false, 0);
    setStatus(
      isDemo()
        ? "Practice motion is running. This is a sample leg, not your camera."
        : "Camera is on. Sit side-on so your hip, knee and ankle are in view.",
    );
  }
  document.querySelector("#start-camera")?.addEventListener("click", () => {
    void startTracking();
  });
  document.querySelector("#continue-btn")?.addEventListener("click", () => {
    stableSince = null;
    countdownStart = null;
    showPlay();
  });
  document.querySelector("#back-instructions")?.addEventListener("click", showInstructions);
  document.querySelector("#pause-autostart")?.addEventListener("click", () => {
    autoStartPaused = !autoStartPaused;
    countdownStart = null;
    const btn = document.querySelector<HTMLButtonElement>("#pause-autostart");
    if (btn) btn.textContent = autoStartPaused ? "Resume" : "Pause";
    updateAutoStartUI(false, 0);
  });
  updateAutoStartUI(false, 0);
  focusHeading();
}

function bindSidePicker(): void {
  document.querySelectorAll<HTMLButtonElement>(".side-picker button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const side = (btn.dataset.side as PreferredSide | undefined) ?? "auto";
      tracker.setPreferredSide(side);
      stableSince = null;
      countdownStart = null;
      document.querySelectorAll(".side-picker button").forEach((other) => {
        other.setAttribute("aria-pressed", other === btn ? "true" : "false");
      });
    });
  });
}

async function startTracking(): Promise<void> {
  const button = document.querySelector<HTMLButtonElement>("#start-camera");
  if (button) {
    button.disabled = true;
    button.textContent = "Starting…";
  }
  setStatus(isDemo() ? "Starting practice motion…" : "Getting the pose model and camera ready…");
  try {
    if (isDemo()) tracker.startDemo();
    else await tracker.startCamera();
    if (button) button.hidden = true;
    setStatus(
      isDemo()
        ? "Practice motion is running. This is a sample leg, not your camera."
        : "Camera is on. Sit side-on so your hip, knee and ankle are in view.",
    );
    markCheck("status-camera", true);
    updateAutoStartUI(false, 0);
  } catch (error) {
    if (button) {
      button.disabled = false;
      button.textContent = "Try again";
    }
    setStatus(cameraErrorMessage(error));
  }
}

function showPlay(): void {
  screen = "play";
  playing = true;
  paused = false;
  coach.reset();
  live.startedAt = Date.now();
  live.angleSum = 0;
  live.angleSamples = 0;
  live.peakAngle = null;
  document.body.classList.add("playing");
  mount(`
    <section class="play-screen">
      ${isDemo() ? `<p class="demo-banner">Practice motion is on. The camera is not being used.</p>` : ""}
      <header class="play-bar">
        <div class="brand">
          <span class="mark" aria-hidden="true"></span>
          <div>
            <strong>KOAstride</strong>
            <small>Kick the ball</small>
          </div>
        </div>
        <button class="btn danger" id="stop-btn" type="button">Stop</button>
      </header>
      <div class="hud">
        <div class="stat"><span>Knee angle</span><strong id="angle-readout" aria-live="polite">—</strong></div>
        <div class="stat"><span>Kicks</span><strong id="rep-readout">0</strong></div>
        <div class="stat"><span>Score</span><strong id="score-readout">0</strong></div>
        <div class="power"><span>Kick power</span><div class="bar"><div id="power-fill"></div></div></div>
      </div>
      <p id="feedback" class="feedback" aria-live="polite">Bend your knee to get ready.</p>
      <div class="play-grid">
        <div class="stage-wrap">
          <div id="stage"></div>
        </div>
        <aside class="camera-panel stack">
          <div id="preview-slot" class="preview-slot"></div>
          <p id="tracking-note" class="note"></p>
        </aside>
      </div>
      <div id="stop-dialog" class="dialog-back" hidden>
        <div class="dialog stack" role="dialog" aria-modal="true" aria-labelledby="stop-title">
          <h2 id="stop-title">End this session?</h2>
          <p>Your kicks so far will be saved on this computer. The camera turns off when you end.</p>
          <div class="actions">
            <button class="btn secondary" id="keep-going" type="button">Keep exercising</button>
            <button class="btn danger" id="end-session" type="button">End session</button>
          </div>
        </div>
      </div>
    </section>
  `);
  placePreview();
  const stage = document.querySelector<HTMLElement>("#stage");
  if (!stage) return;
  game?.destroy(true);
  game = startKickGame(stage, coach);
  document.querySelector("#stop-btn")?.addEventListener("click", () => setStopDialog(true));
  document.querySelector("#keep-going")?.addEventListener("click", () => setStopDialog(false));
  document.querySelector("#end-session")?.addEventListener("click", finishPlaying);
  document.querySelector<HTMLButtonElement>("#stop-btn")?.focus();
}

function setStopDialog(open: boolean): void {
  paused = open;
  if (!open) coach.resetClock();
  const dialog = document.querySelector<HTMLElement>("#stop-dialog");
  if (dialog) dialog.hidden = !open;
  if (open) document.querySelector<HTMLButtonElement>("#keep-going")?.focus();
  else document.querySelector<HTMLButtonElement>("#stop-btn")?.focus();
}

function finishPlaying(): void {
  playing = false;
  paused = false;
  game?.destroy(true);
  game = null;
  tracker.stopCamera();
  document.body.classList.remove("playing");
  showPain("after");
}

async function showDone(): Promise<void> {
  screen = "done";
  const record = buildRecord();
  let saveNote = "Saved on this computer. Nothing was uploaded.";
  if (!saved) {
    try {
      await saveSession(record);
      saved = true;
    } catch {
      saveNote = "The summary is below, but this browser could not store it.";
    }
  }
  mount(shell(
    `
    <section class="card stack">
      <h1 tabindex="-1">Session complete</h1>
      <div class="summary">
        <div class="stat"><span>Kicks</span><strong>${record.reps}</strong></div>
        <div class="stat"><span>Score</span><strong>${record.score}</strong></div>
        <div class="stat"><span>Time</span><strong>${formatDuration(record.durationMs)}</strong></div>
        <div class="stat"><span>Pain before</span><strong>${formatPain(record.painBefore)}</strong></div>
        <div class="stat"><span>Pain after</span><strong>${formatPain(record.painAfter)}</strong></div>
        <div class="stat"><span>Typical angle</span><strong>${record.meanAngle == null ? "—" : `${record.meanAngle}°`}</strong></div>
        <div class="stat"><span>Best reach</span><strong>${record.peakAngle == null ? "—" : `${record.peakAngle}°`}</strong></div>
      </div>
      <p class="note">${saveNote}</p>
      <div class="disclaimer">
        <p>The angle is a 2D camera estimate for feedback during the game. It is not a measurement you should use for diagnosis or for changing a clinical programme on your own.</p>
      </div>
      <div class="actions">
        <button class="btn" id="again" type="button">New session</button>
      </div>
    </section>
    `,
    "",
  ));
  document.querySelector("#again")?.addEventListener("click", () => {
    void showWelcome();
  });
  focusHeading();
}

function buildRecord(): SessionRecord {
  const view = coach.view();
  const endedAt = Date.now();
  const startedAt = live.startedAt ?? endedAt;
  return {
    id: live.id,
    exercise: "kick-the-ball",
    startedAt,
    endedAt,
    reps: view.reps,
    score: view.score,
    painBefore: live.painBefore,
    painAfter: live.painAfter,
    durationMs: Math.max(0, endedAt - startedAt),
    meanAngle: live.angleSamples > 0 ? Math.round(live.angleSum / live.angleSamples) : null,
    peakAngle: live.peakAngle != null ? Math.round(live.peakAngle) : null,
  };
}

function updateLiveReadouts(frame: PoseFrame): void {
  const angleText = frame.angle == null ? "—" : `${Math.round(frame.angle)}°`;
  const angleReadout = document.querySelector("#angle-readout");
  if (angleReadout) angleReadout.textContent = frame.angle == null ? "—" : angleText;

  const checkAngle = document.querySelector("#check-angle");
  if (checkAngle) checkAngle.textContent = angleText;

  const setupFill = document.querySelector<HTMLElement>("#setup-range-fill");
  if (setupFill) {
    const pct =
      frame.angle == null
        ? 0
        : Math.max(0, Math.min(100, ((frame.angle - FLEXED_ANGLE) / (EXTENDED_ANGLE - FLEXED_ANGLE)) * 100));
    setupFill.style.width = `${Math.round(pct)}%`;
  }

  const side = document.querySelector("#check-side");
  if (side) {
    side.textContent = frame.side
      ? `Watching your ${frame.side} leg. Left and right mean your own left and right.`
      : "Leg not visible yet";
  }

  const tracked = frame.angle != null && frame.confidence >= MIN_LANDMARK_VISIBILITY;
  const framing = document.querySelector("#check-framing");
  if (framing) {
    framing.textContent =
      tracked && !frame.inFrame
        ? "Move back a little so your hip, knee and ankle stay away from the edges."
        : "";
  }

  if (screen === "camera") {
    const now = performance.now();
    markCheck("status-leg", tracked);
    if (tracked) {
      if (stableSince == null) stableSince = now;
    } else {
      stableSince = null;
      countdownStart = null;
    }
    const steady = stableSince != null && now - stableSince > 800;
    markCheck("status-steady", steady);
    const continueBtn = document.querySelector<HTMLButtonElement>("#continue-btn");
    if (continueBtn) continueBtn.disabled = !steady;

    if (steady && !autoStartPaused) {
      if (countdownStart == null) countdownStart = now;
      const elapsed = now - countdownStart;
      if (elapsed >= AUTO_START_MS) {
        stableSince = null;
        countdownStart = null;
        showPlay();
        return;
      }
      updateAutoStartUI(true, elapsed / AUTO_START_MS);
    } else {
      if (!steady) countdownStart = null;
      updateAutoStartUI(steady, 0);
    }
  }

  const view = coach.view();
  const reps = document.querySelector("#rep-readout");
  const score = document.querySelector("#score-readout");
  const feedback = document.querySelector("#feedback");
  const power = document.querySelector<HTMLElement>("#power-fill");
  const tracking = document.querySelector("#tracking-note");
  if (reps) reps.textContent = String(view.reps);
  if (score) score.textContent = String(view.score);
  if (feedback && playing) feedback.textContent = view.feedback;
  if (power) power.style.width = `${Math.round(view.power * 100)}%`;
  if (tracking && playing) {
    if (!frame.side) {
      tracking.textContent = "Move so your hip, knee and ankle are visible.";
    } else if (!frame.inFrame) {
      tracking.textContent = `Watching your ${frame.side} leg — step back slightly to stay inside the frame.`;
    } else {
      tracking.textContent = `Watching your ${frame.side} leg. The angle is an estimate.`;
    }
  }
}

function updateAutoStartUI(steady: boolean, progress: number): void {
  const box = document.querySelector("#auto-start-box");
  const text = document.querySelector("#auto-start-text");
  const fill = document.querySelector<HTMLElement>("#auto-start-fill");
  const pauseBtn = document.querySelector<HTMLButtonElement>("#pause-autostart");
  if (!box || !text || !fill || !pauseBtn) return;

  box.classList.toggle("active", steady && !autoStartPaused);
  pauseBtn.hidden = !steady;

  if (!steady) {
    text.textContent = tracker.isLive()
      ? "Sit side-on so your whole leg is in view to start automatically…"
      : "Turn on your camera first, then sit sideways in view.";
    fill.style.width = "0%";
    return;
  }

  if (autoStartPaused) {
    text.textContent = "Auto-start paused. Press Start now or Resume whenever ready.";
    fill.style.width = "0%";
    return;
  }

  const remaining = Math.max(1, Math.ceil(((1 - progress) * AUTO_START_MS) / 1000));
  text.textContent = `Pose ready! Starting Kick the Ball in ${remaining}…`;
  fill.style.width = `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%`;
}

function markCheck(id: string, ok: boolean): void {
  document.querySelector(`#${id}`)?.classList.toggle("ok", ok);
}

function setStatus(message: string): void {
  const status = document.querySelector("#camera-status");
  if (status) status.textContent = message;
}

function placePreview(): void {
  const slot = document.querySelector("#preview-slot");
  const preview = document.querySelector("#preview");
  const park = document.querySelector("#park");
  if (!preview) return;
  if (slot) slot.appendChild(preview);
  else park?.appendChild(preview);
}

function cameraErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Camera permission was blocked. Allow the camera for this site in the browser, then try again.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "No camera was found. Connect a webcam and try again.";
  }
  if (name === "NotReadableError") {
    return "The camera is busy in another app. Close that app and try again.";
  }
  if (!window.isSecureContext) {
    return "The camera needs a secure page. Open KOAstride from localhost or https.";
  }
  if (modelWarning) return modelWarning;
  return "The camera could not be started. You can try again.";
}

function formatPain(value: number | null): string {
  return value == null ? "—" : String(value);
}

function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  if (minutes <= 0) return `${seconds}s`;
  return `${minutes}m ${seconds}s`;
}
