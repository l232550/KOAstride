import Phaser from "phaser";
import { EXTENDED_ANGLE, FLEXED_ANGLE } from "../config";
import type { KneeExtensionCoach } from "../exercise/kneeExtension";
import { legChain } from "../pose/geometry";

const WIDTH = 960;
const HEIGHT = 540;
const HIP = { x: 250, y: 292 };
const THIGH_ANGLE = 0.5;
const THIGH = 108;
const SHIN = 118;
const GOAL_X = 842;
const GOAL_TOP = 264;
const GOAL_BOTTOM = 428;
const NET_BACK = 910;
const GRAVITY = 1150;

export function startKickGame(parent: HTMLElement, coach: KneeExtensionCoach): Phaser.Game {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#c5e4d4",
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: WIDTH,
      height: HEIGHT,
    },
    scene: [new KickScene(coach)],
  });
}

class KickScene extends Phaser.Scene {
  private readonly coach: KneeExtensionCoach;
  private gfx!: Phaser.GameObjects.Graphics;
  private banner!: Phaser.GameObjects.Text;
  private seenKick = 0;
  private ball = { x: 620, y: 400, vx: 0, vy: 0, flying: false, inNet: false };
  private tee = { x: 620, y: 400 };
  private displayAngle = 110;
  private bannerUntil = 0;
  private netFlashUntil = 0;
  private resetAt = 0;

  constructor(coach: KneeExtensionCoach) {
    super("kick");
    this.coach = coach;
  }

  create(): void {
    this.gfx = this.add.graphics();
    this.banner = this.add
      .text(WIDTH / 2, 74, "", {
        fontFamily: '"Atkinson Hyperlegible", "Segoe UI", sans-serif',
        fontSize: "42px",
        color: "#155e52",
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setAlpha(0);

    const extended = legChain(HIP, THIGH_ANGLE, THIGH, 165, SHIN);
    this.tee = { x: extended.ankle.x + 28, y: 418 };
    this.resetBall();
  }

  update(_time: number, delta: number): void {
    const step = Math.min(delta, 40) / 1000;
    const view = this.coach.view();
    const targetAngle = view.trackingOk ? (latestAngle ?? 110) : 110;
    this.displayAngle += (targetAngle - this.displayAngle) * Math.min(1, step * 14);

    if (view.kick && view.kick.id !== this.seenKick) {
      this.seenKick = view.kick.id;
      this.launch(view.kick.power, view.kick.points);
    }

    if (this.ball.flying) {
      if (this.ball.inNet) {
        this.ball.vy += GRAVITY * step;
        this.ball.x = Math.min(NET_BACK - 18, this.ball.x + this.ball.vx * step);
        this.ball.y += this.ball.vy * step;
        if (this.ball.y >= this.tee.y) {
          this.ball.y = this.tee.y;
          this.ball.vy = 0;
          this.ball.vx *= 0.85;
        }
        if (this.time.now >= this.resetAt) this.resetBall();
      } else {
        this.ball.vy += GRAVITY * step;
        this.ball.x += this.ball.vx * step;
        this.ball.y += this.ball.vy * step;

        if (this.ball.y >= this.tee.y) {
          this.ball.y = this.tee.y;
          this.ball.vy = -Math.abs(this.ball.vy) * 0.42;
          this.ball.vx *= 0.9;
        }

        if (this.ball.x >= GOAL_X && this.ball.y >= GOAL_TOP && this.ball.y <= GOAL_BOTTOM) {
          this.ball.inNet = true;
          this.ball.vx = Math.min(this.ball.vx * 0.25, 160);
          this.netFlashUntil = this.time.now + 450;
          this.resetAt = this.time.now + 520;
        } else if (this.ball.x > WIDTH + 40) {
          this.resetBall();
        }
      }
    }

    if (this.time.now > this.bannerUntil) this.banner.setAlpha(0);
    this.redraw(view.power, view.trackingOk);
  }

  private resetBall(): void {
    this.ball.flying = false;
    this.ball.inNet = false;
    this.ball.x = this.tee.x;
    this.ball.y = this.tee.y;
    this.ball.vx = 0;
    this.ball.vy = 0;
  }

  private launch(power: number, points: number): void {
    const t = Math.max(0, Math.min(1, (power - 0.4) / 0.6));
    this.ball.flying = true;
    this.ball.inNet = false;
    this.ball.x = this.tee.x;
    this.ball.y = this.tee.y;
    this.ball.vx = 520 + t * 150;
    this.ball.vy = -380 - t * 100;
    this.banner.setText(`Goal! +${points}`);
    this.banner.setAlpha(1);
    this.bannerUntil = this.time.now + 1000;
  }

  private redraw(power: number, trackingOk: boolean): void {
    const leg = legChain(HIP, THIGH_ANGLE, THIGH, this.displayAngle, SHIN);
    const targetLeg = legChain(HIP, THIGH_ANGLE, THIGH, EXTENDED_ANGLE, SHIN);
    const flexLeg = legChain(HIP, THIGH_ANGLE, THIGH, FLEXED_ANGLE, SHIN);
    const g = this.gfx;
    g.clear();

    // Sky, sun, clouds
    g.fillStyle(0xd8f3ea, 1);
    g.fillRect(0, 0, WIDTH, 300);
    g.fillStyle(0xf7e7b2, 1);
    g.fillCircle(820, 78, 36);
    g.fillStyle(0xffffff, 0.85);
    g.fillEllipse(180, 86, 90, 28);
    g.fillEllipse(230, 80, 64, 24);
    g.fillEllipse(620, 110, 110, 30);

    // Hills & field
    g.fillStyle(0x7dba8a, 1);
    g.fillEllipse(260, 470, 520, 150);
    g.fillStyle(0x68a978, 1);
    g.fillEllipse(760, 490, 420, 160);

    // Bench
    g.fillStyle(0xc9854a, 1);
    g.fillRoundedRect(150, 392, 150, 18, 8);
    g.fillRect(168, 408, 14, 48);
    g.fillRect(268, 408, 14, 48);

    // Seated character torso & head
    g.fillStyle(0x1f7a6b, 1);
    g.fillCircle(HIP.x - 46, HIP.y - 78, 28);
    g.fillRoundedRect(HIP.x - 78, HIP.y - 58, 70, 64, 18);
    g.fillStyle(0xf2c7a5, 1);
    g.fillCircle(HIP.x - 46, HIP.y - 78, 16);

    // Target extension arc guide
    g.lineStyle(4, 0xffffff, 0.55);
    g.beginPath();
    g.moveTo(flexLeg.ankle.x, flexLeg.ankle.y);
    g.lineTo(targetLeg.ankle.x, targetLeg.ankle.y);
    g.strokePath();
    g.fillStyle(this.displayAngle >= EXTENDED_ANGLE ? 0xf4d27a : 0xffffff, 0.85);
    g.fillCircle(targetLeg.ankle.x, targetLeg.ankle.y, 7);

    // Character leg
    g.lineStyle(18, trackingOk ? 0x155e52 : 0x628b82, 1);
    g.beginPath();
    g.moveTo(HIP.x, HIP.y);
    g.lineTo(leg.knee.x, leg.knee.y);
    g.lineTo(leg.ankle.x, leg.ankle.y);
    g.strokePath();
    g.fillStyle(0xf4d27a, 1);
    g.fillCircle(leg.knee.x, leg.knee.y, 10);
    g.fillStyle(0xef8f4a, 1);
    g.fillCircle(leg.ankle.x, leg.ankle.y, 12);

    // Goal post & net
    const netActive = this.time.now < this.netFlashUntil;
    g.fillStyle(netActive ? 0xf4d27a : 0xffffff, netActive ? 0.32 : 0.16);
    g.fillRect(GOAL_X + 10, GOAL_TOP + 8, NET_BACK - GOAL_X - 10, GOAL_BOTTOM - GOAL_TOP - 8);
    g.lineStyle(4, 0xffffff, netActive ? 1 : 0.85);
    g.beginPath();
    g.moveTo(GOAL_X + 14, GOAL_TOP + 12);
    g.lineTo(NET_BACK, GOAL_TOP + 34);
    g.lineTo(GOAL_X + 14, GOAL_TOP + 68);
    g.lineTo(NET_BACK, GOAL_TOP + 102);
    g.lineTo(GOAL_X + 14, GOAL_TOP + 136);
    g.lineTo(NET_BACK, GOAL_BOTTOM);
    g.strokePath();
    g.lineStyle(8, 0xffffff, 1);
    g.strokeRect(GOAL_X, GOAL_TOP, 16, GOAL_BOTTOM - GOAL_TOP);

    // Ball shadow
    const heightAboveGround = Math.max(0, this.tee.y - this.ball.y);
    const shadowScale = Math.max(0.45, 1 - heightAboveGround / 280);
    g.fillStyle(0x16332f, 0.18 * shadowScale);
    g.fillEllipse(this.ball.x, this.tee.y + 22, 46 * shadowScale, 12 * shadowScale);

    // Charging ring while holding extension
    const radius = 22 + (this.ball.flying ? 0 : power * 8);
    if (!this.ball.flying && power > 0) {
      g.lineStyle(6, 0xf0c14d, 0.85);
      g.strokeCircle(this.ball.x, this.ball.y, radius + 8);
    }

    // Ball
    g.fillStyle(0xf4f7f2, 1);
    g.fillCircle(this.ball.x, this.ball.y, radius);
    g.lineStyle(4, 0x155e52, 1);
    g.strokeCircle(this.ball.x, this.ball.y, radius);
    g.lineStyle(3, 0x1f7a6b, 0.8);
    g.beginPath();
    g.moveTo(this.ball.x - radius, this.ball.y);
    g.lineTo(this.ball.x + radius, this.ball.y);
    g.strokePath();
  }
}

/**
 * The scene reads the latest displayed angle without importing the tracker,
 * so the router can publish it each frame.
 */
let latestAngle: number | null = null;

export function setKickAngle(angle: number | null): void {
  latestAngle = angle;
}
