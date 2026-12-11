import Phaser from "phaser";
import type { OpenGateCoach } from "../exercise/openGate";

const WIDTH = 960;
const HEIGHT = 540;

export function startGateGame(parent: HTMLElement, coach: OpenGateCoach): Phaser.Game {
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
    scene: [new GateScene(coach)],
  });
}

class GateScene extends Phaser.Scene {
  private readonly coach: OpenGateCoach;
  private gfx!: Phaser.GameObjects.Graphics;
  private banner!: Phaser.GameObjects.Text;
  private seenOpen = 0;
  private gateOpen = 0;
  private cloudShift = 0;
  private bannerUntil = 0;

  constructor(coach: OpenGateCoach) {
    super("gate");
    this.coach = coach;
  }

  create(): void {
    this.gfx = this.add.graphics();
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
    this.cloudShift = (this.cloudShift + step * 8) % (WIDTH + 240);

    const targetOpen = view.phase === "gate-open" ? 1 : view.power;
    this.gateOpen += (targetOpen - this.gateOpen) * Math.min(1, step * 8);

    if (view.opened && view.opened.id !== this.seenOpen) {
      this.seenOpen = view.opened.id;
      this.banner.setText(`Gate opened! +${view.opened.points}`);
      this.banner.setPosition(WIDTH / 2, 84);
      this.banner.setAlpha(1);
      this.bannerUntil = this.time.now + 1000;
    }

    if (this.time.now > this.bannerUntil) {
      this.banner.setAlpha(Math.max(0, this.banner.alpha - step * 3));
    }

    this.redraw(view.trackingOk);
  }

  private redraw(trackingOk: boolean): void {
    const g = this.gfx;
    g.clear();

    // Sky & sun
    g.fillStyle(0xd9f2ea, 1);
    g.fillRect(0, 0, WIDTH, 200);
    g.fillStyle(0xe6f7f1, 1);
    g.fillRect(0, 200, WIDTH, 140);
    g.fillStyle(0xfbeab8, 0.45);
    g.fillCircle(800, 82, 50);
    g.fillStyle(0xf6d57a, 1);
    g.fillCircle(800, 82, 28);

    // Clouds
    this.drawCloud(g, ((180 + this.cloudShift) % (WIDTH + 240)) - 120, 88, 1);
    this.drawCloud(g, ((560 + this.cloudShift * 0.7) % (WIDTH + 240)) - 120, 114, 0.85);

    // Garden meadow
    g.fillStyle(0x9bd6ad, 1);
    g.fillEllipse(480, 350, 980, 160);
    g.fillStyle(0x7ac38f, 1);
    g.fillRect(0, 320, WIDTH, HEIGHT - 320);

    // Garden path leading through the gate
    g.fillStyle(0xe8ddc3, 1);
    g.beginPath();
    g.moveTo(350, HEIGHT);
    g.lineTo(420, 330);
    g.lineTo(540, 330);
    g.lineTo(610, HEIGHT);
    g.closePath();
    g.fillPath();

    // Stone pillars
    g.fillStyle(0xd5e3de, 1);
    g.fillRoundedRect(320, 210, 44, 190, 10);
    g.fillRoundedRect(596, 210, 44, 190, 10);
    g.fillStyle(0xb8ccc5, 1);
    g.fillRoundedRect(314, 198, 56, 22, 8);
    g.fillRoundedRect(590, 198, 56, 22, 8);

    // Double wooden/teal garden gate doors that slide open with knee flexion
    const slide = this.gateOpen * 105;
    const doorColor = trackingOk ? 0x17806d : 0x628b82;
    g.fillStyle(doorColor, 1);
    g.fillRoundedRect(366 - slide, 240, 112, 150, 10);
    g.fillRoundedRect(482 + slide, 240, 112, 150, 10);

    // Gate slats
    g.lineStyle(4, 0xe1f4ec, 0.75);
    for (let y = 266; y <= 366; y += 34) {
      g.beginPath();
      g.moveTo(378 - slide, y);
      g.lineTo(466 - slide, y);
      g.moveTo(494 + slide, y);
      g.lineTo(582 + slide, y);
      g.strokePath();
    }

    // Glowing progress arch above gate
    g.lineStyle(8, 0xffffff, 0.55);
    g.beginPath();
    g.arc(480, 210, 138, Math.PI, 0, false);
    g.strokePath();
    if (this.gateOpen > 0.02) {
      g.lineStyle(8, 0xf6d57a, 0.95);
      g.beginPath();
      g.arc(480, 210, 138, Math.PI, Math.PI + Math.PI * this.gateOpen, false);
      g.strokePath();
    }
  }

  private drawCloud(g: Phaser.GameObjects.Graphics, x: number, y: number, scale: number): void {
    g.fillStyle(0xffffff, 0.78);
    g.fillEllipse(x, y, 86 * scale, 26 * scale);
    g.fillEllipse(x - 22 * scale, y - 8 * scale, 48 * scale, 22 * scale);
    g.fillEllipse(x + 20 * scale, y - 6 * scale, 42 * scale, 20 * scale);
  }
}
