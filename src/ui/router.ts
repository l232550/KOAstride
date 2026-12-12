import { playPartyPopperSound, playRepSound, playVictorySound, playWelcomeSound, unlockAudio } from "../audio/sounds";
import {
  BOAT_STAND_MIN,
  DEMO_MODE_REP_GOAL,
  EXTENDED_ANGLE,
  FLEXED_ANGLE,
  GATE_FLEX_ANGLE,
  GATE_START_ANGLE,
  MIN_LANDMARK_VISIBILITY,
  REP_GOAL,
  SQUAT_ANGLE,
  STAND_ANGLE,
  targetReps,
} from "../config";
import { ClimbHillCoach } from "../exercise/climbHill";
import { KneeExtensionCoach } from "../exercise/kneeExtension";
import { OpenGateCoach } from "../exercise/openGate";
import { SteadyBoatCoach } from "../exercise/steadyBoat";
import { startBoatGame } from "../game/boatGame";
import { setClimbAngle, startClimbGame } from "../game/climbGame";
import { startGateGame } from "../game/gateGame";
import { setKickAngle, startKickGame } from "../game/kickGame";
import { PoseTracker, type PreferredSide } from "../pose/PoseTracker";
import { live, resetLiveSession } from "../session";
import { latestSession, saveSession } from "../storage/db";
import type { ExerciseId, PoseFrame, SessionRecord } from "../types";

const tracker = new PoseTracker();
const coach = new KneeExtensionCoach();
const climbCoach = new ClimbHillCoach();
const boatCoach = new SteadyBoatCoach();
const gateCoach = new OpenGateCoach();

const AUTO_START_MS = 3000;

let selectedExercise: ExerciseId = "open-the-gate";
let playing = false;
let paused = false;
let autoFinishTimer: number | null = null;
let lastRepCount = 0;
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
      if (selectedExercise === "climb-the-hill") climbCoach.tick(frame, performance.now());
      else if (selectedExercise === "steady-the-boat") boatCoach.tick(frame, performance.now());
      else if (selectedExercise === "open-the-gate") gateCoach.tick(frame, performance.now());
      else coach.tick(frame, performance.now());
      if (frame.angle != null && frame.confidence >= MIN_LANDMARK_VISIBILITY && live.startedAt) {
        live.angleSum += frame.angle;
        live.angleSamples += 1;
        live.peakAngle = live.peakAngle == null ? frame.angle : Math.max(live.peakAngle, frame.angle);
      }
      const activeReps =
        selectedExercise === "climb-the-hill"
          ? climbCoach.view().reps
          : selectedExercise === "steady-the-boat"
            ? boatCoach.view().reps
            : selectedExercise === "open-the-gate"
              ? gateCoach.view().reps
              : coach.view().reps;
      if (activeReps > lastRepCount) {
        lastRepCount = activeReps;
        if (activeReps >= targetReps(isDemo())) {
          playVictorySound();
        } else {
          playRepSound();
        }
      }
      if (activeReps >= targetReps(isDemo()) && autoFinishTimer == null) {
        autoFinishTimer = window.setTimeout(() => {
          autoFinishTimer = null;
          if (playing) finishPlaying();
        }, 1200);
      }
    }
    setKickAngle(playing && selectedExercise === "kick-the-ball" ? frame.angle : null);
    setClimbAngle(playing && selectedExercise === "climb-the-hill" ? frame.angle : null);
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
  showIntro();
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

function renderStepper(step: 1 | 2 | 3 | "after" | ""): string {
  if (!step) return "";
  if (step === "after") return `<span class="badge">Almost done</span>`;
  const labels = ["Pain check", "Guide", "Camera"];
  return `
    <nav class="stepper" aria-label="Setup progress">
      ${labels
      .map((label, i) => {
        const num = i + 1;
        const cls = num < step ? "is-done" : num === step ? "is-active" : "";
        return `<span class="step-pill ${cls}">${num}. ${label}</span>`;
      })
      .join("")}
    </nav>
  `;
}

function shell(body: string, step: 1 | 2 | 3 | "after" | ""): string {
  return `
    <div class="page">
      <header class="top">
        <button class="brand brand-btn" id="brand-about" type="button" title="About KOAstride">
          <span class="mark" aria-hidden="true"></span>
          <span>
            <strong>KOAstride</strong>
            <small>Move. Think. Progress.</small>
          </span>
        </button>
        <div class="top-right">
          ${renderStepper(step)}
          ${step === "" ? `<button class="circle-btn" id="contact-btn" type="button" aria-label="Contact" title="Contact">✉</button>` : ""}
        </div>
      </header>
      ${isDemo() ? `<p class="demo-banner">Practice motion is on (demo goal: ${DEMO_MODE_REP_GOAL} reps — real games require ${REP_GOAL} reps to complete).</p>` : ""}
      ${body}
      <div id="about-dialog" class="dialog-back" hidden>
        <div class="dialog stack" role="dialog" aria-modal="true" aria-labelledby="about-title">
          <h2 id="about-title">About KOAstride</h2>
          <p><strong>A collaborative interdisciplinary project</strong> developed as part of a university project for the <strong>MS Physiotherapy program</strong>, bringing together software engineering and clinical physiotherapy expertise.</p>
          <p>The application was developed by <strong>Tooba Nadeem</strong>, a 7th-semester BS Software Engineering student at FAST NUCES, in collaboration with <strong>Dr. Ahmed Saffee Ali</strong>, a practicing physiotherapist in Pakistan, who contributed his clinical knowledge and domain expertise.</p>
          <p>The project aims to support individuals with <strong>Knee Osteoarthritis (KOA)</strong> through an affordable, desktop-based, webcam-controlled rehabilitation game that integrates guided knee exercises with interactive cognitive challenges.</p>
          <div class="actions">
            <button class="btn" id="about-close" type="button">Close</button>
          </div>
        </div>
      </div>
      <div id="contact-dialog" class="dialog-back" hidden>
        <div class="dialog stack" role="dialog" aria-modal="true" aria-labelledby="contact-title">
          <h2 id="contact-title">Contact</h2>
          <div class="stack-sm">
            <strong>The Developer &lt;3</strong>
            <p class="note">Tooba Nadeem</p>
            <p class="note">LinkedIn: <a href="https://www.linkedin.com/in/tooba-nadeem/" target="_blank" rel="noreferrer">linkedin.com/in/tooba-nadeem</a></p>
            <p class="note">GitHub: <a href="https://github.com/l232550" target="_blank" rel="noreferrer">github.com/l232550</a></p>
          </div>
          <div class="stack-sm">
            <strong>The Domain Expert :D</strong>
            <p class="note">Dr. Ahmed Saffee Ali</p>
            <p class="note">LinkedIn: <a href="https://www.linkedin.com/in/ahmed-saffee-ali-6386b6205/" target="_blank" rel="noreferrer">linkedin.com/in/ahmed-saffee-ali-6386b6205</a></p>
          </div>
          <div class="actions">
            <button class="btn" id="contact-close" type="button">Close</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function bindAboutDialog(): void {
  const about = document.querySelector<HTMLElement>("#about-dialog");
  const contact = document.querySelector<HTMLElement>("#contact-dialog");
  document.querySelector("#brand-about")?.addEventListener("click", () => {
    if (about) about.hidden = false;
    document.querySelector<HTMLButtonElement>("#about-close")?.focus();
  });
  document.querySelector("#about-close")?.addEventListener("click", () => {
    if (about) about.hidden = true;
  });
  document.querySelector("#contact-btn")?.addEventListener("click", () => {
    if (contact) contact.hidden = false;
    document.querySelector<HTMLButtonElement>("#contact-close")?.focus();
  });
  document.querySelector("#contact-close")?.addEventListener("click", () => {
    if (contact) contact.hidden = true;
  });
}

function showIntro(): void {
  screen = "intro";
  playing = false;
  document.body.classList.remove("playing");
  mount(`
    <div class="pixel-intro">
      <div class="pixel-sky" aria-hidden="true">
        <div class="pixel-sun"></div>
        <div class="pixel-cloud c1"></div>
        <div class="pixel-cloud c2"></div>
      </div>

      <main class="pixel-center">
        <div class="pixel-brand-hero">
          <span class="mark pixel-hero-mark" aria-hidden="true"></span>
          <h1 class="pixel-brand-title" tabindex="-1">KOAstride</h1>
        </div>
        <p class="pixel-tagline">Move. Think. Progress.</p>
        <p class="pixel-desc">Guided knee rehabilitation meets 2D adventure — right from your webcam.</p>
        <button class="pixel-start-btn" id="enter-app" type="button">▶ START</button>
      </main>

      <div class="pixel-ground" aria-hidden="true">
        <svg viewBox="0 0 320 90" preserveAspectRatio="none" shape-rendering="crispEdges">
          <!-- Distant pixel hills -->
          <path d="M0 54 H24 V46 H48 V38 H84 V46 H108 V54 H156 V46 H184 V36 H224 V46 H252 V54 H320 V90 H0 Z" fill="#6ab87e"/>
          <!-- Foreground grass & dirt -->
          <rect x="0" y="58" width="320" height="10" fill="#4f9d64"/>
          <rect x="0" y="68" width="320" height="22" fill="#8b5a3c"/>
          <!-- Pixel flowers -->
          <rect x="34" y="52" width="4" height="6" fill="#2d6e3e"/>
          <rect x="32" y="48" width="8" height="4" fill="#ffe066"/>
          <rect x="34" y="46" width="4" height="8" fill="#ffe066"/>
          <rect x="266" y="52" width="4" height="6" fill="#2d6e3e"/>
          <rect x="264" y="48" width="8" height="4" fill="#ff9ebb"/>
          <rect x="266" y="46" width="4" height="8" fill="#ff9ebb"/>
          <!-- Pixel mushrooms -->
          <rect x="86" y="50" width="6" height="8" fill="#fff3d6"/>
          <rect x="82" y="44" width="14" height="6" fill="#e05344"/>
          <rect x="85" y="46" width="3" height="2" fill="#ffffff"/>
          <rect x="91" y="45" width="3" height="2" fill="#ffffff"/>
          <rect x="218" y="51" width="5" height="7" fill="#fff3d6"/>
          <rect x="215" y="46" width="11" height="5" fill="#e05344"/>
          <rect x="218" y="47" width="2" height="2" fill="#ffffff"/>
        </svg>
      </div>
    </div>
  `);
  playWelcomeSound();
  document.querySelector("#enter-app")?.addEventListener("click", () => {
    unlockAudio();
    playWelcomeSound();
    void showWelcome();
  });
  focusHeading();
}

function renderHeroArt(exercise: ExerciseId): string {
  if (exercise === "open-the-gate") {
    return `
      <svg viewBox="0 0 400 220" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect width="400" height="220" rx="20" fill="#E3F5EE"/>
        <circle cx="332" cy="54" r="24" fill="#F6D57A"/>
        <path d="M0 164H400V220H0V164Z" fill="#6DBB8A"/>
        <path d="M150 220L178 164H222L250 220H150Z" fill="#EFE4CA"/>
        <rect x="132" y="96" width="20" height="86" rx="6" fill="#D5E3DE"/>
        <rect x="248" y="96" width="20" height="86" rx="6" fill="#D5E3DE"/>
        <rect x="154" y="108" width="42" height="68" rx="6" fill="#17806D"/>
        <rect x="204" y="108" width="42" height="68" rx="6" fill="#17806D"/>
        <path d="M144 96C160 66 240 66 256 96" stroke="#F6D57A" stroke-width="5" stroke-linecap="round"/>
      </svg>
    `;
  }
  if (exercise === "steady-the-boat") {
    return `
      <svg viewBox="0 0 400 220" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect width="400" height="220" rx="20" fill="#E3F5EE"/>
        <circle cx="332" cy="54" r="24" fill="#F6D57A"/>
        <path d="M0 156H400V220H0V156Z" fill="#5DA9B8"/>
        <path d="M130 144H270L252 172H148L130 144Z" fill="#C8844C"/>
        <line x1="200" y1="144" x2="200" y2="62" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round"/>
        <polygon points="203,65 256,126 203,132" fill="#17806D"/>
        <polygon points="197,74 156,124 197,130" fill="#F6D57A"/>
      </svg>
    `;
  }
  if (exercise === "climb-the-hill") {
    return `
      <svg viewBox="0 0 400 220" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="skyClimb" x1="0" y1="0" x2="0" y2="220" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#DDF2EA"/>
            <stop offset="1" stop-color="#F2FAF7"/>
          </linearGradient>
        </defs>
        <rect width="400" height="220" rx="20" fill="url(#skyClimb)"/>
        <circle cx="72" cy="52" r="32" fill="#FCE9B2" fill-opacity="0.55"/>
        <circle cx="72" cy="52" r="20" fill="#F6D57A"/>
        <path d="M120 220L270 72L400 220H120Z" fill="#95D0A8" fill-opacity="0.55"/>
        <path d="M0 196L54 188L332 76L400 76V220H0V196Z" fill="#6DBB8A"/>
        <path d="M54 188L332 76" stroke="#EFE4CA" stroke-width="10" stroke-linecap="round"/>
        <line x1="332" y1="76" x2="332" y2="34" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"/>
        <polygon points="332,34 364,44 332,54" fill="#E89B1E"/>
        <ellipse cx="170" cy="144" rx="18" ry="5" fill="#102A26" fill-opacity="0.16"/>
        <path d="M168 118L180 130L170 142" stroke="#0F5C4E" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="158" y="88" width="22" height="30" rx="9" fill="#17806D"/>
        <circle cx="169" cy="76" r="10" fill="#F2C7A5"/>
      </svg>
    `;
  }
  return `
    <svg viewBox="0 0 400 220" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="220" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#DDF2EA"/>
          <stop offset="1" stop-color="#F2FAF7"/>
        </linearGradient>
        <linearGradient id="hillGrad" x1="0" y1="150" x2="0" y2="220" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#6DBB8A"/>
          <stop offset="1" stop-color="#4B9A69"/>
        </linearGradient>
      </defs>
      <rect width="400" height="220" rx="20" fill="url(#skyGrad)"/>
      <circle cx="330" cy="52" r="36" fill="#FCE9B2" fill-opacity="0.55"/>
      <circle cx="330" cy="52" r="22" fill="#F6D57A"/>
      <path d="M0 166C76 138 164 146 244 162C306 174 356 154 400 140V220H0V166Z" fill="#95D0A8" fill-opacity="0.55"/>
      <path d="M0 176C94 156 196 154 294 172C338 180 374 174 400 168V220H0V176Z" fill="url(#hillGrad)"/>
      <path d="M126 158C158 158 186 134 194 102" stroke="#17806D" stroke-width="3" stroke-linecap="round" stroke-dasharray="5 6" opacity="0.55"/>
      <circle cx="194" cy="102" r="6" fill="#E89B1E"/>
      <path d="M88 112L134 136L194 102" stroke="#0F5C4E" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="134" cy="136" r="8" fill="#FFFFFF" stroke="#0F5C4E" stroke-width="3.5"/>
      <path d="M226 152C264 96 312 88 352 126" stroke="#17806D" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="4 6" opacity="0.45"/>
      <ellipse cx="228" cy="178" rx="18" ry="5" fill="#102A26" fill-opacity="0.16"/>
      <circle cx="228" cy="154" r="19" fill="#FFFFFF" stroke="#0F5C4E" stroke-width="3"/>
      <polygon points="228,144 236,150 233,159 223,159 220,150" fill="#0F5C4E"/>
      <path d="M332 104H368L378 168H332V104Z" fill="#FFFFFF" fill-opacity="0.22"/>
      <path d="M332 168V104H368" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M368 104L378 168" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/>
    </svg>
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
    <div class="welcome-grid">
      <section class="card stack">
        <p class="eyebrow">Physiotherapy Exergame</p>
        <h1 tabindex="-1">Move at your pace, right from home.</h1>
        <p>KOAstride turns a seated knee exercise into an interactive game. Sit side-on to your webcam, straighten your knee, and kick the ball.</p>
        <div class="session-pill">
          <span id="history">Checking this computer for a saved session…</span>
        </div>
        <div class="stack-sm">
          <p class="eyebrow">Choose an exercise</p>
          <div class="game-list" role="radiogroup" aria-label="Choose an exercise">
            <button class="game-card" type="button" data-exercise="open-the-gate" aria-pressed="${selectedExercise === "open-the-gate"}">
              <div>
                <strong>Open the Gate</strong>
                <small>Heel slides or knee flexion</small>
              </div>
              <span class="game-tag">Game 1</span>
            </button>
            <button class="game-card" type="button" data-exercise="kick-the-ball" aria-pressed="${selectedExercise === "kick-the-ball"}">
              <div>
                <strong>Kick the Ball</strong>
                <small>Seated knee extension</small>
              </div>
              <span class="game-tag">Game 2</span>
            </button>
            <button class="game-card" type="button" data-exercise="climb-the-hill" aria-pressed="${selectedExercise === "climb-the-hill"}">
              <div>
                <strong>Climb the Hill</strong>
                <small>Mini-squat or sit-to-stand</small>
              </div>
              <span class="game-tag">Game 3</span>
            </button>
            <button class="game-card" type="button" data-exercise="steady-the-boat" aria-pressed="${selectedExercise === "steady-the-boat"}">
              <div>
                <strong>Steady the Boat</strong>
                <small>Single-leg balance</small>
              </div>
              <span class="game-tag">Game 4</span>
            </button>
          </div>
        </div>
        <div class="actions">
          <button class="btn" id="begin" type="button">Begin session</button>
        </div>
      </section>
      <aside class="hero-visual" aria-hidden="true">
        <div class="hero-art" id="hero-art">
          ${renderHeroArt(selectedExercise)}
        </div>
        <div class="disclaimer">
          <p><strong>Prototype notice:</strong> Not a medical device or clinical goniometer. Follow your physiotherapist's plan and stop if pain increases.</p>
          <p><strong>Privacy:</strong> Camera frames stay strictly inside your browser and are never recorded or uploaded.</p>
        </div>
        <div class="flow-timeline">
          <div class="flow-item">
            <span class="flow-dot">1</span>
            <div>
              <strong>Quick Pain Check</strong>
              <small>Log 0–10 before &amp; after</small>
            </div>
          </div>
          <div class="flow-item">
            <span class="flow-dot">2</span>
            <div>
              <strong>Read Seated Guide</strong>
              <small>Choose Auto, Left, or Right leg</small>
            </div>
          </div>
          <div class="flow-item">
            <span class="flow-dot">3</span>
            <div>
              <strong>Hands-Free Auto-Start</strong>
              <small>Sit back 2m — starts in 3 seconds</small>
            </div>
          </div>
        </div>
      </aside>
    </div>
    `,
    "",
  ));
  document.querySelectorAll<HTMLButtonElement>("[data-exercise]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedExercise = (btn.dataset.exercise as ExerciseId | undefined) ?? "kick-the-ball";
      document.querySelectorAll("[data-exercise]").forEach((other) => {
        other.setAttribute("aria-pressed", other === btn ? "true" : "false");
      });
      const art = document.querySelector("#hero-art");
      if (art) art.innerHTML = renderHeroArt(selectedExercise);
    });
  });
  document.querySelector("#begin")?.addEventListener("click", begin);
  bindAboutDialog();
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
  unlockAudio();
  resetLiveSession();
  const goal = targetReps(isDemo());
  tracker.setDemoExercise(selectedExercise);
  lastRepCount = 0;
  coach.reset();
  climbCoach.reset();
  coach.setGoal(goal);
  climbCoach.setGoal(goal);
  saved = false;
  stableSince = null;
  countdownStart = null;
  autoStartPaused = false;
  showPain("before");
}

function showPain(when: "before" | "after"): void {
  screen = when === "before" ? "pain-before" : "pain-after";
  const title = when === "before" ? "How is your knee pain right now?" : "How is your knee pain after that?";
  const step: 1 | "after" = when === "before" ? 1 : "after";
  mount(shell(
    `
    <section class="card stack">
      <h1 tabindex="-1">${title}</h1>
      <p>Choose a number from 0 to 10. This stays on this computer with your session.</p>
      <div class="pain-grid" id="pain-grid">
        ${PAIN_WORDS.map((_, index) => {
      const level = index <= 2 ? "low" : index <= 6 ? "mid" : "high";
      return `<button type="button" data-level="${level}" aria-pressed="false">${index}</button>`;
    }).join("")}
      </div>
      <p id="pain-caption" class="note" aria-live="polite">Choose the number that fits right now.</p>
      <p id="pain-warning" class="warning" hidden>${when === "before"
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
  const isClimb = selectedExercise === "climb-the-hill";
  const isBoat = selectedExercise === "steady-the-boat";
  const isGate = selectedExercise === "open-the-gate";
  const stepsHtml = isClimb
    ? `
        <li><span class="step-num">1</span><span>Turn on your camera next, then stand sideways about two metres back.</span></li>
        <li><span class="step-num">2</span><span>Start standing tall (≥ ${STAND_ANGLE}°).</span></li>
        <li><span class="step-num">3</span><span>Slowly bend your knees into a gentle mini-squat (≤ ${SQUAT_ANGLE}°).</span></li>
        <li><span class="step-num">4</span><span>Stand back up smoothly to climb one step up the hill.</span></li>
        <li><span class="step-num">5</span><span>Once your pose is steady on the next screen, the game starts automatically in 3s.</span></li>
      `
    : isBoat
      ? `
        <li><span class="step-num">1</span><span>Turn on your camera next, then stand about two metres back (with or without chair support).</span></li>
        <li><span class="step-num">2</span><span>Stand tall on your supporting leg (≥ ${BOAT_STAND_MIN}°) and bend the other knee behind you.</span></li>
        <li><span class="step-num">3</span><span>Hold your balance steady for 10 seconds to level the boat.</span></li>
        <li><span class="step-num">4</span><span>Each steady 10-second hold earns points. Rest whenever you need.</span></li>
        <li><span class="step-num">5</span><span>Once your pose is steady on the next screen, the game starts automatically in 3s.</span></li>
      `
      : isGate
        ? `
        <li><span class="step-num">1</span><span>Turn on your camera next, then sit sideways about two metres back.</span></li>
        <li><span class="step-num">2</span><span>Start with your leg straightened forward (≥ ${GATE_START_ANGLE}°).</span></li>
        <li><span class="step-num">3</span><span>Slide your heel back to bend your knee (≤ ${GATE_FLEX_ANGLE}°) and open the gate.</span></li>
        <li><span class="step-num">4</span><span>Slide your heel forward again to close the gate and score.</span></li>
        <li><span class="step-num">5</span><span>Once your pose is steady on the next screen, the game starts automatically in 3s.</span></li>
      `
        : `
        <li><span class="step-num">1</span><span>Turn on your camera next, then sit sideways about two metres back.</span></li>
        <li><span class="step-num">2</span><span>Start with your knee comfortably bent (≤ ${FLEXED_ANGLE}°).</span></li>
        <li><span class="step-num">3</span><span>Straighten your knee toward the ball (≥ ${EXTENDED_ANGLE}°).</span></li>
        <li><span class="step-num">4</span><span>Hold briefly to charge kick power, then bend back down to kick.</span></li>
        <li><span class="step-num">5</span><span>Once your pose is steady on the next screen, the game starts automatically in 3s.</span></li>
      `;
  mount(shell(
    `
    <section class="card stack">
      <h1 tabindex="-1">${isClimb ? "How to play: Climb the hill" : isBoat ? "How to play: Steady the boat" : isGate ? "How to play: Open the gate" : "How to play: Kick the ball"}</h1>
      <p>${isClimb
      ? "Read these steps before you step back. This round uses a gentle mini-squat or sit-to-stand — each rep moves your hiker uphill."
      : isBoat
        ? "Read these steps before you step back. This round uses single-leg balance — holding steady keeps the boat level."
        : isGate
          ? "Read these steps before you step back. This round uses heel slides or knee flexion — bending your knee opens the garden gate."
          : "Read these steps before you step back to your chair. This round uses a seated knee extension — the character's leg follows your knee."
    }</p>
      <ol class="steps-grid">
        ${stepsHtml}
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
    2,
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
          <div class="angle-card">
            <span class="note">Live knee angle</span>
            <p class="angle-hero" id="check-angle" aria-live="polite">—</p>
            <div class="range-meter" aria-hidden="true">
              <div class="range-track"><div id="setup-range-fill"></div></div>
              <div class="range-labels"><span>Bent (${FLEXED_ANGLE}°)</span><span>Straight (${EXTENDED_ANGLE}°)</span></div>
            </div>
            <p id="check-side" class="note">Leg not visible yet</p>
            <p id="check-framing" class="note" aria-live="polite"></p>
          </div>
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
    3,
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
  const isClimb = selectedExercise === "climb-the-hill";
  const isBoat = selectedExercise === "steady-the-boat";
  const isGate = selectedExercise === "open-the-gate";
  const goal = targetReps(isDemo());
  tracker.setDemoExercise(selectedExercise);
  lastRepCount = 0;
  coach.reset();
  climbCoach.reset();
  boatCoach.reset();
  gateCoach.reset();
  coach.setGoal(goal);
  climbCoach.setGoal(goal);
  boatCoach.setGoal(goal);
  gateCoach.setGoal(goal);
  live.startedAt = Date.now();
  live.angleSum = 0;
  live.angleSamples = 0;
  live.peakAngle = null;
  document.body.classList.add("playing");
  mount(`
    <section class="play-screen">
      ${isDemo() ? `<p class="demo-banner">Practice motion is on (demo goal: ${DEMO_MODE_REP_GOAL} reps — real games require ${REP_GOAL} reps to complete).</p>` : ""}
      <header class="play-bar">
        <div class="brand">
          <span class="mark" aria-hidden="true"></span>
          <div>
            <strong>KOAstride</strong>
            <small>${isClimb ? "Climb the hill" : isBoat ? "Steady the boat" : isGate ? "Open the gate" : "Kick the ball"}</small>
          </div>
        </div>
        <button class="btn danger" id="stop-btn" type="button">Stop</button>
      </header>
      <div class="hud">
        <div class="stat"><span>Knee angle</span><strong id="angle-readout" aria-live="polite">—</strong></div>
        <div class="stat"><span>${isClimb ? "Steps" : isBoat ? "Holds" : isGate ? "Gates" : "Kicks"}</span><strong id="rep-readout">0</strong></div>
        <div class="stat"><span>Score</span><strong id="score-readout">0</strong></div>
        <div class="power"><span>${isClimb ? "Squat depth" : isBoat ? "Balance" : isGate ? "Gate opening" : "Kick power"}</span><div class="bar"><div id="power-fill"></div></div></div>
      </div>
      <div class="feedback-banner">
        <p id="feedback" class="feedback" aria-live="polite">${isClimb ? "Stand tall to get ready." : isBoat ? "Stand tall to steady the boat." : isGate ? "Straighten your leg to get ready." : "Bend your knee to get ready."}</p>
      </div>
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
  game = isClimb
    ? startClimbGame(stage, climbCoach, targetReps(isDemo()))
    : isBoat
      ? startBoatGame(stage, boatCoach)
      : isGate
        ? startGateGame(stage, gateCoach)
        : startKickGame(stage, coach);
  document.querySelector("#stop-btn")?.addEventListener("click", () => setStopDialog(true));
  document.querySelector("#keep-going")?.addEventListener("click", () => setStopDialog(false));
  document.querySelector("#end-session")?.addEventListener("click", finishPlaying);
  document.querySelector<HTMLButtonElement>("#stop-btn")?.focus();
}

function setStopDialog(open: boolean): void {
  paused = open;
  if (!open) {
    coach.resetClock();
    climbCoach.resetClock();
    boatCoach.resetClock();
    gateCoach.resetClock();
  }
  const dialog = document.querySelector<HTMLElement>("#stop-dialog");
  if (dialog) dialog.hidden = !open;
  if (open) document.querySelector<HTMLButtonElement>("#keep-going")?.focus();
  else document.querySelector<HTMLButtonElement>("#stop-btn")?.focus();
}

function finishPlaying(): void {
  if (autoFinishTimer != null) {
    clearTimeout(autoFinishTimer);
    autoFinishTimer = null;
  }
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
  const isClimb = record.exercise === "climb-the-hill";
  const isBoat = record.exercise === "steady-the-boat";
  const isGate = record.exercise === "open-the-gate";
  const gameName = isClimb ? "Climb the Hill" : isBoat ? "Steady the Boat" : isGate ? "Open the Gate" : "Kick the Ball";
  const goal = targetReps(isDemo());
  const completedGoal = record.reps >= goal;
  const doneTitle = completedGoal
    ? `🎉 Amazing work! ${gameName} complete!`
    : `🌟 Well done! ${gameName} — Session complete!`;
  const doneSubtitle = completedGoal
    ? isDemo()
      ? `You completed all ${goal} demo reps! (Real games require ${REP_GOAL} reps to complete.)`
      : `You completed all ${REP_GOAL} reps! Fantastic effort and consistency today!`
    : "Every rep counts! Listen to your knee and keep up the steady progress.";
  const confettiHtml = completedGoal
    ? `<div class="confetti-burst" aria-hidden="true">${[10, 20, 32, 45, 58, 70, 82, 92]
      .map(
        (left, i) =>
          `<span class="confetti-piece" style="left:${left}%;background:${["#17806d", "#e89b1e", "#1ea88f", "#d85947"][i % 4]
          };animation-delay:${i * 70}ms"></span>`,
      )
      .join("")}</div>`
    : "";
  mount(shell(
    `
    <section class="card stack done-card">
      ${confettiHtml}
      <h1 tabindex="-1">${doneTitle}</h1>
      <p>${doneSubtitle}</p>
      <div class="summary">
        <div class="stat"><span>${isClimb ? "Steps" : isBoat ? "Holds" : isGate ? "Gates" : "Kicks"}</span><strong>${record.reps}</strong></div>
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
  playPartyPopperSound();
  focusHeading();
}

function buildRecord(): SessionRecord {
  const view =
    selectedExercise === "climb-the-hill"
      ? climbCoach.view()
      : selectedExercise === "steady-the-boat"
        ? boatCoach.view()
        : selectedExercise === "open-the-gate"
          ? gateCoach.view()
          : coach.view();
  const endedAt = Date.now();
  const startedAt = live.startedAt ?? endedAt;
  return {
    id: live.id,
    exercise: selectedExercise,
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

  const view =
    selectedExercise === "climb-the-hill"
      ? climbCoach.view()
      : selectedExercise === "steady-the-boat"
        ? boatCoach.view()
        : selectedExercise === "open-the-gate"
          ? gateCoach.view()
          : coach.view();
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
  const gameTitle =
    selectedExercise === "climb-the-hill"
      ? "Climb the Hill"
      : selectedExercise === "steady-the-boat"
        ? "Steady the Boat"
        : selectedExercise === "open-the-gate"
          ? "Open the Gate"
          : "Kick the Ball";
  text.textContent = `Pose ready! Starting ${gameTitle} in ${remaining}…`;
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
