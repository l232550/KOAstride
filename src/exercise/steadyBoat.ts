import {
  BOAT_BENT_MAX,
  BOAT_HOLD_MS,
  BOAT_STAND_MIN,
  MIN_LANDMARK_VISIBILITY,
  REP_GOAL,
} from "../config";
import type { KickEvent, PoseFrame } from "../types";

export type BoatPhase = "need-pose" | "balancing";

export type BoatView = {
  reps: number;
  score: number;
  power: number;
  phase: BoatPhase;
  feedback: string;
  held: KickEvent | null;
  trackingOk: boolean;
};

/**
 * Tracks single-leg balance holds for Steady the Boat.
 * Holding a steady standing leg (>= BOAT_STAND_MIN) for BOAT_HOLD_MS completes one hold rep.
 */
export class SteadyBoatCoach {
  private reps = 0;
  private score = 0;
  private power = 0;
  private phase: BoatPhase = "need-pose";
  private feedback = "Stand tall, side-on to the camera, to steady the boat.";
  private held: KickEvent | null = null;
  private holdSeq = 0;
  private holdMs = 0;
  private lastTickAt: number | null = null;
  private holdUntil = 0;
  private lostAt: number | null = null;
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
    this.phase = "need-pose";
    this.feedback = "Stand tall, side-on to the camera, to steady the boat.";
    this.held = null;
    this.holdSeq = 0;
    this.holdMs = 0;
    this.lastTickAt = null;
    this.holdUntil = 0;
    this.lostAt = null;
    this.trackingOk = false;
    this.goalNoted = false;
  }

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
        this.phase = "need-pose";
        this.say("I can't see your hip, knee and ankle clearly.", now);
      }
      return;
    }

    this.lostAt = null;
    const left = frame.legs.left;
    const right = frame.legs.right;
    const leftOk = left != null && left.confidence >= MIN_LANDMARK_VISIBILITY;
    const rightOk = right != null && right.confidence >= MIN_LANDMARK_VISIBILITY;

    let singleLeg = false;
    if (leftOk && rightOk && left && right) {
      const leftSupport =
        left.angle >= BOAT_STAND_MIN &&
        right.angle <= BOAT_BENT_MAX &&
        right.ankle.y < left.ankle.y - 0.04;
      const rightSupport =
        right.angle >= BOAT_STAND_MIN &&
        left.angle <= BOAT_BENT_MAX &&
        left.ankle.y < right.ankle.y - 0.04;
      singleLeg = leftSupport || rightSupport;
    }

    if (!singleLeg) {
      this.phase = "need-pose";
      this.holdMs = Math.max(0, this.holdMs - dt * 1.5);
      this.power = Math.min(1, this.holdMs / BOAT_HOLD_MS);
      this.say(
        leftOk && rightOk
          ? "Bend one knee behind you and balance on the other leg."
          : "Stand so both legs are visible, then bend one knee behind you.",
        now,
      );
      return;
    }

    this.phase = "balancing";
    this.holdMs += dt;
    this.power = Math.min(1, this.holdMs / BOAT_HOLD_MS);
    if (this.holdMs >= BOAT_HOLD_MS) {
      this.completeRep(now);
      return;
    }
    const secondsLeft = Math.max(1, Math.ceil((BOAT_HOLD_MS - this.holdMs) / 1000));
    this.say(`Hold steady! ${secondsLeft}s left to steady the boat…`, now);
  }

  view(): BoatView {
    return {
      reps: this.reps,
      score: this.score,
      power: this.power,
      phase: this.phase,
      feedback: this.feedback,
      held: this.held,
      trackingOk: this.trackingOk,
    };
  }

  private completeRep(now: number): void {
    const points = 15;
    this.reps += 1;
    this.score += points;
    this.held = { id: ++this.holdSeq, power: 1, points };
    this.holdMs = 0;
    this.power = 0;
    if (this.reps === this.goal && !this.goalNoted) {
      this.goalNoted = true;
      this.say(`🎉 Amazing! ${this.goal} steady holds complete!`, now, 2200);
      return;
    }
    this.say("Nice balance! Keep holding or rest.", now, 1100);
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
