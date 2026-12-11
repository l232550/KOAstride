import {
  EXTENDED_ANGLE,
  FLEXED_ANGLE,
  HOLD_FOR_FULL_POWER_MS,
  LIFT_MARGIN,
  MIN_LANDMARK_VISIBILITY,
  REP_GOAL,
} from "../config";
import type { KickEvent, PoseFrame } from "../types";

export type CoachPhase = "need-flex" | "ready" | "lifting" | "holding";

export type CoachView = {
  reps: number;
  score: number;
  power: number;
  phase: CoachPhase;
  feedback: string;
  kick: KickEvent | null;
  trackingOk: boolean;
};

/**
 * Counts a seated knee-extension repetition from a smoothed 2D knee angle.
 * A repetition counts only after a trusted extension, then a release.
 * The patient must return to a bent knee before the next one can start.
 */
export class KneeExtensionCoach {
  private reps = 0;
  private score = 0;
  private power = 0;
  private phase: CoachPhase = "need-flex";
  private feedback = "Sit side-on, with your knee bent, to begin.";
  private kick: KickEvent | null = null;
  private kickSeq = 0;
  private holdMs = 0;
  private lastTickAt: number | null = null;
  private holdUntil = 0;
  private lostAt: number | null = null;
  private peak = 0;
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
    this.phase = "need-flex";
    this.feedback = "Sit side-on, with your knee bent, to begin.";
    this.kick = null;
    this.kickSeq = 0;
    this.holdMs = 0;
    this.lastTickAt = null;
    this.holdUntil = 0;
    this.lostAt = null;
    this.peak = 0;
    this.trackingOk = false;
    this.goalNoted = false;
  }

  /** Call when resuming after a pause so pause duration is not counted as hold or lost time. */
  resetClock(): void {
    this.lastTickAt = null;
    this.lostAt = null;
  }

  tick(frame: PoseFrame, now: number): void {
    const dt = this.lastTickAt == null ? 0 : Math.min(100, Math.max(0, now - this.lastTickAt));
    this.lastTickAt = now;

    const ok = frame.angle != null && frame.confidence >= MIN_LANDMARK_VISIBILITY;
    this.trackingOk = ok;

    if (!ok || frame.angle == null) {
      if (this.lostAt == null) this.lostAt = now;
      if (now - this.lostAt > 500) {
        this.power = 0;
        this.holdMs = 0;
        if (this.phase === "lifting" || this.phase === "holding") {
          this.phase = "need-flex";
          this.say(
            "I lost sight of your leg, so that kick was not counted. Turn side-on and try again.",
            now,
            1600,
          );
        } else {
          this.say("I can't see your hip, knee and ankle clearly.", now);
        }
      } else if (this.phase !== "lifting" && this.phase !== "holding") {
        this.say("I can't see your hip, knee and ankle clearly.", now);
      }
      return;
    }

    this.lostAt = null;
    const angle = frame.angle;

    if (this.phase === "need-flex") {
      this.power = 0;
      this.holdMs = 0;
      if (angle <= FLEXED_ANGLE) {
        this.phase = "ready";
        this.peak = angle;
        this.say("Straighten your knee to kick the ball.", now);
      } else {
        this.say("Bend your knee to get ready.", now);
      }
      return;
    }

    if (this.phase === "ready") {
      this.power = 0;
      this.holdMs = 0;
      if (angle <= FLEXED_ANGLE) {
        this.peak = angle;
        this.say("Straighten your knee to kick the ball.", now);
        return;
      }
      if (angle >= FLEXED_ANGLE + LIFT_MARGIN) {
        this.phase = "lifting";
        this.peak = angle;
        this.say("Keep straightening.", now);
      }
      return;
    }

    if (this.phase === "lifting") {
      this.peak = Math.max(this.peak, angle);
      if (angle >= EXTENDED_ANGLE) {
        this.phase = "holding";
        this.holdMs = 0;
        this.power = 0.15;
        this.say("Hold to charge the kick.", now);
        return;
      }
      if (angle < this.peak - 18 && this.peak < EXTENDED_ANGLE) {
        this.phase = "need-flex";
        this.say("Straighten a little more next time. Bend your knee and try again.", now, 1500);
        return;
      }
      this.say("Keep straightening.", now);
      return;
    }

    this.holdMs += dt;
    this.power = Math.min(1, Math.max(0.15, this.holdMs / HOLD_FOR_FULL_POWER_MS));
    if (angle >= EXTENDED_ANGLE - 8) {
      this.say(this.power > 0.85 ? "Nice hold. Bend your knee to kick." : "Hold to charge the kick.", now);
      return;
    }
    this.completeRep(now);
  }

  view(): CoachView {
    return {
      reps: this.reps,
      score: this.score,
      power: this.power,
      phase: this.phase,
      feedback: this.feedback,
      kick: this.kick,
      trackingOk: this.trackingOk,
    };
  }

  private completeRep(now: number): void {
    const power = Math.max(0.4, this.power);
    const points = Math.round(10 + 10 * power);
    this.reps += 1;
    this.score += points;
    this.kick = { id: ++this.kickSeq, power, points };
    this.power = 0;
    this.holdMs = 0;
    this.phase = "need-flex";
    if (this.reps === this.goal && !this.goalNoted) {
      this.goalNoted = true;
      this.say(`🎉 Amazing! ${this.goal} kicks complete!`, now, 2200);
      return;
    }
    this.say("Good kick.", now, 1100);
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
