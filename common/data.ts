import type { Monster } from "./campaign";
import type { PowerUp } from "./types";

export const STARTING_WEAPONS = ["missile", "damageAura", "dagger"];
export const MAX_ACTIVE_SPELLS = 5;

export interface EnemyData {
  hp: number;
  speed: number;
  damageType: string;
  damageMin: number;
  damageMax: number;
  dropTable: string[];
  movement?: "chase" | "leap" | "weave" | "charge";
}

export type EnemyDB = { [key: string]: EnemyData };
function monster(
  hp: number,
  speed: number,
  damageMin: number,
  damageType: string,
  movement: EnemyData["movement"] = "chase",
): EnemyData {
  return {
    hp,
    speed,
    movement,
    damageType,
    damageMin,
    damageMax: damageMin + Math.ceil(damageMin / 2) + 1,
    dropTable: ["exp", "exp", "exp", "exp", "gold", "hp"],
  };
}

export const enemyDB: EnemyDB = {
  slime: monster(9, 33, 2, "poison"),
  wasp: monster(6, 55, 2, "poison", "weave"),
  frog: monster(18, 54, 4, "physical", "leap"),
  mushroom: monster(21, 34, 3, "poison"),
  flytrap: monster(34, 42, 5, "poison", "leap"),
  treant: monster(540, 42, 12, "physical", "charge"),

  zombie: monster(75, 38, 7, "poison"),
  skeleton: monster(48, 54, 6, "physical"),
  ghost: monster(40, 62, 6, "cold", "weave"),
  spider: monster(26, 63, 5, "poison", "leap"),
  reaper: monster(1900, 62, 16, "cold", "charge"),

  snail: monster(140, 38, 10, "cold"),
  wisp: monster(55, 77, 7, "cold", "weave"),
  iceVortex: monster(125, 68, 9, "cold", "charge"),
  frozenGolem: monster(190, 53, 12, "physical"),
  frostMage: monster(2800, 78, 20, "cold", "weave"),

  imp: monster(100, 79, 10, "fire", "leap"),
  fireElemental: monster(160, 64, 10, "fire"),
  tornado: monster(132, 85, 10, "fire", "weave"),
  demon: monster(350, 68, 13, "fire", "charge"),
  lavaBrute: monster(6500, 68, 24, "fire", "charge"),

  eye: monster(175, 88, 12, "poison", "weave"),
  mimic: monster(250, 69, 14, "physical", "leap"),
  darkKnight: monster(540, 72, 16, "physical", "charge"),
  specter: monster(200, 94, 13, "cold"),
  voidLord: monster(10000, 87, 30, "cold", "charge"),

  // Still available to games with a custom spawn table.
  bat: { ...monster(20, 60, 1, "poison"), damageMax: 5, dropTable: ["exp"] },
} satisfies Record<Monster | "bat", EnemyData>;

export interface SpellData {
  id: string;
  name: string;
  description: string;
  damageType: string;
  baseDamage: number;
  critMultiplier: number;
  critChance: number;
  range: number;
  rangeMultiplier: number;
  cooldown: number;
  cooldownMultiplier: number;
  type: string;
  lifetime: number;
  speed: number;
  maxPierceCount: number;
  multiCastCooldown: number;
}

export function auraRadius(
  spell: SpellData,
  playerLevel: number,
  powerUps: PowerUp[] = [],
): number {
  const rangeBonus = powerUps
    .filter((powerUp) => powerUp.type === "range")
    .reduce((sum, powerUp) => sum + powerUp.value, 0);
  return (
    spell.range * spell.rangeMultiplier * (1 + rangeBonus) + 0.01 * playerLevel
  );
}

export type SpellDB = { [key: string]: SpellData };

const volley = {
  type: "projectile-target",
  critChance: 0.1,
  critMultiplier: 1.5,
  range: 200,
  rangeMultiplier: 1,
  cooldownMultiplier: 1,
  multiCastCooldown: 0.15,
  maxPierceCount: 1,
  lifetime: 1,
};

export const spellDB: SpellDB = {
  damageAura: {
    id: "damageAura",
    name: "Fiery Aura",
    description: "Deals damage to enemies in a radius around you",
    damageType: "fire",
    baseDamage: 3,
    critMultiplier: 1.5,
    critChance: 0.5,
    range: 40,
    rangeMultiplier: 1,
    cooldown: 0.3,
    cooldownMultiplier: 1,
    type: "aura",
    lifetime: 0,
    speed: 0,
    maxPierceCount: 0,
    multiCastCooldown: 0.1,
  },
  missile: {
    id: "missile",
    name: "Seeking Missile",
    description: "Deals damage to a single target, aims at nearest enemy",
    damageType: "cold",
    baseDamage: 20,
    critMultiplier: 2.0,
    critChance: 0.1,
    range: 100,
    rangeMultiplier: 1,
    cooldown: 2,
    cooldownMultiplier: 1,
    type: "projectile-target",
    lifetime: 3,
    speed: 150,
    maxPierceCount: 1,
    multiCastCooldown: 0.1,
  },
  dagger: {
    id: "dagger",
    name: "Throwing Dagger",
    description: "Fast, low damage projectile",
    damageType: "physical",
    baseDamage: 10,
    critMultiplier: 3.0,
    critChance: 0.25,
    range: 200,
    rangeMultiplier: 1,
    cooldown: 0.5,
    cooldownMultiplier: 1,
    type: "projectile-target",
    lifetime: 1,
    speed: 350,
    maxPierceCount: 1,
    multiCastCooldown: 0.1,
  },
  voidOrb: {
    id: "voidOrb",
    name: "Void Orb",
    description: "Slow moving orb that pierces everything",
    damageType: "poison",
    baseDamage: 40,
    critMultiplier: 1.5,
    critChance: 0.05,
    range: 300,
    rangeMultiplier: 1,
    cooldown: 4,
    cooldownMultiplier: 1,
    type: "projectile-target",
    lifetime: 5,
    speed: 60,
    maxPierceCount: 999,
    multiCastCooldown: 0.1,
  },
  fireball: {
    id: "fireball",
    name: "Fireball",
    description: "High damage fire projectile",
    damageType: "fire",
    baseDamage: 50,
    critMultiplier: 2.0,
    critChance: 0.1,
    range: 250,
    rangeMultiplier: 1,
    cooldown: 1.5,
    cooldownMultiplier: 1,
    type: "projectile-target",
    lifetime: 2,
    speed: 180,
    maxPierceCount: 2,
    multiCastCooldown: 0.1,
  },
  frostFan: {
    ...volley,
    id: "frostFan",
    name: "Frost Fan",
    description: "Spreads three ice shards toward the nearest enemy.",
    damageType: "cold",
    baseDamage: 14,
    cooldown: 1.6,
    speed: 245,
  },
  starburst: {
    ...volley,
    id: "starburst",
    name: "Starburst",
    description: "Sends eight stars outward in a ring.",
    damageType: "light",
    baseDamage: 19,
    cooldown: 3.2,
    speed: 165,
  },
  venom: {
    ...volley,
    id: "venom",
    name: "Venom Volley",
    description: "Fires poison at up to three nearby targets.",
    damageType: "poison",
    baseDamage: 20,
    cooldown: 2.4,
    speed: 195,
  },
};

export interface PickUpData {
  name: string;
  type: string;
  value: number;
  visual: string;
}

export type PickUpDB = { [key: string]: PickUpData };
export const pickUpDB: PickUpDB = {
  exp: {
    name: "Experience",
    type: "exp",
    value: 100,
    visual: "diamond",
  },
  hp: {
    name: "Health Potion",
    type: "hp",
    value: 25,
    visual: "heart",
  },
  gold: {
    name: "Gold",
    type: "gold",
    value: 2,
    visual: "gold",
  },
};
