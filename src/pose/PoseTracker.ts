import {
  FilesetResolver,
  PoseLandmarker,
  type NormalizedLandmark,
  type PoseLandmarkerResult,
} from "@mediapipe/tasks-vision";
import {
  MIN_LANDMARK_VISIBILITY,
  MODEL_URL,
  POSE_LANDMARKS,
  WASM_URL,
} from "../config";
import type { ExerciseId, Landmark, LegReading, LegSide, PoseFrame } from "../types";
import { drawPose } from "./draw";
import { jointAngleDegrees, legChain } from "./geometry";

type RunningMode = "camera" | "demo" | "off";
export type PreferredSide = LegSide | "auto";

const FRAME_MARGIN = 0.03;

/**
 * Runs pose detection in the page. Camera frames are never recorded or sent anywhere.
 * The pose model itself is downloaded once so detection can run locally afterwards.
 */
export class PoseTracker {
  private landmarker: PoseLandmarker | null = null;
  private fileset: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>> | null = null;
  private stream: MediaStream | null = null;
  private raf = 0;
  private mode: RunningMode = "off";
  private delegate: "GPU" | "CPU" = "GPU";
  private cpuFallbackTried = false;
  private reloading = false;
  private lastTs = -1;
  private lastVideoTime = -1;
  private lastDetect = 0;
  private smoothed: number | null = null;
  private smoothSide: LegSide | null = null;
  private spikeCount = 0;
  private lockedSide: LegSide | null = null;
  private preferredSide: PreferredSide = "auto";
  private demoExercise: ExerciseId = "open-the-gate";
  private latest: PoseFrame = emptyFrame();
  private preparePromise: Promise<void> | null = null;

  onFrame: ((frame: PoseFrame) => void) | null = null;
  onError: ((message: string) => void) | null = null;

  prepare(): Promise<void> {
    if (this.landmarker) return Promise.resolve();
    if (!this.preparePromise) {
      this.preparePromise = this.loadModel("GPU")
        .catch(async () => {
          this.cpuFallbackTried = true;
          await this.loadModel("CPU");
        })
        .catch((error: unknown) => {
          this.preparePromise = null;
          throw error;
        });
    }
    return this.preparePromise;
  }

  setPreferredSide(side: PreferredSide): void {
    if (this.preferredSide === side) return;
    this.preferredSide = side;
    this.lockedSide = side === "auto" ? null : side;
    this.smoothed = null;
    this.smoothSide = null;
    this.spikeCount = 0;
  }

  setDemoExercise(exercise: ExerciseId): void {
    this.demoExercise = exercise;
  }

  getPreferredSide(): PreferredSide {
    return this.preferredSide;
  }

  async startCamera(): Promise<void> {
    this.stopCamera();
    await this.prepare();
    const video = this.video();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: "user",
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
    });
    this.stream = stream;
    try {
      video.srcObject = stream;
      await video.play();
    } catch (error) {
      this.stopCamera();
      throw error;
    }
    this.preview().classList.remove("is-demo");
    this.mode = "camera";
    this.resetSmoothing();
    this.loop();
  }

  startDemo(): void {
    this.stopCamera();
    this.preview().classList.add("is-demo");
    const canvas = this.canvas();
    canvas.width = 640;
    canvas.height = 360;
    this.mode = "demo";
    this.resetSmoothing();
    this.loop();
  }

  stopCamera(): void {
    this.stopLoop();
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    const video = document.querySelector<HTMLVideoElement>("#camera");
    if (video) video.srcObject = null;
    this.mode = "off";
    this.latest = emptyFrame();
    this.resetSmoothing();
    this.preview().classList.remove("is-demo");
  }

  current(): PoseFrame {
    return this.latest;
  }

  isLive(): boolean {
    return this.mode !== "off";
  }

  private async loadModel(delegate: "GPU" | "CPU"): Promise<void> {
    if (!this.fileset) {
      this.fileset = await FilesetResolver.forVisionTasks(WASM_URL);
    }
    this.landmarker?.close();
    this.delegate = delegate;
    this.landmarker = await PoseLandmarker.createFromOptions(this.fileset, {
      baseOptions: {
        modelAssetPath: MODEL_URL,
        delegate,
      },
      runningMode: "VIDEO",
      numPoses: 1,
      minPoseDetectionConfidence: 0.4,
      minPosePresenceConfidence: 0.4,
      minTrackingConfidence: 0.4,
    });
  }

  private loop = (): void => {
    if (this.mode === "off") return;
    this.raf = requestAnimationFrame(this.loop);

    if (this.mode === "demo") {
      this.publish(this.demoFrame(performance.now()), true);
      return;
    }

    const video = this.video();
    if (this.reloading || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0 || !this.landmarker) {
      return;
    }
    const now = performance.now();
    if (video.currentTime === this.lastVideoTime && now - this.lastDetect < 80) {
      this.paint(false);
      return;
    }

    try {
      let timestamp = now;
      if (timestamp <= this.lastTs) timestamp = this.lastTs + 1;
      this.lastTs = timestamp;
      this.lastVideoTime = video.currentTime;
      this.lastDetect = now;
      const result = this.landmarker.detectForVideo(video, timestamp);
      this.publish(this.frameFromResult(result, video.videoWidth, video.videoHeight, now), false);
    } catch (error) {
      if (this.delegate === "GPU" && !this.cpuFallbackTried) {
        this.cpuFallbackTried = true;
        this.reloading = true;
        void this.loadModel("CPU")
          .catch(() => {
            this.onError?.("Pose detection stopped. You can refresh the page and try again.");
            this.stopCamera();
          })
          .finally(() => {
            this.reloading = false;
          });
        return;
      }
      console.error(error);
      this.onError?.("Pose detection hit a problem. You can refresh the page and try again.");
      this.stopCamera();
    }
  };

  private publish(frame: PoseFrame, demo: boolean): void {
    this.latest = frame;
    this.paint(demo);
    this.onFrame?.(frame);
  }

  private paint(demo: boolean): void {
    const video = this.video();
    const canvas = this.canvas();
    if (!demo && video.videoWidth > 0) {
      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }
    }
    drawPose(canvas, this.latest, demo);
  }

  private frameFromResult(
    result: PoseLandmarkerResult,
    width: number,
    height: number,
    timestamp: number,
  ): PoseFrame {
    const landmarks = result.landmarks[0];
    if (!landmarks) return emptyFrame(timestamp);

    const left = this.readLeg("left", landmarks, width, height, POSE_LANDMARKS.leftHip, POSE_LANDMARKS.leftKnee, POSE_LANDMARKS.leftAnkle);
    const right = this.readLeg("right", landmarks, width, height, POSE_LANDMARKS.rightHip, POSE_LANDMARKS.rightKnee, POSE_LANDMARKS.rightAnkle);
    return this.chooseFrame(left, right, timestamp);
  }

  private readLeg(
    side: LegSide,
    landmarks: NormalizedLandmark[],
    width: number,
    height: number,
    hipIndex: number,
    kneeIndex: number,
    ankleIndex: number,
  ): LegReading | null {
    const hip = toLandmark(landmarks[hipIndex]);
    const knee = toLandmark(landmarks[kneeIndex]);
    const ankle = toLandmark(landmarks[ankleIndex]);
    if (!hip || !knee || !ankle) return null;
    const confidence = Math.min(hip.visibility, knee.visibility, ankle.visibility);
    const angle = jointAngleDegrees(
      { x: hip.x * width, y: hip.y * height },
      { x: knee.x * width, y: knee.y * height },
      { x: ankle.x * width, y: ankle.y * height },
    );
    if (angle == null) return null;
    return { side, angle, confidence, hip, knee, ankle };
  }

  private chooseFrame(left: LegReading | null, right: LegReading | null, timestamp: number): PoseFrame {
    const leftScore = left?.confidence ?? 0;
    const rightScore = right?.confidence ?? 0;
    const bestSide: LegSide = leftScore >= rightScore ? "left" : "right";
    const bestScore = Math.max(leftScore, rightScore);

    let side: LegSide | null = null;
    if (this.preferredSide !== "auto") {
      side = this.preferredSide;
      this.lockedSide = side;
    } else if (bestScore >= MIN_LANDMARK_VISIBILITY) {
      if (this.lockedSide == null) {
        this.lockedSide = bestSide;
      } else {
        const current = this.lockedSide === "left" ? leftScore : rightScore;
        const other = this.lockedSide === "left" ? rightScore : leftScore;
        if (other > current + 0.15) this.lockedSide = bestSide;
      }
      side = this.lockedSide;
    } else {
      this.lockedSide = null;
    }

    const reading = side === "left" ? left : side === "right" ? right : null;
    const trusted = reading != null && reading.confidence >= MIN_LANDMARK_VISIBILITY;
    const angle = trusted ? this.smooth(reading.side, reading.angle) : null;
    const inFrame = trusted && isLegInFrame(reading);
    if (!trusted) {
      this.smoothed = null;
      this.smoothSide = null;
    }

    return {
      timestamp,
      side: trusted ? side : null,
      angle,
      confidence: reading?.confidence ?? 0,
      inFrame,
      legs: { left, right },
    };
  }

  private smooth(side: LegSide, raw: number): number {
    if (this.smoothSide !== side || this.smoothed == null) {
      this.smoothSide = side;
      this.smoothed = raw;
      this.spikeCount = 0;
      return raw;
    }
    if (Math.abs(raw - this.smoothed) > 35) {
      this.spikeCount += 1;
      if (this.spikeCount < 4) return this.smoothed;
    } else {
      this.spikeCount = 0;
    }
    this.smoothed = this.smoothed * 0.62 + raw * 0.38;
    return this.smoothed;
  }

  private demoFrame(now: number): PoseFrame {
    const width = 640;
    const height = 360;
    const mark = (point: { x: number; y: number }): Landmark => ({
      x: point.x / width,
      y: point.y / height,
      visibility: 0.99,
    });

    if (this.demoExercise === "steady-the-boat") {
      // Standing single-leg balance: right leg straight down, left leg thigh down + shin bent 90° backward
      const hipPos = { x: 320, y: 80 };
      const standChain = legChain(hipPos, Math.PI / 2, 110, 174, 115);
      const bentChain = legChain(hipPos, Math.PI / 2, 110, 92, 115);
      const makeReading = (side: LegSide, chain: { knee: { x: number; y: number }; ankle: { x: number; y: number } }, fallback: number): LegReading => {
        const hipL = mark(hipPos);
        const kneeL = mark(chain.knee);
        const ankleL = mark(chain.ankle);
        const angle =
          jointAngleDegrees(
            { x: hipL.x * width, y: hipL.y * height },
            { x: kneeL.x * width, y: kneeL.y * height },
            { x: ankleL.x * width, y: ankleL.y * height },
          ) ?? fallback;
        return { side, angle, confidence: 0.99, hip: hipL, knee: kneeL, ankle: ankleL };
      };
      return this.chooseFrame(
        makeReading("left", bentChain, 92),
        makeReading("right", standChain, 174),
        now,
      );
    }

    const cycle = 5200;
    const progress = (now % cycle) / cycle;
    let requested = 105;
    if (progress < 0.28) requested = 105 + (progress / 0.28) * 65;
    else if (progress < 0.55) requested = 170;
    else if (progress < 0.82) requested = 170 - ((progress - 0.55) / 0.27) * 65;
    else requested = 105;

    const hip = { x: 220, y: 150 };
    const chain = legChain(hip, 0.45, 110, requested, 120);
    const hipL = mark(hip);
    const kneeL = mark(chain.knee);
    const ankleL = mark(chain.ankle);
    const angle =
      jointAngleDegrees(
        { x: hipL.x * width, y: hipL.y * height },
        { x: kneeL.x * width, y: kneeL.y * height },
        { x: ankleL.x * width, y: ankleL.y * height },
      ) ?? requested;
    const demoSide: LegSide = this.preferredSide === "right" ? "right" : "left";
    const sample: LegReading = {
      side: demoSide,
      angle,
      confidence: 0.99,
      hip: hipL,
      knee: kneeL,
      ankle: ankleL,
    };
    return this.chooseFrame(
      demoSide === "left" ? sample : null,
      demoSide === "right" ? sample : null,
      now,
    );
  }

  private resetSmoothing(): void {
    this.smoothed = null;
    this.smoothSide = null;
    this.spikeCount = 0;
    this.lockedSide = null;
    this.lastTs = -1;
    this.lastVideoTime = -1;
  }

  private stopLoop(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private video(): HTMLVideoElement {
    const video = document.querySelector<HTMLVideoElement>("#camera");
    if (!video) throw new Error("Camera element is missing.");
    return video;
  }

  private canvas(): HTMLCanvasElement {
    const canvas = document.querySelector<HTMLCanvasElement>("#overlay");
    if (!canvas) throw new Error("Overlay canvas is missing.");
    return canvas;
  }

  private preview(): HTMLElement {
    const preview = document.querySelector<HTMLElement>("#preview");
    if (!preview) throw new Error("Preview element is missing.");
    return preview;
  }
}

function toLandmark(landmark: NormalizedLandmark | undefined): Landmark | null {
  if (!landmark) return null;
  const visibility = landmark.visibility ?? 0;
  return { x: landmark.x, y: landmark.y, visibility };
}

function isLegInFrame(leg: LegReading): boolean {
  return [leg.hip, leg.knee, leg.ankle].every(
    (p) =>
      p.x >= FRAME_MARGIN &&
      p.x <= 1 - FRAME_MARGIN &&
      p.y >= FRAME_MARGIN &&
      p.y <= 1 - FRAME_MARGIN,
  );
}

function emptyFrame(timestamp = 0): PoseFrame {
  return {
    timestamp,
    side: null,
    angle: null,
    confidence: 0,
    inFrame: false,
    legs: { left: null, right: null },
  };
}
