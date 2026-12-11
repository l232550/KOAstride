/**
 * Technical settings for the first prototype.
 *
 * Knee-angle numbers here are demonstration targets so the game can be played
 * and tested. They are not a physiotherapy prescription. The domain expert
 * still needs to set safe ranges, repetitions, hold times, and pain rules.
 *
 * The angle is the interior angle at the knee in the camera image:
 * about 180° is a straight leg, and smaller numbers are more bent.
 * It is a 2D estimate, not a goniometer measurement.
 */

export const MEDIAPIPE_VERSION = "0.10.21";

export const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;

export const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

/** Minimum landmark visibility before a reading is trusted. */
export const MIN_LANDMARK_VISIBILITY = 0.4;

/**
 * Bent-knee position that resets a repetition.
 * Placeholder for a seated start, pending physiotherapy review.
 */
export const FLEXED_ANGLE = 115;

/**
 * Straightened position that can count as a kick (allows 15–20° extension lag from 180°).
 * Placeholder only, pending physiotherapy review.
 */
export const EXTENDED_ANGLE = 135;

/** Degrees above the bent position before an attempt is underway. */
export const LIFT_MARGIN = 12;

/** How long a held extension takes to fill the power bar. */
export const HOLD_FOR_FULL_POWER_MS = 800;

/** Target repetitions to complete a real game session. Finishing early is always the patient's choice. */
export const REP_GOAL = 20;

/** Shorter repetition goal when running with ?demo=1 for quick testing. */
export const DEMO_MODE_REP_GOAL = 5;

export function targetReps(demo: boolean): number {
  return demo ? DEMO_MODE_REP_GOAL : REP_GOAL;
}

/**
 * Demonstration thresholds for Climb the Hill (mini-squat / sit-to-stand).
 * Placeholder values pending physiotherapy domain expert review.
 */
export const STAND_ANGLE = 162;
export const SQUAT_ANGLE = 128;
export const SQUAT_MARGIN = 10;

/**
 * Demonstration thresholds for Steady the Boat (single-leg balance).
 * Placeholder values pending physiotherapy domain expert review.
 */
export const BOAT_STAND_MIN = 158;
export const BOAT_HOLD_MS = 3000;

export const GATE_START_ANGLE = 155;
export const GATE_FLEX_ANGLE = 105;
export const GATE_MARGIN = 10;

export const POSE_LANDMARKS = {
  leftHip: 23,
  leftKnee: 25,
  leftAnkle: 27,
  rightHip: 24,
  rightKnee: 26,
  rightAnkle: 28,
} as const;
