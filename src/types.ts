export type LegSide = "left" | "right";

export type Landmark = {
  x: number;
  y: number;
  visibility: number;
};

export type LegReading = {
  side: LegSide;
  /** Interior knee angle in degrees. 180 is straight. */
  angle: number;
  confidence: number;
  hip: Landmark;
  knee: Landmark;
  ankle: Landmark;
};

export type PoseFrame = {
  timestamp: number;
  side: LegSide | null;
  /** Smoothed angle for the chosen leg, or null when it should not be trusted. */
  angle: number | null;
  confidence: number;
  /** True when the chosen leg's hip, knee, and ankle sit comfortably inside the frame. */
  inFrame: boolean;
  legs: {
    left: LegReading | null;
    right: LegReading | null;
  };
};

export type ExerciseId = "open-the-gate" | "kick-the-ball" | "climb-the-hill" | "steady-the-boat";

export type KickEvent = {
  id: number;
  power: number;
  points: number;
};

export type SessionRecord = {
  id: string;
  exercise: ExerciseId;
  startedAt: number;
  endedAt: number;
  reps: number;
  score: number;
  painBefore: number | null;
  painAfter: number | null;
  durationMs: number;
  meanAngle: number | null;
  peakAngle?: number | null;
};
