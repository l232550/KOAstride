import {
  MIN_LANDMARK_VISIBILITY,
  REP_GOAL,
  SQUAT_ANGLE,
  SQUAT_MARGIN,
  STAND_ANGLE,
} from "../config";
import type { KickEvent, PoseFrame } from "../types";

export type ClimbPhase = "need-stand" | "ready" | "descending" | "at-bottom" | "rising";

export type ClimbView = {
  reps: number;
  score: number;
  power: number;
  phase: ClimbPhase;
  feedback: string;
  step: KickEvent | null;
  trackingOk: boolean;
};

/**
 * Counts a mini-squat / sit-to-stand repetition from a smoothed 2D knee angle.
 * Patient starts standing (angle >= STAND_ANGLE), bends to SQUAT_ANGLE, then returns to standing.
 */
export class ClimbHillCoach {
  private reps = 0;
  private score = 0;
  private power = 0;
  private phase: ClimbPhase = "need-stand";
  private feedback = "Stand tall, side-on to the camera, to begin.";
  private step: KickEvent | null = null;
  private stepSeq = 0;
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
    this.phase = "need-stand";
    this.feedback = "Stand tall, side-on to the camera, to begin.";
    this.step = null;
    this.stepSeq = 0;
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
        if (this.phase !== "need-stand" && this.phase !== "ready") {
          this.phase = "need-stand";
          this.say("I lost sight of your leg, so that step was not counted. Stand tall and try again.", now, 1600);
        } else {
          this.say("I can't see your hip, knee and ankle clearly.", now);
        }
      }
      return;
    }

    this.lostAt = null;
    const angle = frame.angle;

    if (this.phase === "need-stand") {
      this.power = 0;
      if (angle >= STAND_ANGLE) {
        this.phase = "ready";
        this.deepest = angle;
        this.say("Bend your knees gently into a mini-squat.", now);
      } else {
        this.say("Stand tall to get ready.", now);
      }
      return;
    }

    if (this.phase === "ready") {
      this.power = 0;
      if (angle <= STAND_ANGLE - SQUAT_MARGIN) {
        this.phase = "descending";
        this.deepest = angle;
        this.say("Keep bending slowly.", now);
      } else {
        this.say("Bend your knees gently into a mini-squat.", now);
      }
      return;
    }

    if (this.phase === "descending") {
      this.deepest = Math.min(this.deepest, angle);
      this.power = Math.min(1, Math.max(0.1, (STAND_ANGLE - angle) / (STAND_ANGLE - SQUAT_ANGLE)));
      if (angle <= SQUAT_ANGLE) {
        this.phase = "at-bottom";
        this.power = 1;
        this.say("Good depth! Now stand back up.", now);
        return;
      }
      if (angle > this.deepest + 14 && this.deepest > SQUAT_ANGLE) {
        this.phase = "need-stand";
        this.power = 0;
        this.say("Bend a little deeper next time. Stand tall and try again.", now, 1500);
        return;
      }
      this.say("Keep bending slowly.", now);
      return;
    }

    if (this.phase === "at-bottom" || this.phase === "rising") {
      if (angle >= STAND_ANGLE) {
        this.completeRep(now);
        return;
      }
      if (angle > SQUAT_ANGLE + 6) {
        this.phase = "rising";
      }
      this.say("Stand all the way back up.", now);
    }
  }

  view(): ClimbView {
    return {
      reps: this.reps,
      score: this.score,
      power: this.power,
      phase: this.phase,
      feedback: this.feedback,
      step: this.step,
      trackingOk: this.trackingOk,
    };
  }

  private completeRep(now: number): void {
    const points = 15;
    this.reps += 1;
    this.score += points;
    this.step = { id: ++this.stepSeq, power: 1, points };
    this.power = 0;
    this.phase = "ready";
    this.deepest = 180;
    if (this.reps === this.goal && !this.goalNoted) {
      this.goalNoted = true;
      this.say(`🎉 Summit reached! ${this.goal} steps complete!`, now, 2200);
      return;
    }
    this.say("Nice step uphill!", now, 1100);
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
