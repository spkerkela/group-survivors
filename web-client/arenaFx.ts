import type Phaser from "phaser";
import type { Player, Position, Projectile, Strike } from "../common/types";

const motion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
export const reducedMotion = () => motion?.matches ?? false;

const gold = 0xffd457;
const ivory = 0xfff7cc;
const ink = 0x100d21;
const turn = Math.PI * 2;
const trails: Record<string, [number, number]> = {
  missile: [0x498aff, 0x94f8ff],
  dagger: [0x8db1cc, 0xfff9df],
  frostFan: [0x30cadb, 0xe9ffff],
  starburst: [0xff852c, 0xfff399],
  fireball: [0xff4626, 0xffc235],
  venom: [0x59bb39, 0xd5ff62],
  voidOrb: [0x8331e5, 0xff89fa],
};
const loot: Record<string, number> = {
  heart: 0xff6277,
  diamond: 0x66eeff,
  gold,
};

type Graphics = Phaser.GameObjects.Graphics;
type Burst = Position & {
  kind: "hit" | "critical" | "heal" | "level" | "loot" | "step";
  color: number;
  start: number;
  duration: number;
};

function glint(g: Graphics, x: number, y: number, color: number, size: number) {
  g.fillStyle(color)
    .fillRect(x - size, y, size * 2 + 1, 1)
    .fillRect(x, y - size, 1, size * 2 + 1)
    .fillStyle(0xffffff)
    .fillRect(x, y, 1, 1);
}

// Server projectiles travel in a straight line. Sample backwards from the
// interpolated sprite, not the last packet, so fast volleys leave no gaps.
function drawTrail(
  g: Graphics,
  sprite: Phaser.GameObjects.Sprite,
  time: number,
) {
  const shot = sprite.getData("shot") as Projectile;
  const { spellId, direction: d } = shot;
  const [base, light] = trails[spellId] ?? trails.missile;
  const x = Math.round(sprite.x);
  const y = Math.round(sprite.y);
  const phase = time / 95;
  const orb = spellId === "voidOrb";
  const fire = spellId === "fireball";
  const blade = spellId === "dagger";
  const size = orb || fire ? 9 : 6;
  g.fillStyle(base, 0.23)
    .fillRect(x - size, y - size + 3, size * 2, size * 2 - 6)
    .fillRect(x - size + 3, y - size, size * 2 - 6, size * 2);
  const length = Math.min(
    30,
    shot.speed * 0.16,
    Math.hypot(x - shot.x, y - shot.y),
  );
  for (let i = 1; i < length; i += 2) {
    const fade = 1 - i / length;
    const wave = Math.sin(i * 0.55 - phase);
    const drift = blade ? 0 : fire ? wave * 2 : wave;
    const tx = Math.round(x - d.x * i - d.y * drift);
    const ty = Math.round(y - d.y * i + d.x * drift);
    const w = Math.ceil(fade * (blade ? 1 : fire ? 5 : 3));
    g.fillStyle(base, fade * 0.65).fillRect(tx - w, ty - w, w * 2, w * 2);
    g.fillStyle(light, fade).fillRect(tx, ty, 2, 2);
    if (blade && i > 5 && i < 21) {
      g.fillStyle(light, fade * 0.65).fillRect(
        tx - Math.round(d.y * 3),
        ty + Math.round(d.x * 3),
        2,
        1,
      );
    } else if (i % 8 === 5 && !blade) {
      const side = i % 16 === 5 ? 1 : -1;
      const sx = Math.round(tx - d.y * side * 4);
      const sy = Math.round(ty + d.x * side * 4);
      if (spellId === "starburst" || spellId === "frostFan")
        glint(g, sx, sy, light, 1);
      else if (spellId === "venom") {
        g.fillStyle(base, fade).fillRect(sx - 1, sy - 1, 3, 3);
        g.fillStyle(light).fillRect(sx, sy, 1, 1);
      } else g.fillStyle(light, 0.85).fillRect(sx, sy, fire ? 2 : 1, 2);
    }
  }
  if (orb || shot.critical) {
    for (let i = 0; i < 3; i++) {
      const angle = phase * 0.6 + (turn * i) / 3;
      glint(
        g,
        x + Math.round(Math.cos(angle) * (size + 1)),
        y + Math.round(Math.sin(angle) * (size + 1)),
        orb ? light : gold,
        1,
      );
    }
  }
}

function drawBurst(g: Graphics, b: Burst, progress: number) {
  const { x, y, kind, color } = b;
  const fade = 1 - progress;
  const spread = 1 - fade * fade;
  if (kind === "step") {
    g.fillStyle(color, fade * 0.55)
      .fillRect(x - 2, y - Math.round(progress * 3), 3, 2)
      .fillRect(x + 3, y + 1, 2, 1);
    return;
  }
  if (kind === "heal") {
    for (let i = -1; i <= 1; i++) {
      const cx = x + 10 * i;
      const cy = y + Math.round(7 - progress * 22) - (i === 0 ? 6 : 0);
      g.fillStyle(color, 1 - progress ** 3)
        .fillRect(cx - 3, cy - 1, 6, 2)
        .fillRect(cx - 1, cy - 3, 2, 6);
    }
    return;
  }
  const level = kind === "level";
  const big = kind === "critical" || level;
  const radius = (level ? 32 : big ? 21 : 14) * spread;
  if (big) g.lineStyle(1, color, fade).strokeCircle(x, y, radius);
  const count = level ? 16 : big ? 10 : 6;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * turn + b.start;
    const distance = radius * (i % 2 ? 0.72 : 1);
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const px = x + Math.round(distance * dx);
    const py = y + Math.round(distance * dy);
    if (level || kind === "loot") {
      glint(g, px, py, i % 2 ? ivory : color, Math.round(fade * 2));
    } else {
      const tail = Math.round(fade * (big ? 7 : 4));
      g.fillStyle(color, fade * 0.65).fillRect(
        px - Math.round(dx * tail),
        py - Math.round(dy * tail),
        2,
        2,
      );
      g.fillStyle(color, fade).fillRect(px - 1, py - 1, 3, 3);
      g.fillStyle(ivory, fade).fillRect(
        px + Math.round(dx * 2),
        py + Math.round(dy * 2),
        2,
        2,
      );
    }
  }
}

// Direction and strike timing come from the simulation, not local tween clocks.
function charge(g: Graphics, x: number, y: number, vector: Position) {
  const length = Math.hypot(vector.x, vector.y);
  if (!length) return;
  const dx = vector.x / length;
  const dy = vector.y / length;
  g.lineStyle(7, 0xfd3451, 0.32).lineBetween(x, y, x + vector.x, y + vector.y);
  for (let d = 14; d <= length; d += 14) {
    const tx = x + dx * d,
      ty = y + dy * d;
    g.lineStyle(1.6, 0xffcb74, 0.95);
    for (const side of [-4, 4])
      g.lineBetween(tx - dx * 5 + dy * side, ty - dy * 5 - dx * side, tx, ty);
  }
}

function warning(g: Graphics, strike: Strike) {
  const { progress, radius } = strike;
  for (const { x, y } of strike.centers) {
    if (progress >= 1) {
      const fade = Math.max(0, 1 - (progress - 1) * 5);
      g.fillStyle(0xff9543, 0.46 * fade).fillCircle(x, y, radius);
      g.lineStyle(5, ivory, fade).strokeCircle(x, y, radius - 2);
      continue;
    }
    g.fillStyle(0x750d32, 0.42).fillCircle(x, y, radius);
    g.fillStyle(0xff3146, 0.48).fillCircle(x, y, progress * radius);
    g.lineStyle(3, 0xe72040).strokeCircle(x, y, radius - 1.5);
    g.lineStyle(1, 0xffedb5).strokeCircle(x, y, radius);
    // Keep the warning visible outside the hero sprite and nameplate.
    for (let i = 0; i < 8; i++) {
      const angle = (turn * i) / 8;
      const dx = Math.cos(angle),
        dy = Math.sin(angle);
      const tx = x + dx * (radius + 2),
        ty = y + dy * (radius + 2);
      g.fillStyle(0xffdf8d).fillTriangle(
        tx,
        ty,
        tx + dx * 5 - dy * 3,
        ty + dy * 5 + dx * 3,
        tx + dx * 5 + dy * 3,
        ty + dy * 5 - dx * 3,
      );
    }
  }
}

// The HUD shows boss health. Keep the world marker small so it doesn't
// cover a nearby player's name or incoming damage.
function crown(g: Graphics, x: number, y: number) {
  g.fillStyle(ink).fillRect(x - 6, y - 2, 13, 6);
  g.fillStyle(gold).fillRect(x - 5, y, 11, 3);
  for (const dx of [-5, 0, 5])
    g.fillTriangle(x + dx - 2, y - 3, x + dx + 2, y - 3, x + dx, y + 2);
  g.fillStyle(0xd8444f).fillRect(x - 1, y, 3, 2);
}

export class ArenaFx {
  private ground: Graphics;
  private glints: Graphics;
  private shots: Graphics;
  private sparks: Graphics;
  private joystick: Graphics;
  private bursts: Burst[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private step?: Position;

  constructor(private scene: Phaser.Scene) {
    this.ground = scene.add.graphics().setDepth(-1.5);
    this.glints = scene.add.graphics().setDepth(-0.5);
    this.shots = scene.add.graphics().setDepth(1.5);
    this.sparks = scene.add.graphics().setDepth(4);
    this.joystick = scene.add.graphics().setDepth(12).setScrollFactor(0);
  }

  private burst(
    at: Position,
    kind: Burst["kind"],
    color: number,
    duration: number,
  ) {
    if (reducedMotion()) return;
    if (this.bursts.length >= 24) this.bursts.shift();
    this.bursts.push({
      x: Math.round(at.x),
      y: Math.round(at.y),
      start: this.scene.time.now,
      duration,
      kind,
      color,
    });
  }

  impact(at: Position, color: string, critical: boolean) {
    if (!this.scene.cameras.main.worldView.contains(at.x, at.y)) return;
    this.burst(
      at,
      critical ? "critical" : "hit",
      Number.parseInt(color.slice(1), 16),
      critical ? 300 : 210,
    );
  }

  rewards(player: Player, previous: Player) {
    const heal = Math.round(player.hp - previous.hp);
    const coins = player.gold - previous.gold;
    if (heal > 0) {
      this.burst(player, "heal", 0x72ff9a, 530);
      this.label(player, `+${heal} HP`, "#86ffaf", true, -28);
    }
    if (coins > 0) {
      this.burst(player, "loot", gold, 300);
      this.label(player, `+${coins} G`, "#ffdc69", false, -26);
    }
    if (player.experience > previous.experience)
      this.burst(player, "loot", loot.diamond, 280);
    // The upgrade is banked now, but only applied between waves.
    if (player.pendingLevels > previous.pendingLevels) {
      this.burst(player, "level", gold, 540);
      this.label(player, "UPGRADE READY", "#ffe585", true, -40);
    }
  }

  label(
    at: Position,
    message: string,
    color: string,
    strong: boolean,
    offset = -12,
  ) {
    const priority = offset < -12;
    if (!priority && !this.scene.cameras.main.worldView.contains(at.x, at.y))
      return;
    // Reserve the last four slots for hero feedback during dense volleys.
    let text = this.labels.find(
      (item, index) => !item.visible && (priority || index < 24),
    );
    if (!text) {
      if (this.labels.length >= (priority ? 28 : 24)) return;
      text = this.scene.add
        .text(0, 0, "", {
          fontFamily: '"Jersey 10", monospace',
          fontSize: "14px",
          resolution: 2,
          stroke: "#140d20",
          strokeThickness: 2,
        })
        .setDepth(10)
        .setOrigin(0.5);
      this.labels.push(text);
    }
    const still = reducedMotion();
    const scale = strong ? 1.15 : 0.9;
    let y = at.y + offset;
    // Stack simultaneous hits instead of drawing numbers on top of each other.
    for (const other of this.labels) {
      if (
        other.visible &&
        Math.abs(other.x - at.x) < 14 &&
        Math.abs(other.y - y) < 10
      )
        y = other.y - 11;
    }
    text
      .setText(message)
      .setColor(color)
      .setVisible(true)
      .setAlpha(1)
      .setPosition(at.x, y)
      .setScale(scale);
    this.scene.tweens.add({
      targets: text,
      y: text.y - (still ? 0 : strong ? 22 : 15),
      alpha: { from: 1, to: 0, delay: priority ? 420 : 180, duration: 230 },
      scale: { from: still ? scale : scale * 1.25, to: scale, duration: 105 },
      duration: priority ? 650 : 410,
      ease: "Sine.easeOut",
      onComplete: () => text.setVisible(false),
    });
  }

  draw(player: Phaser.GameObjects.Container | null, strike?: Strike) {
    const { cameras, children, time } = this.scene;
    const view = cameras.main.worldView;
    const still = reducedMotion();
    const ground = this.ground.clear();
    if (strike) warning(ground, strike);
    const glints = this.glints.clear();
    this.shots.clear();
    this.sparks.clear();
    let shadows = 0;
    let drops = 0;
    let trails = 0;
    for (const child of children.list) {
      const type = child.data?.values.type;
      if (type !== "enemy" && type !== "pickup" && type !== "projectile")
        continue;
      const sprite = child as Phaser.GameObjects.Sprite;
      if (!view.contains(sprite.x, sprite.y)) continue;
      const x = Math.round(sprite.x);
      const y = Math.round(sprite.y);
      const vector = sprite.data.values.chargeVector;
      if (vector) charge(ground, x, y, vector);
      if (sprite.data.values.boss) crown(this.sparks, x, y - 20);
      if (type === "enemy" && shadows++ < 180) {
        const s = sprite.scaleX;
        ground
          .fillStyle(ink, 0.48)
          .fillRect(x - 6 * s, y + 5 * s, 12 * s, 3 * s)
          .fillRect(x - 4 * s, y + 8 * s, 8 * s, s);
      } else if (type === "pickup" && drops++ < 90) {
        const tint = loot[sprite.texture.key];
        ground.fillStyle(ink, 0.6).fillRect(x - 5, y + 4, 10, 3);
        ground
          .fillStyle(tint, 0.16)
          .fillRect(x - 6, y - 4, 12, 9)
          .fillRect(x - 4, y - 6, 8, 13);
        const pulse = still ? 0 : Math.sin(time.now / 175 + x + y);
        if (pulse > 0.3 || still)
          glint(glints, x + 4, y - 5, ivory, pulse > 0.8 ? 2 : 1);
      } else if (type === "projectile" && !still && trails++ < 48) {
        drawTrail(this.shots, sprite, time.now);
      }
    }
    if (
      player &&
      !still &&
      (!this.step ||
        Math.hypot(player.x - this.step.x, player.y + 7 - this.step.y) > 10)
    ) {
      if (this.step) this.burst(this.step, "step", 0xffebb2, 220);
      this.step = { x: player.x, y: player.y + 7 };
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      const progress = (time.now - b.start) / b.duration;
      if (progress >= 1 || still) this.bursts.splice(i, 1);
      else drawBurst(b.kind === "step" ? ground : this.sparks, b, progress);
    }
  }

  stick(pointer: Phaser.Input.Pointer, dx: number, dy: number) {
    const g = this.joystick.clear();
    if (!pointer.isDown) return;
    const { width, height, zoom } = this.scene.cameras.main;
    // Scroll factor zero cancels scrolling but not camera zoom about its center.
    g.setScale(1 / zoom).setPosition(
      width / 2 + (pointer.downX - width / 2) / zoom,
      height / 2 + (pointer.downY - height / 2) / zoom,
    );
    const ratio = Math.min(1, 32 / Math.max(1, Math.hypot(dx, dy)));
    const x = Math.round(dx * ratio);
    const y = Math.round(dy * ratio);
    g.fillStyle(ink, 0.32)
      .fillCircle(0, 0, 38)
      .lineStyle(2, ivory, 0.55)
      .strokeCircle(0, 0, 38);
    g.fillStyle(ink, 0.8)
      .fillCircle(x, y, 15)
      .fillStyle(x || y ? gold : ivory, 0.88)
      .fillCircle(x, y, 12);
    glint(g, x, y, 0xffffff, 5);
  }
}
