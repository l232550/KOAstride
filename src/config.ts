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
export const MIN_LANDMARK_VISIBILITY = 0.55;

/**
 * Bent-knee position that resets a repetition.
 * Placeholder for a seated start, pending physiotherapy review.
 */
export const FLEXED_ANGLE = 115;

/**
 * Straightened position that can count as a kick.
 * Kept short of a fully locked knee. Placeholder only.
 */
export const EXTENDED_ANGLE = 155;

/** Degrees above the bent position before an attempt is underway. */
export const LIFT_MARGIN = 12;

/** How long a held extension takes to fill the power bar. */
export const HOLD_FOR_FULL_POWER_MS = 800;

/** Encouragement marker only. Finishing is the patient's choice. */
export const DEMO_REP_GOAL = 8;

export const POSE_LANDMARKS = {
  leftHip: 23,
  leftKnee: 25,
  leftAnkle: 27,
  rightHip: 24,
  rightKnee: 26,
  rightAnkle: 28,
} as const;
