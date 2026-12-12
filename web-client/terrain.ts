import type Phaser from "phaser";
import {
  GAME_HEIGHT,
  GAME_WIDTH,
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
} from "../common/constants";

// Power-of-two repeat texture, wider than the camera at gameplay zoom.
const size = 512;
const regions = [
  {
    ground: [0x193e39, 0x1e493b, 0x24523d, 0x2a5b40, 0x336344],
    path: [0x444936, 0x515138, 0x59583f, 0x655f42, 0x706748],
    details: [0x123832, 0x1e4738, 0x39804c, 0x6da84f, 0xe9b452, 0xffe6a1],
  },
  {
    ground: [0x242131, 0x2b2838, 0x312f40, 0x383546, 0x403d4d],
    path: [0x212433, 0x252b39, 0x2c3240, 0x313947, 0x36434d],
    details: [0x1d192b, 0x302a3f, 0x514c5f, 0x6d6470, 0x458481, 0x74c9a8],
  },
  {
    ground: [0x234568, 0x2c5374, 0x356081, 0x416d8a, 0x487792],
    path: [0x345268, 0x426683, 0x577d98, 0x638da5, 0x779eb4],
    details: [0x25445d, 0x365679, 0x518aaf, 0x7ab8cd, 0xa2e1ec, 0xd8fdf6],
  },
  {
    ground: [0x2b1c2a, 0x34212d, 0x3e2732, 0x482d35, 0x563338],
    path: [0x431d29, 0x622435, 0x913132, 0xb74632, 0xe87536],
    details: [0x231621, 0x35212b, 0x593439, 0x77433d, 0xc2462e, 0xf08340],
  },
  {
    ground: [0x15152b, 0x1b1935, 0x201e41, 0x29234f, 0x332758],
    path: [0x2c214c, 0x352455, 0x412861, 0x512d70, 0x673785],
    details: [0x1a162e, 0x302457, 0x523779, 0x7a53a1, 0x9477dd, 0xe494eb],
  },
];

type Random = () => number;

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

const grass = ["...3..", "2..2.3", ".2122.", ".0110."];
const fern = ["..32...3.", "3..23.21.", "23.12.1.3", ".2111222.", "..01110.."];
const bloom = [".5.", "545", ".4.", "321", ".10"];
const pebble = [".33.", "3221", "0110"];
const shard = ["..5..", ".542.", ".432.", ".432.", "32231", ".110."];
const star = ["..3..", "..4..", "34543", "..4..", "..3.."];
const cap = ["..333..", ".34424.", "2422422", "1111111", "..32...", "..110.."];
const skull = [
  "..333..",
  ".33222.",
  "3322222",
  "3002002",
  "2002001",
  ".22121.",
  "..121..",
  "..000..",
];
const bone = ["32....32", "23333322", "2.1111.2"];
const crack = [
  "..02...",
  ".02....",
  "02.....",
  "002....",
  "..02...",
  ".002...",
  ".02....",
];
const rune = [
  "...3...",
  "..242..",
  ".2.4.2.",
  "2..4..2",
  ".2.4.2.",
  "..242..",
  "...3...",
];
const lavender = [0x162f30, 0x223b34, 0x367142, 0x79a555, 0x9b79ca, 0xd0aff0];

function paint(
  texture: Phaser.Textures.CanvasTexture,
  wave: number,
  region: number,
) {
  const { ground, path, details } = regions[region];
  const image = texture.imageData;
  let seed = 731 + wave;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  function dot(x: number, y: number, rgb: number) {
    const i = (((y + size) % size) * size + ((x + size) % size)) * 4;
    image.data[i] = rgb >> 16;
    image.data[i + 1] = (rgb >> 8) & 255;
    image.data[i + 2] = rgb & 255;
    image.data[i + 3] = 255;
  }
  function stamp(x: number, y: number, rows: string[], palette = details) {
    const flip = random() < 0.5;
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        if (row[i] !== ".")
          dot(x + (flip ? -i : i), y + j, palette[Number(row[i])]);
      }
    });
  }

  const contour = noise(random, 128);
  const patches = noise(random, 32);
  const grain = noise(random, 4);
  // Split some of the crypt flagstones into smaller, weathered stones.
  const stones = Float32Array.from({ length: 16 * 16 }, () => random() - 0.5);
  const pathWidth =
    [0.062, 0.08, 0.1, 0.022, 0.09][region] * [1, 1.45, 0.8][wave % 3];
  const onPath = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const field = contour(x, y);
      const patch = patches(x, y);
      const rough = grain(x, y) + 0.17 * (random() - 0.5);
      const distance = Math.abs(field + 0.32 * patch + 0.07 * rough);
      const trail = distance < pathWidth;
      const palette = trail ? path : ground;
      let shade = 2.5 + 2 * field + 2.8 * patch + 1.5 * rough;
      let edge: number | undefined;
      if (region === 1) {
        const slab = stones[16 * Math.floor(y / 32) + Math.floor(x / 32)];
        const row = y % (slab > 0.2 ? 16 : 32);
        const col = x % (slab < -0.22 ? 16 : 32);
        shade += 1.75 * slab;
        if (row === 0 || col === 0 || (row === 1 && col === 1))
          edge = details[0];
        else if ((row === 1 || col === 1) && rough > -0.08) edge = details[2];
      } else if (trail && region === 3) {
        shade = 5 * (1 - distance / pathWidth);
      }
      dot(x, y, edge ?? palette[Math.max(0, Math.min(4, Math.floor(shade)))]);
      if (trail) onPath[y * size + x] = 1;
    }
  }

  for (let n = 0; n < 1350; n++) {
    const x = Math.floor(random() * size);
    const y = Math.floor(random() * size);
    const chance = random();
    const trail = onPath[y * size + x];
    if (region === 0 && !trail) {
      if (wave === 1 && chance < 0.03) {
        stamp(x, y, cap, lavender);
      } else if (chance < 0.06) {
        const petals = random() < 0.5 ? details : lavender;
        stamp(x, y, bloom, petals);
        stamp(x + 5, y + 3, bloom, petals);
        stamp(x - 4, y + 5, grass);
      } else {
        stamp(x, y, chance < (wave === 2 ? 0.5 : 0.16) ? fern : grass);
      }
    } else if (region === 4) {
      if (chance < 0.03) stamp(x, y, star);
      else dot(x, y, details[chance < 0.2 ? 3 : 2]);
    } else if (chance < 0.06 && region === 1) {
      if (chance < 0.013) {
        stamp(x, y, skull);
        stamp(x - 5, y + 8, bone);
      } else if (chance < 0.03) {
        stamp(x, y, rune);
      } else stamp(x, y, crack);
    } else if (chance < 0.04 && region === 2) {
      stamp(x, y, trail ? star : shard);
    } else if (chance < 0.035 && region === 3) {
      stamp(x, y, crack);
    } else if (chance < 0.1) {
      stamp(x, y, pebble);
    } else {
      const color = details[chance < 0.15 ? 4 : chance < 0.5 ? 2 : 1];
      dot(x, y, color);
      if (chance > 0.6) dot(x + 1, y, color);
    }
  }
  texture.context.putImageData(image, 0, 0);
  texture.refresh();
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
  background.once("destroy", () => scene.textures.remove(key));

  const border = scene.add.graphics().setDepth(-2);
  for (const width of [24, 16, 8]) {
    border
      .lineStyle(width * 2, 0x070817, 0.2)
      .strokeRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  }
  border
    .lineStyle(2, regions[region].details[4], 0.7)
    .strokeRect(3, 3, GAME_WIDTH - 6, GAME_HEIGHT - 6);
  return background;
}
