// Numbers refer to the unmodified monster_XX sheets in the 7Soul sprites pack.
export const monsterSprites = {
  slime: 3,
  wasp: 5,
  frog: 9,
  mushroom: 35,
  flytrap: 36,
  treant: 58,
  zombie: 60,
  skeleton: 33,
  ghost: 34,
  spider: 1,
  reaper: 104,
  snail: 20,
  wisp: 71,
  iceVortex: 72,
  frozenGolem: 69,
  frostMage: 83,
  imp: 38,
  fireElemental: 61,
  tornado: 62,
  demon: 74,
  lavaBrute: 63,
  eye: 41,
  mimic: 67,
  darkKnight: 80,
  specter: 84,
  voidLord: 114,
};

export type Monster = keyof typeof monsterSprites;
export interface Stage {
  name: string;
  region: string;
  enemyTable: Partial<Record<Monster, number>>;
  spawnRate: number;
  boss?: Monster;
}

// Each regular monster has a live population cap. Bosses only spawn once.
function region(
  region: string,
  entries: [string, Stage["enemyTable"], number, Monster?][],
): Stage[] {
  return entries.map(([name, enemyTable, spawnRate, boss]) => ({
    name,
    region,
    enemyTable,
    spawnRate,
    boss,
  }));
}

export const stages: Stage[] = [
  ...region("Verdant Wilds", [
    ["Dewdrop Meadow", { slime: 18, wasp: 6 }, 0.9],
    ["Toadstool Trail", { mushroom: 12, frog: 8, slime: 8 }, 0.72],
    ["Briar Hollow", { flytrap: 10, wasp: 8, mushroom: 8 }, 0.64, "treant"],
  ]),
  ...region("Sunken Crypt", [
    ["Webbed Gate", { spider: 12, skeleton: 12 }, 0.58],
    ["Halls of Bone", { zombie: 12, skeleton: 12, ghost: 8 }, 0.5],
    ["Reaper's Rest", { ghost: 10, spider: 12, zombie: 12 }, 0.48, "reaper"],
  ]),
  ...region("Frostpeak", [
    ["Glacial Pass", { snail: 12, wisp: 16, ghost: 8 }, 0.45],
    ["Whiteout Ridge", { iceVortex: 10, frozenGolem: 12, wisp: 16 }, 0.4],
    [
      "Icebound Spire",
      { iceVortex: 14, snail: 12, frozenGolem: 14 },
      0.38,
      "frostMage",
    ],
  ]),
  ...region("Ember Rift", [
    ["Cinder Steps", { imp: 20, fireElemental: 20 }, 0.36],
    ["Ashfall Basin", { tornado: 12, demon: 14, imp: 16 }, 0.33],
    [
      "Molten Throne",
      { demon: 14, fireElemental: 16, tornado: 14 },
      0.31,
      "lavaBrute",
    ],
  ]),
  ...region("The Void", [
    ["Watcher's Wake", { eye: 20, mimic: 14, specter: 12 }, 0.29],
    ["Starless Keep", { darkKnight: 16, specter: 18, mimic: 14 }, 0.27],
    ["Eclipse End", { darkKnight: 14, eye: 18, specter: 18 }, 0.25, "voidLord"],
  ]),
];
