import {
  GATE_FLEX_ANGLE,
  GATE_MARGIN,
  GATE_START_ANGLE,
  MIN_LANDMARK_VISIBILITY,
  REP_GOAL,
} from "../config";
import type { KickEvent, PoseFrame } from "../types";

export type GatePhase = "need-extend" | "ready" | "flexing" | "gate-open";

export type GateView = {
  reps: number;
  score: number;
  power: number;
  phase: GatePhase;
  feedback: string;
  opened: KickEvent | null;
  trackingOk: boolean;
};

/**
 * Counts a heel-slide / knee-flexion repetition from a smoothed 2D knee angle.
 * Patient starts extended (>= GATE_START_ANGLE), flexes to <= GATE_FLEX_ANGLE to open the gate,
 * then extends back to complete the rep.
 */
export class OpenGateCoach {
  private reps = 0;
  private score = 0;
  private power = 0;
  private phase: GatePhase = "need-extend";
  private feedback = "Straighten your leg, side-on to the camera, to begin.";
  private opened: KickEvent | null = null;
  private openSeq = 0;
  private holdUntil = 0;
  private lostAt: number | null = null;
  private deepest = 180;
  private trackingOk = false;
  private goalNoted = false;
  private goal = REP_GOAL;

  setGoal(goal: number): void {
    this.goal = goal;
  }

  reset(): void {
    this.reps = 0;
    this.score = 0;
    this.power = 0;
    this.phase = "need-extend";
    this.feedback = "Straighten your leg, side-on to the camera, to begin.";
    this.opened = null;
    this.openSeq = 0;
    this.holdUntil = 0;
    this.lostAt = null;
    this.deepest = 180;
    this.trackingOk = false;
    this.goalNoted = false;
  }

  resetClock(): void {
    this.lostAt = null;
  }

  tick(frame: PoseFrame, now: number): void {
    const ok = frame.angle != null && frame.confidence >= MIN_LANDMARK_VISIBILITY;
    this.trackingOk = ok;

    if (!ok || frame.angle == null) {
      if (this.lostAt == null) this.lostAt = now;
      if (now - this.lostAt > 500) {
        this.power = 0;
        if (this.phase === "flexing" || this.phase === "gate-open") {
          this.phase = "need-extend";
          this.say("I lost sight of your leg, so that rep was not counted. Straighten your leg and try again.", now, 1600);
        } else {
          this.say("I can't see your hip, knee and ankle clearly.", now);
        }
      }
      return;
    }

    this.lostAt = null;
    const angle = frame.angle;

    if (this.phase === "need-extend") {
      this.power = 0;
      if (angle >= GATE_START_ANGLE) {
        this.phase = "ready";
        this.deepest = angle;
        this.say("Slide your heel back to bend your knee.", now);
      } else {
        this.say("Straighten your leg to get ready.", now);
      }
      return;
    }

    if (this.phase === "ready") {
      this.power = 0;
      if (angle <= GATE_START_ANGLE - GATE_MARGIN) {
        this.phase = "flexing";
        this.deepest = angle;
        this.say("Keep bending gently.", now);
      } else {
        this.say("Slide your heel back to bend your knee.", now);
      }
      return;
    }

    if (this.phase === "flexing") {
      this.deepest = Math.min(this.deepest, angle);
      this.power = Math.min(1, Math.max(0.1, (GATE_START_ANGLE - angle) / (GATE_START_ANGLE - GATE_FLEX_ANGLE)));
      if (angle <= GATE_FLEX_ANGLE) {
        this.phase = "gate-open";
        this.power = 1;
        this.say("Gate open! Slide your heel forward to finish.", now);
        return;
      }
      if (angle > this.deepest + 14 && this.deepest > GATE_FLEX_ANGLE) {
        this.phase = "need-extend";
        this.power = 0;
        this.say("Bend a little further next time. Straighten and try again.", now, 1500);
        return;
      }
      this.say("Keep bending gently.", now);
      return;
    }

    if (angle >= GATE_START_ANGLE) {
      this.completeRep(now);
      return;
    }
    this.say("Gate open! Slide your heel forward to finish.", now);
  }

  view(): GateView {
    return {
      reps: this.reps,
      score: this.score,
      power: this.power,
      phase: this.phase,
      feedback: this.feedback,
      opened: this.opened,
      trackingOk: this.trackingOk,
    };
  }

  private completeRep(now: number): void {
    const points = 15;
    this.reps += 1;
    this.score += points;
    this.opened = { id: ++this.openSeq, power: 1, points };
    this.power = 0;
    this.phase = "ready";
    this.deepest = 180;
    if (this.reps === this.goal && !this.goalNoted) {
      this.goalNoted = true;
      this.say(`🎉 Amazing! ${this.goal} gates opened!`, now, 2200);
      return;
    }
    this.say("Gate opened!", now, 1100);
  }

  private say(message: string, now: number, stickyMs = 0): void {
    if (stickyMs > 0) {
      this.feedback = message;
      this.holdUntil = now + stickyMs;
      return;
    }
    if (now < this.holdUntil) return;
    this.feedback = message;
  }
}
