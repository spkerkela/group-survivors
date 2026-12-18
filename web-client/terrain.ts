import type Phaser from "phaser";
import {
  GAME_HEIGHT,
  GAME_WIDTH,
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
} from "../common/constants";

import {
  cluster,
  crack,
  landmarks,
  meadowFence,
  pebble,
  type Random,
  regions,
  type Stamp,
  star,
} from "./terrainArt";

// A repeating map, with the opening camera centred on (0, 0) in art space.
const size = 512;
const originX = (GAME_WIDTH + SCREEN_WIDTH) / 2;
const originY = (GAME_HEIGHT + SCREEN_HEIGHT) / 2;

function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
}

// Interpolate a grid that wraps on both axes to keep paths and shadows seamless.
function noise(random: Random, step: number) {
  const count = size / step;
  const grid = Float32Array.from(
    { length: count * count },
    () => random() - 0.5,
  );
  return (x: number, y: number) => {
    const col = Math.floor(x / step);
    const next = (col + 1) % count;
    const row = Math.floor(y / step);
    const u = (x % step) / step;
    const v = (y % step) / step;
    const a = row * count;
    const b = ((row + 1) % count) * count;
    return (
      (grid[a + col] * (1 - u) + grid[a + next] * u) * (1 - v) +
      (grid[b + col] * (1 - u) + grid[b + next] * u) * v
    );
  };
}

function painter(
  texture: Phaser.Textures.CanvasTexture,
  region: number,
  offsetX = 0,
  offsetY = 0,
) {
  const { imageData, width, height } = texture;
  // Both canvases are power-of-two, so even negative coordinates wrap.
  const index = (x: number, y: number) =>
    (((y + offsetY) & (height - 1)) * width + ((x + offsetX) & (width - 1))) *
    4;
  function dot(x: number, y: number, rgb: number) {
    const i = index(x, y);
    imageData.data[i] = rgb >> 16;
    imageData.data[i + 1] = (rgb >> 8) & 255;
    imageData.data[i + 2] = rgb & 255;
    imageData.data[i + 3] = 255;
  }
  function tint(x: number, y: number, rgb: number, amount: number) {
    const i = index(x, y);
    const { data } = imageData;
    data[i] += ((rgb >> 16) - data[i]) * amount;
    data[i + 1] += (((rgb >> 8) & 255) - data[i + 1]) * amount;
    data[i + 2] += ((rgb & 255) - data[i + 2]) * amount;
  }
  const stamp: Stamp = (
    x,
    y,
    rows,
    palette = regions[region].details,
    flip = false,
  ) => {
    const centre = Math.floor(Math.max(...rows.map((row) => row.length)) / 2);
    if (centre >= 3 && rows.length >= 4 && rows !== crack) {
      for (let j = -2; j <= 2; j++) {
        const radius = centre + 2 - j * j;
        for (let i = -radius; i <= radius; i++)
          tint(x + i + 1, y + j, 0x050c20, 0.26);
      }
    }
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        if (row[i] !== ".")
          dot(
            x + (flip ? centre - i : i - centre),
            y + j + 1 - rows.length,
            palette[Number(row[i])],
          );
      }
    });
  };
  function glow(x: number, y: number, radius: number, color: number) {
    for (let j = -radius; j <= radius; j++) {
      for (let i = -radius; i <= radius; i++) {
        const strength = 1 - (i * i + j * j) / (radius * radius);
        if (strength > 0) tint(x + i, y + j, color, 0.22 * strength * strength);
      }
    }
  }
  function finish() {
    texture.context.putImageData(imageData, 0, 0);
    texture.refresh();
  }
  return { dot, stamp, tint, glow, finish };
}

function paint(
  texture: Phaser.Textures.CanvasTexture,
  wave: number,
  region: number,
) {
  const { ground, path, details, stone } = regions[region];
  const { dot, stamp, tint, glow, finish } = painter(
    texture,
    region,
    originX,
    originY,
  );
  const random = seededRandom(731 + wave);
  const contour = noise(random, 128);
  const patches = noise(random, 32);
  const grain = noise(random, 4);
  const stones = Float32Array.from({ length: 16 * 16 }, () => random() - 0.5);
  const onPath = new Uint8Array(size * size);
  const pathWidth =
    [25, 0.08, 0.1, 0.022, 0.09][region] * [1, 1.4, 0.8][wave % 3];
  for (let y = 0; y < size; y++) {
    const angle = (y * 2 * Math.PI) / size + wave * 2;
    const bend = 12 - 79 * Math.sin(angle) + 19 * Math.sin(angle * 3 + 0.7);
    for (let x = 0; x < size; x++) {
      const field = contour(x, y);
      const patch = patches(x, y);
      const rough = grain(x, y) + 0.16 * (random() - 0.5);
      const distance = Math.abs(field + 0.32 * patch + 0.07 * rough);
      let depth = 1 - distance / pathWidth;
      let shade = 3 + 3 * field + 3.2 * patch + 1.65 * rough;
      let edge: number | undefined;
      if (region === 0) {
        // A winding trail, worn through to umber in the centre and breaking
        // up into islands of moss and exposed grit on the shoulders.
        const road = Math.abs(((x - bend + size * 1.5) % size) - size / 2);
        depth = 1 - (road + 26 * patch + 15 * rough) / pathWidth;
        if (depth > 0) shade = 1.4 + 2.5 * depth - 1.8 * patch - 1.4 * rough;
        else shade += Math.max(-1, depth) * 0.4 + 0.5;
      } else if (region === 1) {
        const slab = stones[16 * Math.floor(y / 32) + Math.floor(x / 32)];
        const row = y % (slab > 0.2 ? 16 : 32);
        const col = x % (slab < -0.22 ? 16 : 32);
        shade += 1.75 * slab;
        if (row === 0 || col === 0 || (row === 1 && col === 1))
          edge = details[0];
        else if ((row === 1 || col === 1) && rough > -0.08) edge = details[2];
      } else if (region === 3 && depth > 0) shade = 5.7 * depth;
      const palette = depth > 0 ? path : ground;
      dot(x, y, edge ?? palette[Math.max(0, Math.min(5, Math.floor(shade)))]);
      if (region === 3 && depth <= 0 && depth > -2)
        tint(x, y, 0xf04425, 0.19 * (1 + depth / 2));
      if (depth > 0) onPath[y * size + x] = 1;
    }
  }

  const position = () => Math.floor(random() * size);
  for (let n = 0; n < 1800; n++) {
    const x = position();
    const y = position();
    const chance = random();
    if (region === 0 && !onPath[y * size + x]) {
      if (chance < 0.18)
        stamp(x, y, ["..3..", "2.2.2", ".111."], details, random() < 0.5);
      else {
        const tone = ground[chance < 0.5 ? 1 : 4];
        dot(x, y, tone);
        dot(x + 1, y, tone);
        if (chance > 0.7) dot(x + 2, y - 1, tone);
      }
    } else if (region === 0) {
      if (chance < 0.1)
        stamp(x, y, ["..5544..", ".544443.", "43333332", ".222211."], path);
      else if (chance < 0.33) stamp(x, y, pebble, path);
      else {
        dot(x, y, path[1]);
        dot(x + 1, y, path[1]);
        dot(x, y + 1, path[5]);
      }
    } else if (chance < 0.035 && region !== 4)
      stamp(x, y, crack, details, random() < 0.5);
    else if (chance < 0.09 && region !== 4) stamp(x, y, pebble);
    else {
      const color = details[chance < 0.15 ? 4 : chance < 0.5 ? 2 : 1];
      dot(x, y, color);
      if (chance > 0.6) dot(x + 1, y, color);
    }
  }

  // Faded star charts crossing the nebulae.
  if (region === 4) {
    for (let chart = 0; chart < 12; chart++) {
      let x = position();
      let y = position();
      for (let i = 0; i < 5; i++) {
        const dx = Math.floor(12 + random() * 14);
        const dy = Math.round(random() * 30) - 15;
        for (let j = 0; j < dx; j++)
          tint(x + j, y + Math.round((dy * j) / dx), details[4], 0.27);
        glow(x, y, 9, details[4]);
        stamp(x, y + 2, star);
        x += dx;
        y += dy;
      }
      dot(x, y, details[4]);
    }
  }

  // Jittered beds, not uniform confetti. Keep the hero's arrival space clear.
  const spacing = region === 0 ? 32 : 48;
  for (let j = 0; j < size; j += spacing) {
    for (let i = 0; i < size; i += spacing) {
      const x = (i + Math.floor(random() * spacing)) % size;
      const y = (j + Math.floor(random() * spacing)) % size;
      if (
        onPath[y * size + x] ||
        (Math.min(x, size - x) < 30 && Math.min(y, size - y) < 24)
      )
        continue;
      cluster(stamp, random, wave, region, x, y);
    }
  }
  for (const [x, y] of [
    [-156, -71],
    [167, 95],
    [-212, 219],
    [84, -191],
  ]) {
    stamp(x, y, landmarks[region], stone);
    glow(x, y - 11, 18, details[region === 3 ? 4 : 5]);
    cluster(stamp, random, wave, region, x - 10, y + 4);
    cluster(stamp, random, wave, region, x + 12, y + 6);
  }
  if (region === 0) {
    meadowFence(stamp, -153, 85);
    meadowFence(stamp, 140, -93);
    // Broken, angled shafts of sunlight. Paint them once, over the flowers
    // as well as the ground, leaving the actor layer free of overlays.
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const stripe = (2 * x + y + 60) % size;
        const light =
          stripe < 46
            ? 0.12
            : stripe < 59 || (stripe > 82 && stripe < 94)
              ? 0.06
              : 0;
        if (light) tint(x, y, 0xffe989, light * (0.55 + patches(x, y)));
      }
    }
  }
  finish();
}

function arenaBorder(
  scene: Phaser.Scene,
  key: string,
  wave: number,
  region: number,
) {
  const { stone, details } = regions[region];
  const border = scene.add.graphics().setDepth(-2);
  for (const width of [24, 16, 8]) {
    border
      .lineStyle(width * 2, 0x070817, 0.2)
      .strokeRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  }
  border
    .lineStyle(2, details[4], 0.7)
    .strokeRect(3, 3, GAME_WIDTH - 6, GAME_HEIGHT - 6);
  const { stamp, glow, finish } = painter(
    scene.textures.createCanvas(key, 64, 64),
    region,
  );
  const random = seededRandom(153 + wave);
  stamp(32, 40, landmarks[region], stone);
  glow(32, 29, 14, details[5]);
  cluster(stamp, random, wave, region, 19, 44);
  cluster(stamp, random, wave, region, 45, 44);
  finish();
  const marker = (x: number, y: number) =>
    scene.add
      .image(x, y, key)
      .setDepth(-2)
      .setFlipX(random() < 0.5);
  for (let x = 100; x < GAME_WIDTH; x += 200) {
    marker(x, 14);
    marker(x, GAME_HEIGHT - 18);
  }
  for (let y = 100; y < GAME_HEIGHT; y += 200) {
    marker(20, y);
    marker(GAME_WIDTH - 20, y);
  }
}

function weather(
  scene: Phaser.Scene,
  background: Phaser.GameObjects.TileSprite,
  region: number,
  wave: number,
) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const random = seededRandom(105 + wave);
  const motes = Array.from(
    { length: [72, 50, wave === 7 ? 220 : 130, 100, 68][region] },
    () => ({
      x: random() * SCREEN_WIDTH,
      y: random() * SCREEN_HEIGHT,
      speed: random() + 0.5,
      phase: random() * Math.PI * 2,
    }),
  );
  const light = scene.add.graphics().setDepth(-2.5);
  const color = regions[region].details[5];
  const drift = [-4, -5, 23, -15, -2][region];
  let last = -Infinity;
  function update(time: number) {
    if (time - last < 70) return;
    last = time;
    light.clear();
    if (reducedMotion.matches) return;
    const left = Math.round(background.x - SCREEN_WIDTH / 2);
    const top = Math.round(background.y - SCREEN_HEIGHT / 2);
    for (const mote of motes) {
      const t = time * 0.001 * mote.speed;
      const pulse = (1 + Math.sin(t * 2 + mote.phase)) * 0.5;
      const u =
        mote.x + 5 * Math.sin(t + mote.phase) + t * (region === 2 ? 14 : 2);
      const v = mote.y + t * drift;
      // Wrap in world space, just outside the fitted camera, even at arena edges.
      const x = Math.floor(
        u - SCREEN_WIDTH * Math.floor((u - left) / SCREEN_WIDTH),
      );
      const y = Math.floor(
        v - SCREEN_HEIGHT * Math.floor((v - top) / SCREEN_HEIGHT),
      );
      if (region !== 2 && pulse > 0.5)
        light.fillStyle(color, 0.07 * pulse).fillRect(x - 1, y - 1, 3, 3);
      light
        .fillStyle(color, 0.72 * pulse)
        .fillRect(x, y, 1, region === 2 && mote.speed > 1 ? 2 : 1);
    }
  }
  scene.events.on("postupdate", update);
  background.once("destroy", () => scene.events.off("postupdate", update));
}

export function createTerrain(
  scene: Phaser.Scene,
  wave: number,
): Phaser.GameObjects.TileSprite {
  const region = Math.min(regions.length - 1, Math.floor(wave / 3));
  const key = `terrain-${wave}`;
  paint(scene.textures.createCanvas(key, size, size), wave, region);
  const background = scene.add
    .tileSprite(
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2,
      SCREEN_WIDTH,
      SCREEN_HEIGHT,
      key,
    )
    .setTilePosition(GAME_WIDTH / 2, GAME_HEIGHT / 2)
    .setName("background")
    .setDepth(-3);
  arenaBorder(scene, `${key}-border`, wave, region);
  weather(scene, background, region, wave);
  background.once("destroy", () => {
    scene.textures.remove(key);
    scene.textures.remove(`${key}-border`);
  });
  return background;
}
