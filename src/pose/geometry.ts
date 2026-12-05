export type Point = { x: number; y: number };

/** Interior angle at `b`, in degrees. Returns null when points overlap. */
export function jointAngleDegrees(a: Point, b: Point, c: Point): number | null {
  const abx = a.x - b.x;
  const aby = a.y - b.y;
  const cbx = c.x - b.x;
  const cby = c.y - b.y;
  const magnitude = Math.hypot(abx, aby) * Math.hypot(cbx, cby);
  if (magnitude < 1e-6) return null;
  const cosine = Math.min(1, Math.max(-1, (abx * cbx + aby * cby) / magnitude));
  return (Math.acos(cosine) * 180) / Math.PI;
}

/**
 * Seated leg facing right. `kneeAngleDeg` of 180 lays the shin along the thigh.
 * Y grows downward, matching both canvas and Phaser.
 */
export function legChain(
  hip: Point,
  thighAngle: number,
  thighLength: number,
  kneeAngleDeg: number,
  shinLength: number,
): { knee: Point; ankle: Point } {
  const knee = {
    x: hip.x + Math.cos(thighAngle) * thighLength,
    y: hip.y + Math.sin(thighAngle) * thighLength,
  };
  const theta = (kneeAngleDeg * Math.PI) / 180;
  const shinAngle = thighAngle + Math.PI - theta;
  const ankle = {
    x: knee.x + Math.cos(shinAngle) * shinLength,
    y: knee.y + Math.sin(shinAngle) * shinLength,
  };
  return { knee, ankle };
}
