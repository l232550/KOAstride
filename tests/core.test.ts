import test from "node:test";
import assert from "node:assert/strict";
import { jointAngleDegrees, legChain } from "../src/pose/geometry.ts";
import { ClimbHillCoach } from "../src/exercise/climbHill.ts";
import { KneeExtensionCoach } from "../src/exercise/kneeExtension.ts";
import { OpenGateCoach } from "../src/exercise/openGate.ts";
import type { PoseFrame } from "../src/types.ts";

function makeFrame(angle: number | null, confidence = 0.95): PoseFrame {
  return {
    timestamp: 0,
    side: angle == null ? null : "left",
    angle,
    confidence,
    inFrame: angle != null,
    legs: { left: null, right: null },
  };
}

test("jointAngleDegrees computes right, straight, and degenerate angles", () => {
  assert.equal(Math.round(jointAngleDegrees({ x: 0, y: 0 }, { x: 0, y: 10 }, { x: 10, y: 10 }) ?? 0), 90);
  assert.equal(Math.round(jointAngleDegrees({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }) ?? 0), 180);
  assert.equal(jointAngleDegrees({ x: 5, y: 5 }, { x: 5, y: 5 }, { x: 10, y: 10 }), null);
});

test("legChain reconstructs the requested knee angle", () => {
  const hip = { x: 100, y: 100 };
  for (const target of [95, 115, 155, 175]) {
    const { knee, ankle } = legChain(hip, 0.45, 110, target, 120);
    const measured = jointAngleDegrees(hip, knee, ankle);
    assert.ok(measured != null);
    assert.ok(Math.abs(measured - target) < 1e-6, `Expected ${target}, got ${measured}`);
  }
});

test("KneeExtensionCoach counts a full flex -> extend -> hold -> release rep", () => {
  const coach = new KneeExtensionCoach();
  let t = 1000;

  // Start flexed -> ready
  coach.tick(makeFrame(110), t);
  assert.equal(coach.view().phase, "ready");

  // Lift -> lifting -> holding
  t += 50;
  coach.tick(makeFrame(130), t);
  assert.equal(coach.view().phase, "lifting");

  t += 50;
  coach.tick(makeFrame(160), t);
  assert.equal(coach.view().phase, "holding");

  // Hold for 850ms in 50ms steps -> full power
  for (let i = 0; i < 17; i += 1) {
    t += 50;
    coach.tick(makeFrame(160), t);
  }
  assert.equal(coach.view().power, 1);

  // Brief 150ms tracking flicker should NOT erase charge
  t += 50;
  coach.tick(makeFrame(null, 0), t);
  t += 50;
  coach.tick(makeFrame(null, 0), t);
  assert.equal(coach.view().phase, "holding");
  assert.equal(coach.view().power, 1);

  // Recover and release -> counts rep with full 20 points
  t += 50;
  coach.tick(makeFrame(160), t);
  t += 50;
  coach.tick(makeFrame(140), t);

  const view = coach.view();
  assert.equal(view.reps, 1);
  assert.equal(view.score, 20);
  assert.equal(view.kick?.points, 20);
  assert.equal(view.phase, "need-flex");
});

test("KneeExtensionCoach resets without counting if tracking is lost > 500ms", () => {
  const coach = new KneeExtensionCoach();
  coach.tick(makeFrame(110), 1000);
  coach.tick(makeFrame(130), 1050);
  coach.tick(makeFrame(160), 1100);
  assert.equal(coach.view().phase, "holding");

  coach.tick(makeFrame(null, 0), 1150);
  coach.tick(makeFrame(null, 0), 1700);
  assert.equal(coach.view().phase, "need-flex");
  assert.equal(coach.view().reps, 0);
  assert.equal(coach.view().power, 0);
});

test("KneeExtensionCoach resetClock ignores pause duration", () => {
  const coach = new KneeExtensionCoach();
  coach.tick(makeFrame(110), 1000);
  coach.tick(makeFrame(160), 1050);
  coach.tick(makeFrame(160), 1100);
  assert.equal(coach.view().phase, "holding");

  // Simulate 10s pause then resume
  coach.resetClock();
  coach.tick(makeFrame(160), 11100);
  assert.ok(coach.view().power < 0.3, `Power jumped during pause: ${coach.view().power}`);
});

test("ClimbHillCoach counts a stand -> mini-squat -> stand rep", () => {
  const climb = new ClimbHillCoach();
  climb.tick(makeFrame(170), 1000);
  assert.equal(climb.view().phase, "ready");

  climb.tick(makeFrame(145), 1050);
  assert.equal(climb.view().phase, "descending");

  climb.tick(makeFrame(125), 1100);
  assert.equal(climb.view().phase, "at-bottom");

  climb.tick(makeFrame(166), 1150);
  assert.equal(climb.view().reps, 1);
  assert.equal(climb.view().score, 15);
  assert.equal(climb.view().phase, "ready");
});

test("OpenGateCoach counts an extend -> flex -> extend rep", () => {
  const gate = new OpenGateCoach();
  gate.tick(makeFrame(160), 1000);
  assert.equal(gate.view().phase, "ready");

  gate.tick(makeFrame(130), 1050);
  assert.equal(gate.view().phase, "flexing");

  gate.tick(makeFrame(100), 1100);
  assert.equal(gate.view().phase, "gate-open");

  gate.tick(makeFrame(160), 1150);
  assert.equal(gate.view().reps, 1);
  assert.equal(gate.view().score, 15);
  assert.equal(gate.view().phase, "ready");
});
