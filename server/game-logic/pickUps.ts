import { PLAYER_SIZE } from "../../common/constants";
import { pickUpDB } from "../../common/data";
import { distance } from "../../common/math";
import { experienceRequiredForLevel } from "../../common/shared";
import type {
  LevelEvent,
  PickUp,
  PickUpEvent,
  Player,
} from "../../common/types";

import { hasMomentum } from "./player";

const PULL_RADIUS = 24;
const RUNNING_PULL_RADIUS = 48;
const PULL_SPEED = 180;
const SHARED_XP_RADIUS = 80;

// Instead of leveling up immediately, increment pendingLevels
export function checkPlayerExperience(player: Player): boolean {
  const nextLevel = player.level + player.pendingLevels + 1;
  if (player.experience >= experienceRequiredForLevel(nextLevel)) {
    player.pendingLevels = player.pendingLevels + 1;
    return true;
  }
  return false;
}

function collect(pickUp: PickUp, collector: Player, players: Player[]) {
  const { value } = pickUpDB[pickUp.type];
  switch (pickUp.type) {
    case "exp":
      // Staying close lets teammates cover the player sweeping up gems.
      for (const player of players) {
        if (!player.alive || distance(player, collector) > SHARED_XP_RADIUS)
          continue;
        player.experience += value;
        checkPlayerExperience(player);
      }
      break;
    case "hp":
      collector.hp = Math.min(collector.hp + value, collector.maxHp);
      break;
    case "gold":
      collector.gold += value;
      break;
  }
}

export function updatePickUps(
  pickUps: PickUp[],
  players: Player[],
  deltaTime: number,
) {
  const pickUpEvents: PickUpEvent[] = [];
  const expiredPickUps: string[] = [];
  const levelEvents: LevelEvent[] = [];

  for (const pickUp of pickUps) {
    pickUp.lifetime -= deltaTime;
    if (pickUp.lifetime <= 0) {
      expiredPickUps.push(pickUp.id);
      continue;
    }

    let collector: Player | undefined;
    let nearest = RUNNING_PULL_RADIUS;
    for (const player of players) {
      if (!player.alive || (pickUp.type === "hp" && player.hp >= player.maxHp))
        continue;
      const gap = distance(player, pickUp);
      if (gap < nearest && (gap < PULL_RADIUS || hasMomentum(player))) {
        nearest = gap;
        collector = player;
      }
    }
    if (!collector) continue;
    const travel = PULL_SPEED * deltaTime;
    if (nearest - travel >= PLAYER_SIZE) {
      pickUp.x += ((collector.x - pickUp.x) * travel) / nearest;
      pickUp.y += ((collector.y - pickUp.y) * travel) / nearest;
      continue;
    }
    pickUpEvents.push({ playerId: collector.id, pickUpId: pickUp.id });
    collect(pickUp, collector, players);
  }
  return { pickUpEvents, expiredPickUps, levelEvents };
}
