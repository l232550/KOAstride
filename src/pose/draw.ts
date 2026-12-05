import type { PoseFrame } from "../types";

const ACTIVE = "#e7fff6";
const ACTIVE_EDGE = "#08332c";
const QUIET = "rgba(255,255,255,0.45)";

export function drawPose(canvas: HTMLCanvasElement, frame: PoseFrame, demo: boolean): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (demo) {
    const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
    sky.addColorStop(0, "#d7efe8");
    sky.addColorStop(1, "#8fbf9a");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const scale = canvas.width / 640;
  drawLeg(ctx, frame.legs.left, frame.side === "left", scale);
  drawLeg(ctx, frame.legs.right, frame.side === "right", scale);
}

function drawLeg(
  ctx: CanvasRenderingContext2D,
  leg: PoseFrame["legs"]["left"],
  active: boolean,
  scale: number,
): void {
  if (!leg) return;
  const width = canvasWidth(ctx);
  const height = canvasHeight(ctx);
  const hip = { x: leg.hip.x * width, y: leg.hip.y * height };
  const knee = { x: leg.knee.x * width, y: leg.knee.y * height };
  const ankle = { x: leg.ankle.x * width, y: leg.ankle.y * height };

  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = active ? ACTIVE_EDGE : QUIET;
  ctx.lineWidth = (active ? 16 : 8) * scale;
  strokeChain(ctx, hip, knee, ankle);
  ctx.strokeStyle = active ? ACTIVE : QUIET;
  ctx.lineWidth = (active ? 7 : 3) * scale;
  strokeChain(ctx, hip, knee, ankle);

  for (const point of [hip, ankle]) {
    ctx.beginPath();
    ctx.fillStyle = active ? ACTIVE : QUIET;
    ctx.arc(point.x, point.y, (active ? 8 : 5) * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.beginPath();
  ctx.fillStyle = active ? "#f4d27a" : QUIET;
  ctx.arc(knee.x, knee.y, (active ? 11 : 6) * scale, 0, Math.PI * 2);
  ctx.fill();
  if (active) {
    ctx.lineWidth = 3 * scale;
    ctx.strokeStyle = ACTIVE_EDGE;
    ctx.stroke();
  }
}

function strokeChain(
  ctx: CanvasRenderingContext2D,
  hip: { x: number; y: number },
  knee: { x: number; y: number },
  ankle: { x: number; y: number },
): void {
  ctx.beginPath();
  ctx.moveTo(hip.x, hip.y);
  ctx.lineTo(knee.x, knee.y);
  ctx.lineTo(ankle.x, ankle.y);
  ctx.stroke();
}

function canvasWidth(ctx: CanvasRenderingContext2D): number {
  return ctx.canvas.width;
}

function canvasHeight(ctx: CanvasRenderingContext2D): number {
  return ctx.canvas.height;
}
