import Phaser from "phaser";
import { REP_GOAL } from "../config";
import type { ClimbHillCoach } from "../exercise/climbHill";

const WIDTH = 960;
const HEIGHT = 540;

export function startClimbGame(parent: HTMLElement, coach: ClimbHillCoach, goal = REP_GOAL): Phaser.Game {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#d9f2ea",
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: WIDTH,
      height: HEIGHT,
    },
    scene: [new ClimbScene(coach, goal)],
  });
}

class ClimbScene extends Phaser.Scene {
  private readonly coach: ClimbHillCoach;
  private readonly goal: number;
  private gfx!: Phaser.GameObjects.Graphics;
  private banner!: Phaser.GameObjects.Text;
  private seenStep = 0;
  private progress = 0;
  private targetProgress = 0;
  private displayAngle = 170;
  private cloudShift = 0;
  private bannerUntil = 0;

  constructor(coach: ClimbHillCoach, goal: number) {
    super("climb");
    this.coach = coach;
    this.goal = goal;
  }

  create(): void {
    this.gfx = this.add.graphics();
    this.banner = this.add
      .text(WIDTH / 2, 82, "", {
        fontFamily: '"Plus Jakarta Sans", "Atkinson Hyperlegible", sans-serif',
        fontSize: "38px",
        color: "#0f5c4e",
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setAlpha(0);
  }

  update(_time: number, delta: number): void {
    const step = Math.min(delta, 40) / 1000;
    const view = this.coach.view();
    const targetAngle = view.trackingOk ? (latestClimbAngle ?? 170) : 170;
    this.displayAngle += (targetAngle - this.displayAngle) * Math.min(1, step * 14);
    this.cloudShift = (this.cloudShift + step * 8) % (WIDTH + 240);

    if (view.step && view.step.id !== this.seenStep) {
      this.seenStep = view.step.id;
      this.targetProgress = Math.min(1, view.reps / this.goal);
      this.banner.setText(view.reps === this.goal ? "Summit reached! +15" : `Step up! +${view.step.points}`);
      this.banner.setPosition(WIDTH / 2, 86);
      this.banner.setAlpha(1);
      this.bannerUntil = this.time.now + 1000;
    }

    this.progress += (this.targetProgress - this.progress) * Math.min(1, step * 5);

    if (this.time.now > this.bannerUntil) {
      this.banner.setAlpha(Math.max(0, this.banner.alpha - step * 3));
    }

    this.redraw(view.trackingOk);
  }

  private trailPoint(t: number): { x: number; y: number } {
    const x = 120 + t * 700;
    const y = 440 - Math.pow(t, 0.92) * 280;
    return { x, y };
  }

  private redraw(trackingOk: boolean): void {
    const g = this.gfx;
    g.clear();

    // Sky
    g.fillStyle(0xd9f2ea, 1);
    g.fillRect(0, 0, WIDTH, 200);
    g.fillStyle(0xe6f7f1, 1);
    g.fillRect(0, 200, WIDTH, 160);

    // Sun
    g.fillStyle(0xfbeab8, 0.45);
    g.fillCircle(160, 84, 52);
    g.fillStyle(0xf6d57a, 1);
    g.fillCircle(160, 84, 30);

    // Clouds
    this.drawCloud(g, ((260 + this.cloudShift) % (WIDTH + 240)) - 120, 90, 1);
    this.drawCloud(g, ((680 + this.cloudShift * 0.7) % (WIDTH + 240)) - 120, 68, 0.85);

    // Distant mountain
    g.fillStyle(0x9bd6ad, 1);
    g.fillTriangle(320, 460, 680, 140, 960, 460);

    // Main green hill slope
    g.fillStyle(0x7ac38f, 1);
    g.beginPath();
    g.moveTo(0, HEIGHT);
    g.lineTo(0, 455);
    g.lineTo(120, 440);
    g.lineTo(820, 160);
    g.lineTo(WIDTH, 160);
    g.lineTo(WIDTH, HEIGHT);
    g.closePath();
    g.fillPath();

    // Trail path
    g.lineStyle(18, 0xe8ddc3, 1);
    g.beginPath();
    g.moveTo(120, 440);
    g.lineTo(820, 160);
    g.strokePath();

    // Summit flag at t = 1
    const summit = this.trailPoint(1);
    g.lineStyle(5, 0xffffff, 1);
    g.beginPath();
    g.moveTo(summit.x, summit.y);
    g.lineTo(summit.x, summit.y - 68);
    g.strokePath();
    g.fillStyle(this.progress >= 0.98 ? 0xf6d57a : 0xef8f4a, 1);
    g.fillTriangle(summit.x, summit.y - 68, summit.x + 42, summit.y - 54, summit.x, summit.y - 40);

    // Hiker character positioned along trail
    const pos = this.trailPoint(this.progress);
    const bend = Math.max(0, Math.min(1, (170 - this.displayAngle) / 45));
    const crouch = bend * 22;

    // Ground shadow
    g.fillStyle(0x102a26, 0.16);
    g.fillEllipse(pos.x, pos.y + 4, 44, 12);

    // Legs (bend with knee angle)
    const legColor = trackingOk ? 0x0f5c4e : 0x628b82;
    const hipY = pos.y - 46 + crouch;
    const kneeX = pos.x + 12 + bend * 14;
    const kneeY = pos.y - 22 + crouch * 0.5;
    g.lineStyle(12, legColor, 1);
    g.beginPath();
    g.moveTo(pos.x - 4, hipY);
    g.lineTo(kneeX, kneeY);
    g.lineTo(pos.x, pos.y);
    g.strokePath();

    // Torso & head
    g.fillStyle(0x17806d, 1);
    g.fillRoundedRect(pos.x - 18, hipY - 42, 32, 44, 12);
    g.fillStyle(0xf2c7a5, 1);
    g.fillCircle(pos.x - 2, hipY - 56, 14);
    g.fillStyle(0x1e3c36, 1);
    g.fillEllipse(pos.x - 4, hipY - 67, 24, 10);
  }

  private drawCloud(g: Phaser.GameObjects.Graphics, x: number, y: number, scale: number): void {
    g.fillStyle(0xffffff, 0.78);
    g.fillEllipse(x, y, 86 * scale, 26 * scale);
    g.fillEllipse(x - 22 * scale, y - 8 * scale, 48 * scale, 22 * scale);
    g.fillEllipse(x + 20 * scale, y - 6 * scale, 42 * scale, 20 * scale);
  }
}

let latestClimbAngle: number | null = null;

export function setClimbAngle(angle: number | null): void {
  latestClimbAngle = angle;
}
