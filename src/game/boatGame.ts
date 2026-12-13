import Phaser from "phaser";
import type { SteadyBoatCoach } from "../exercise/steadyBoat";

const WIDTH = 960;
const HEIGHT = 540;

export function startBoatGame(parent: HTMLElement, coach: SteadyBoatCoach): Phaser.Game {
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
    scene: [new BoatScene(coach)],
  });
}

class BoatScene extends Phaser.Scene {
  private readonly coach: SteadyBoatCoach;
  private gfx!: Phaser.GameObjects.Graphics;
  private boatGfx!: Phaser.GameObjects.Graphics;
  private banner!: Phaser.GameObjects.Text;
  private seenHold = 0;
  private wavePhase = 0;
  private tilt = 0;
  private cloudShift = 0;
  private bannerUntil = 0;

  constructor(coach: SteadyBoatCoach) {
    super("boat");
    this.coach = coach;
  }

  create(): void {
    this.gfx = this.add.graphics();
    this.boatGfx = this.add.graphics();
    this.drawBoat(this.boatGfx);

    this.banner = this.add
      .text(WIDTH / 2, 84, "", {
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
    this.wavePhase += step * 2.2;
    this.cloudShift = (this.cloudShift + step * 8) % (WIDTH + 240);

    const targetTilt =
      view.phase === "balancing"
        ? 0
        : Math.sin(this.wavePhase * 2.1) * 0.22 + Math.sin(this.wavePhase * 4.7) * 0.12;
    this.tilt += (targetTilt - this.tilt) * Math.min(1, step * 6);

    if (view.held && view.held.id !== this.seenHold) {
      this.seenHold = view.held.id;
      this.banner.setText(`Steady! +${view.held.points}`);
      this.banner.setPosition(WIDTH / 2, 84);
      this.banner.setAlpha(1);
      this.bannerUntil = this.time.now + 1000;
    }

    if (this.time.now > this.bannerUntil) {
      this.banner.setAlpha(Math.max(0, this.banner.alpha - step * 3));
    }

    this.redraw(view.power, view.phase === "balancing");
  }

  private drawBoat(g: Phaser.GameObjects.Graphics): void {
    g.clear();
    // Hull
    g.fillStyle(0xc8844c, 1);
    g.beginPath();
    g.moveTo(-110, 0);
    g.lineTo(110, 0);
    g.lineTo(82, 42);
    g.lineTo(-82, 42);
    g.closePath();
    g.fillPath();
    g.fillStyle(0x9e6231, 1);
    g.fillRoundedRect(-116, -8, 232, 14, 7);

    // Mast & sail
    g.lineStyle(7, 0xffffff, 1);
    g.beginPath();
    g.moveTo(0, -8);
    g.lineTo(0, -142);
    g.strokePath();
    g.fillStyle(0x17806d, 1);
    g.fillTriangle(4, -138, 92, -32, 4, -22);
    g.fillStyle(0xf6d57a, 1);
    g.fillTriangle(-4, -124, -64, -36, -4, -26);
  }

  private redraw(power: number, balancing: boolean): void {
    const g = this.gfx;
    g.clear();

    // Sky & sun
    g.fillStyle(0xd9f2ea, 1);
    g.fillRect(0, 0, WIDTH, 200);
    g.fillStyle(0xe6f7f1, 1);
    g.fillRect(0, 200, WIDTH, 140);
    g.fillStyle(0xfbeab8, 0.45);
    g.fillCircle(790, 82, 50);
    g.fillStyle(0xf6d57a, 1);
    g.fillCircle(790, 82, 28);

    // Clouds
    this.drawCloud(g, ((180 + this.cloudShift) % (WIDTH + 240)) - 120, 88, 1);
    this.drawCloud(g, ((560 + this.cloudShift * 0.7) % (WIDTH + 240)) - 120, 114, 0.85);

    // Distant horizon
    g.fillStyle(0x9bd6ad, 1);
    g.fillEllipse(480, 340, 1040, 110);

    // Ocean waves
    g.fillStyle(0x5da9b8, 1);
    g.fillRect(0, 330, WIDTH, HEIGHT - 330);
    g.fillStyle(0x4a94a4, 1);
    for (let x = -40; x < WIDTH + 80; x += 90) {
      const y = 370 + Math.sin(this.wavePhase + x * 0.02) * 8;
      g.fillEllipse(x, y, 120, 34);
    }

    // Position boat on waves (more haphazard heave when off-balance, steady when balancing)
    const bob = balancing
      ? Math.sin(this.wavePhase) * 3
      : Math.sin(this.wavePhase * 2.4) * 10 + Math.cos(this.wavePhase * 4.1) * 5;
    this.boatGfx.setPosition(WIDTH / 2, 338 + bob);
    this.boatGfx.setRotation(this.tilt);

    // Balance progress bar above boat
    if (power > 0.02) {
      g.fillStyle(0xffffff, 0.75);
      g.fillRoundedRect(WIDTH / 2 - 90, 146, 180, 14, 7);
      g.fillStyle(0xf6d57a, 1);
      g.fillRoundedRect(WIDTH / 2 - 90, 146, 180 * power, 14, 7);
    }
  }

  private drawCloud(g: Phaser.GameObjects.Graphics, x: number, y: number, scale: number): void {
    g.fillStyle(0xffffff, 0.78);
    g.fillEllipse(x, y, 86 * scale, 26 * scale);
    g.fillEllipse(x - 22 * scale, y - 8 * scale, 48 * scale, 22 * scale);
    g.fillEllipse(x + 20 * scale, y - 6 * scale, 42 * scale, 20 * scale);
  }
}
