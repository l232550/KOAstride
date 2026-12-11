import Phaser from "phaser";
import { EXTENDED_ANGLE, FLEXED_ANGLE } from "../config";
import type { KneeExtensionCoach } from "../exercise/kneeExtension";
import { legChain } from "../pose/geometry";

const WIDTH = 960;
const HEIGHT = 540;
const HIP = { x: 245, y: 298 };
const THIGH_ANGLE = 0.42;
const THIGH = 104;
const SHIN = 114;
const GROUND_Y = 434;
const GOAL_X = 830;
const GOAL_TOP = 258;
const GOAL_BOTTOM = 432;
const GOAL_BACK = 908;
const GRAVITY = 1150;

type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: number;
};

export function startKickGame(parent: HTMLElement, coach: KneeExtensionCoach): Phaser.Game {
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
    scene: [new KickScene(coach)],
  });
}

class KickScene extends Phaser.Scene {
  private readonly coach: KneeExtensionCoach;
  private gfx!: Phaser.GameObjects.Graphics;
  private ballGfx!: Phaser.GameObjects.Graphics;
  private banner!: Phaser.GameObjects.Text;
  private seenKick = 0;
  private ball = {
    x: 520,
    y: 414,
    vx: 0,
    vy: 0,
    spin: 0,
    vSpin: 0,
    flying: false,
    inNet: false,
  };
  private tee = { x: 520, y: 414 };
  private displayAngle = 110;
  private cloudShift = 0;
  private bannerUntil = 0;
  private netRipple = 0;
  private puffLife = 0;
  private resetAt = 0;
  private sparks: Spark[] = [];

  constructor(coach: KneeExtensionCoach) {
    super("kick");
    this.coach = coach;
  }

  create(): void {
    this.gfx = this.add.graphics();
    this.ballGfx = this.add.graphics();
    this.drawSoccerBall(this.ballGfx, 21);

    this.banner = this.add
      .text(WIDTH / 2 + 40, 86, "", {
        fontFamily: '"Plus Jakarta Sans", "Atkinson Hyperlegible", sans-serif',
        fontSize: "40px",
        color: "#0f5c4e",
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setAlpha(0);

    const extended = legChain(HIP, THIGH_ANGLE, THIGH, 165, SHIN);
    this.tee = { x: extended.ankle.x + 34, y: GROUND_Y - 21 };
    this.resetBall();
  }

  update(_time: number, delta: number): void {
    const step = Math.min(delta, 40) / 1000;
    const view = this.coach.view();
    const targetAngle = view.trackingOk ? (latestAngle ?? 110) : 110;
    this.displayAngle += (targetAngle - this.displayAngle) * Math.min(1, step * 14);
    this.cloudShift = (this.cloudShift + step * 8) % (WIDTH + 240);
    this.netRipple = Math.max(0, this.netRipple - step * 2.2);
    this.puffLife = Math.max(0, this.puffLife - step * 2.8);

    for (const s of this.sparks) {
      s.x += s.vx * step;
      s.y += s.vy * step;
      s.vy += 260 * step;
      s.life -= step * 1.4;
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);

    if (view.kick && view.kick.id !== this.seenKick) {
      this.seenKick = view.kick.id;
      this.launch(view.kick.power, view.kick.points);
    }

    if (this.ball.flying) {
      if (this.ball.inNet) {
        this.ball.vy += GRAVITY * step;
        this.ball.x = Math.min(GOAL_BACK - 24, this.ball.x + this.ball.vx * step);
        this.ball.y += this.ball.vy * step;
        this.ball.spin += this.ball.vSpin * step;
        this.ball.vSpin *= 0.92;
        if (this.ball.y >= this.tee.y) {
          this.ball.y = this.tee.y;
          this.ball.vy = 0;
          this.ball.vx *= 0.84;
        }
        if (this.time.now >= this.resetAt) this.resetBall();
      } else {
        this.ball.vy += GRAVITY * step;
        this.ball.x += this.ball.vx * step;
        this.ball.y += this.ball.vy * step;
        this.ball.spin += this.ball.vSpin * step;

        if (this.ball.y >= this.tee.y) {
          this.ball.y = this.tee.y;
          this.ball.vy = -Math.abs(this.ball.vy) * 0.42;
          this.ball.vx *= 0.9;
        }

        if (this.ball.x >= GOAL_X && this.ball.y >= GOAL_TOP && this.ball.y <= GOAL_BOTTOM) {
          this.ball.inNet = true;
          this.ball.vx = Math.min(this.ball.vx * 0.22, 150);
          this.netRipple = 1;
          this.resetAt = this.time.now + 560;
          this.spawnGoalSparks(GOAL_X + 26, this.ball.y);
        } else if (this.ball.x > WIDTH + 40) {
          this.resetBall();
        }
      }
    }

    if (this.time.now > this.bannerUntil) {
      this.banner.setAlpha(Math.max(0, this.banner.alpha - step * 3));
    } else {
      this.banner.y -= step * 10;
    }

    this.redraw(view.power, view.trackingOk);
  }

  private resetBall(): void {
    this.ball.flying = false;
    this.ball.inNet = false;
    this.ball.x = this.tee.x;
    this.ball.y = this.tee.y;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.spin = 0;
    this.ball.vSpin = 0;
  }

  private launch(power: number, points: number): void {
    const t = Math.max(0, Math.min(1, (power - 0.4) / 0.6));
    this.ball.flying = true;
    this.ball.inNet = false;
    this.ball.x = this.tee.x;
    this.ball.y = this.tee.y;
    this.ball.vx = 510 + t * 150;
    this.ball.vy = -380 - t * 105;
    this.ball.vSpin = 7 + t * 6;
    this.puffLife = 1;
    this.banner.setText(`Goal! +${points}`);
    this.banner.setPosition(WIDTH / 2 + 40, 92);
    this.banner.setAlpha(1);
    this.bannerUntil = this.time.now + 950;
  }

  private spawnGoalSparks(x: number, y: number): void {
    const colors = [0xf6d57a, 0x1ea88f, 0xffffff];
    for (let i = 0; i < 8; i += 1) {
      const a = (Math.PI * 2 * i) / 8;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * (70 + (i % 3) * 28),
        vy: Math.sin(a) * (70 + (i % 2) * 35) - 60,
        life: 1,
        color: colors[i % colors.length] ?? 0xffffff,
      });
    }
  }

  private drawSoccerBall(g: Phaser.GameObjects.Graphics, r: number): void {
    g.clear();
    g.fillStyle(0xfafcf9, 1);
    g.fillCircle(0, 0, r);
    g.lineStyle(3, 0x0f5c4e, 1);
    g.strokeCircle(0, 0, r);

    // Classic center pentagon
    g.fillStyle(0x102a26, 0.9);
    g.beginPath();
    for (let i = 0; i < 5; i += 1) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      const px = Math.cos(a) * (r * 0.42);
      const py = Math.sin(a) * (r * 0.42);
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fillPath();

    // Seam lines to rim
    g.lineStyle(2, 0x17806d, 0.75);
    for (let i = 0; i < 5; i += 1) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      g.beginPath();
      g.moveTo(Math.cos(a) * (r * 0.42), Math.sin(a) * (r * 0.42));
      g.lineTo(Math.cos(a) * (r * 0.94), Math.sin(a) * (r * 0.94));
      g.strokePath();
    }
  }

  private redraw(power: number, trackingOk: boolean): void {
    const leg = legChain(HIP, THIGH_ANGLE, THIGH, this.displayAngle, SHIN);
    const targetLeg = legChain(HIP, THIGH_ANGLE, THIGH, EXTENDED_ANGLE, SHIN);
    const flexLeg = legChain(HIP, THIGH_ANGLE, THIGH, FLEXED_ANGLE, SHIN);
    const g = this.gfx;
    g.clear();

    // Soft sky bands
    g.fillStyle(0xd9f2ea, 1);
    g.fillRect(0, 0, WIDTH, 180);
    g.fillStyle(0xe6f7f1, 1);
    g.fillRect(0, 180, WIDTH, 140);

    // Sun with soft halo
    g.fillStyle(0xfbeab8, 0.45);
    g.fillCircle(816, 76, 54);
    g.fillStyle(0xf6d57a, 1);
    g.fillCircle(816, 76, 32);

    // Drifting clouds
    this.drawCloud(g, ((160 + this.cloudShift) % (WIDTH + 240)) - 120, 82, 1);
    this.drawCloud(g, ((590 + this.cloudShift * 0.65) % (WIDTH + 240)) - 120, 114, 0.82);

    // Rolling background hills
    g.fillStyle(0x9bd6ad, 1);
    g.fillEllipse(240, 336, 620, 130);
    g.fillEllipse(760, 344, 560, 120);

    // Pitch ground with subtle mowed stripes
    g.fillStyle(0x7ac38f, 1);
    g.fillRect(0, 320, WIDTH, HEIGHT - 320);
    g.fillStyle(0x70ba86, 1);
    for (let x = 0; x < WIDTH; x += 120) {
      g.fillRect(x, 320, 60, HEIGHT - 320);
    }

    // Chalk pitch line
    g.lineStyle(3, 0xffffff, 0.45);
    g.beginPath();
    g.moveTo(0, GROUND_Y + 4);
    g.lineTo(WIDTH, GROUND_Y + 4);
    g.strokePath();

    // Bench shadow & modern bench
    g.fillStyle(0x102a26, 0.14);
    g.fillEllipse(225, GROUND_Y + 6, 175, 18);
    g.fillStyle(0x8e572b, 1);
    g.fillRoundedRect(156, 218, 16, 94, 6);
    g.fillRect(174, 318, 12, GROUND_Y - 318);
    g.fillRect(264, 318, 12, GROUND_Y - 318);
    g.fillStyle(0xc8844c, 1);
    g.fillRoundedRect(152, 300, 142, 22, 9);
    g.fillStyle(0x2d6d61, 1);
    g.fillRoundedRect(160, 294, 126, 10, 5);

    // Seated character (clean flat-vector silhouette)
    // Back arm resting on bench
    g.lineStyle(12, 0x156d5d, 1);
    g.beginPath();
    g.moveTo(HIP.x - 42, HIP.y - 44);
    g.lineTo(HIP.x - 62, HIP.y - 14);
    g.lineTo(HIP.x - 36, HIP.y - 4);
    g.strokePath();

    // Torso
    g.fillStyle(0x17806d, 1);
    g.fillRoundedRect(HIP.x - 66, HIP.y - 60, 58, 66, 20);
    // Neck & head
    g.fillStyle(0xf2c7a5, 1);
    g.fillRoundedRect(HIP.x - 45, HIP.y - 72, 16, 16, 6);
    g.fillCircle(HIP.x - 36, HIP.y - 84, 19);
    // Hair accent
    g.fillStyle(0x1e3c36, 1);
    g.fillEllipse(HIP.x - 40, HIP.y - 98, 34, 14);
    g.fillCircle(HIP.x - 52, HIP.y - 88, 9);

    // Knee extension target arc guide
    g.lineStyle(4, 0xffffff, 0.6);
    g.beginPath();
    g.moveTo(flexLeg.ankle.x, flexLeg.ankle.y);
    g.lineTo(targetLeg.ankle.x, targetLeg.ankle.y);
    g.strokePath();
    const inTarget = this.displayAngle >= EXTENDED_ANGLE;
    g.fillStyle(inTarget ? 0xf6d57a : 0xffffff, 0.92);
    g.fillCircle(targetLeg.ankle.x, targetLeg.ankle.y, inTarget ? 8 : 6);

    // Character leg (thigh + shin + sneaker)
    const legColor = trackingOk ? 0x0f5c4e : 0x628b82;
    g.lineStyle(20, legColor, 1);
    g.beginPath();
    g.moveTo(HIP.x - 10, HIP.y - 6);
    g.lineTo(leg.knee.x, leg.knee.y);
    g.strokePath();
    g.lineStyle(16, legColor, 1);
    g.beginPath();
    g.moveTo(leg.knee.x, leg.knee.y);
    g.lineTo(leg.ankle.x, leg.ankle.y);
    g.strokePath();

    // Clean sneaker at ankle pointing forward
    const shinAngle = Math.atan2(leg.ankle.y - leg.knee.y, leg.ankle.x - leg.knee.x);
    const toeX = leg.ankle.x + Math.cos(shinAngle - 1.2) * 22;
    const toeY = leg.ankle.y + Math.sin(shinAngle - 1.2) * 22;
    g.lineStyle(14, 0xef8f4a, 1);
    g.beginPath();
    g.moveTo(leg.ankle.x, leg.ankle.y);
    g.lineTo(toeX, toeY);
    g.strokePath();
    g.fillStyle(0xffffff, 1);
    g.fillCircle(leg.ankle.x, leg.ankle.y, 7);

    // Subtle knee joint ring
    g.fillStyle(inTarget ? 0xf6d57a : 0xffffff, 1);
    g.fillCircle(leg.knee.x, leg.knee.y, 9);
    g.lineStyle(3, legColor, 1);
    g.strokeCircle(leg.knee.x, leg.knee.y, 9);

    // 3D-perspective goal frame & mesh net
    const sway = this.netRipple * 10;
    g.fillStyle(0xffffff, 0.14 + this.netRipple * 0.16);
    g.beginPath();
    g.moveTo(GOAL_X, GOAL_TOP);
    g.lineTo(GOAL_BACK + sway, GOAL_TOP + 16);
    g.lineTo(GOAL_BACK + sway, GOAL_BOTTOM);
    g.lineTo(GOAL_X, GOAL_BOTTOM);
    g.closePath();
    g.fillPath();

    // Net mesh
    g.lineStyle(2, 0xffffff, 0.55 + this.netRipple * 0.35);
    for (let y = GOAL_TOP + 22; y < GOAL_BOTTOM; y += 26) {
      g.beginPath();
      g.moveTo(GOAL_X, y);
      g.lineTo(GOAL_BACK + sway, y + 6);
      g.strokePath();
    }
    for (let x = GOAL_X + 20; x < GOAL_BACK; x += 22) {
      g.beginPath();
      g.moveTo(x, GOAL_TOP + 6);
      g.lineTo(x + sway * 0.6, GOAL_BOTTOM);
      g.strokePath();
    }

    // Goal frame posts
    g.lineStyle(8, 0xffffff, 1);
    g.beginPath();
    g.moveTo(GOAL_X, GOAL_BOTTOM + 2);
    g.lineTo(GOAL_X, GOAL_TOP);
    g.lineTo(GOAL_BACK, GOAL_TOP + 16);
    g.strokePath();
    g.lineStyle(5, 0xe1ece8, 1);
    g.beginPath();
    g.moveTo(GOAL_BACK, GOAL_TOP + 16);
    g.lineTo(GOAL_BACK, GOAL_BOTTOM + 2);
    g.strokePath();

    // Faint aim curve while charging
    if (!this.ball.flying && power > 0) {
      g.lineStyle(3, 0xf6d57a, 0.75);
      for (let i = 1; i <= 5; i += 1) {
        const f = i / 6;
        const ax = this.tee.x + f * (GOAL_X - this.tee.x) * 0.65;
        const ay = this.tee.y - Math.sin(f * Math.PI) * (50 + power * 65);
        g.fillStyle(0xf6d57a, 0.75);
        g.fillCircle(ax, ay, 4);
      }
    }

    // Kick impact puff
    if (this.puffLife > 0) {
      g.lineStyle(4, 0xffffff, this.puffLife * 0.7);
      g.strokeCircle(this.tee.x, this.tee.y, 24 + (1 - this.puffLife) * 28);
    }

    // Ball shadow
    const heightAbove = Math.max(0, this.tee.y - this.ball.y);
    const shadowScale = Math.max(0.42, 1 - heightAbove / 280);
    g.fillStyle(0x102a26, 0.18 * shadowScale);
    g.fillEllipse(this.ball.x, GROUND_Y + 2, 42 * shadowScale, 10 * shadowScale);

    // Charging ring around ball
    if (!this.ball.flying && power > 0) {
      g.lineStyle(5, 0xf0b429, 0.9);
      g.strokeCircle(this.ball.x, this.ball.y, 26 + power * 4);
    }

    // Position & rotate soccer ball graphic
    const ballScale = this.ball.flying ? 1 : 1 + power * 0.12;
    this.ballGfx.setPosition(this.ball.x, this.ball.y);
    this.ballGfx.setRotation(this.ball.spin);
    this.ballGfx.setScale(ballScale);

    // Goal sparks
    for (const s of this.sparks) {
      g.fillStyle(s.color, Math.max(0, s.life));
      g.fillCircle(s.x, s.y, 5);
    }
  }

  private drawCloud(g: Phaser.GameObjects.Graphics, x: number, y: number, scale: number): void {
    g.fillStyle(0xffffff, 0.78);
    g.fillEllipse(x, y, 86 * scale, 26 * scale);
    g.fillEllipse(x - 22 * scale, y - 8 * scale, 48 * scale, 22 * scale);
    g.fillEllipse(x + 20 * scale, y - 6 * scale, 42 * scale, 20 * scale);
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
