import { monsterSprites } from "../common/campaign";

export const assets = [
  {
    id: "venom",
    url: new URL("assets/theme/skill_028.png", import.meta.url).href,
  },
  {
    id: "frostFan",
    url: new URL("assets/theme/skill_alt_051.png", import.meta.url).href,
  },
  {
    id: "starburst",
    url: new URL("assets/theme/skill_125.png", import.meta.url).href,
  },
  { id: "grave", url: new URL("assets/tombstone.png", import.meta.url).href },
  { id: "rock", url: new URL("assets/rock.png", import.meta.url).href },
  {
    id: "white-pixel",
    url: new URL("assets/white_pixel.png", import.meta.url).href,
  },
  {
    id: "diamond",
    url: new URL("assets/theme/material_008.png", import.meta.url).href,
  },
  {
    id: "heart",
    url: new URL("assets/theme/potion_001.png", import.meta.url).href,
  },
  {
    id: "gold",
    url: new URL("assets/theme/material_075.png", import.meta.url).href,
  },
  {
    id: "missile",
    url: new URL("assets/theme/skill_079.png", import.meta.url).href,
  },
  {
    id: "dagger",
    url: new URL("assets/theme/weapon_dagger_22.png", import.meta.url).href,
  },
  {
    id: "voidOrb",
    url: new URL("assets/theme/skill_046.png", import.meta.url).href,
  },
  {
    id: "fireball",
    url: new URL("assets/theme/skill_001.png", import.meta.url).href,
  },
];

// Parcel resolves static URLs at build time. Keep sprite IDs tied to the roster.
const monsters: Record<number, string> = {
  1: new URL("assets/7soul/monsters/monster_01.png", import.meta.url).href,
  3: new URL("assets/7soul/monsters/monster_03.png", import.meta.url).href,
  5: new URL("assets/7soul/monsters/monster_05.png", import.meta.url).href,
  9: new URL("assets/7soul/monsters/monster_09.png", import.meta.url).href,
  104: new URL("assets/7soul/monsters/monster_104.png", import.meta.url).href,
  114: new URL("assets/7soul/monsters/monster_114.png", import.meta.url).href,
  20: new URL("assets/7soul/monsters/monster_20.png", import.meta.url).href,
  33: new URL("assets/7soul/monsters/monster_33.png", import.meta.url).href,
  34: new URL("assets/7soul/monsters/monster_34.png", import.meta.url).href,
  35: new URL("assets/7soul/monsters/monster_35.png", import.meta.url).href,
  36: new URL("assets/7soul/monsters/monster_36.png", import.meta.url).href,
  38: new URL("assets/7soul/monsters/monster_38.png", import.meta.url).href,
  41: new URL("assets/7soul/monsters/monster_41.png", import.meta.url).href,
  58: new URL("assets/7soul/monsters/monster_58.png", import.meta.url).href,
  60: new URL("assets/7soul/monsters/monster_60.png", import.meta.url).href,
  61: new URL("assets/7soul/monsters/monster_61.png", import.meta.url).href,
  62: new URL("assets/7soul/monsters/monster_62.png", import.meta.url).href,
  63: new URL("assets/7soul/monsters/monster_63.png", import.meta.url).href,
  67: new URL("assets/7soul/monsters/monster_67.png", import.meta.url).href,
  69: new URL("assets/7soul/monsters/monster_69.png", import.meta.url).href,
  71: new URL("assets/7soul/monsters/monster_71.png", import.meta.url).href,
  72: new URL("assets/7soul/monsters/monster_72.png", import.meta.url).href,
  74: new URL("assets/7soul/monsters/monster_74.png", import.meta.url).href,
  80: new URL("assets/7soul/monsters/monster_80.png", import.meta.url).href,
  83: new URL("assets/7soul/monsters/monster_83.png", import.meta.url).href,
  84: new URL("assets/7soul/monsters/monster_84.png", import.meta.url).href,
};

export const spriteSheets = [
  ...Object.entries(monsterSprites).map(([id, number]) => ({
    id,
    url: monsters[number],
    frames: 2,
  })),
  {
    id: "bat",
    url: new URL("assets/bee_anim.png", import.meta.url).href,
    frames: 2,
  },
  {
    id: "player",
    url: new URL("assets/7soul/front/wizard1.png", import.meta.url).href,
    frames: 4,
  },
  {
    id: "player-side",
    url: new URL("assets/7soul/side/wizard1.png", import.meta.url).href,
    frames: 4,
  },
  {
    id: "player-back",
    url: new URL("assets/7soul/back/full_21.png", import.meta.url).href,
    frames: 4,
  },
  {
    id: "knight",
    url: new URL("assets/7soul/front/knight3.png", import.meta.url).href,
    frames: 4,
  },
  {
    id: "knight-side",
    url: new URL("assets/7soul/side/knight2.png", import.meta.url).href,
    frames: 4,
  },
  {
    id: "knight-back",
    url: new URL("assets/7soul/back/full_14.png", import.meta.url).href,
    frames: 4,
  },
  {
    id: "rogue",
    url: new URL("assets/7soul/front/rogue3.png", import.meta.url).href,
    frames: 4,
  },
  {
    id: "rogue-side",
    url: new URL("assets/7soul/side/rogue2.png", import.meta.url).href,
    frames: 4,
  },
  {
    id: "rogue-back",
    url: new URL("assets/7soul/back/full_48.png", import.meta.url).href,
    frames: 4,
  },
];

export const sounds = [
  { id: "hit", url: new URL("assets/hitHurt.wav", import.meta.url).href },
  { id: "pickup", url: new URL("assets/pickupCoin.wav", import.meta.url).href },
];
