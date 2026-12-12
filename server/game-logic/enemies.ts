import {
  GAME_HEIGHT,
  GAME_WIDTH,
  INVULNERABILITY_SECONDS,
  PLAYER_SIZE,
} from "../../common/constants";
import { enemyDB } from "../../common/data";
import { distance, normalize } from "../../common/math";
import { randomBetweenExclusive } from "../../common/random";
import type { DamageEvent, Enemy, Player } from "../../common/types";

function pursue(enemy: Enemy, player: Player, dt: number, elapsed: number) {
  const { x, y } = normalize(player.x - enemy.x, player.y - enemy.y);
  let forward = enemy.speed * dt;
  let sideways = 0;
  switch (enemyDB[enemy.type]?.movement) {
    case "leap":
      forward *= elapsed % 1.2 < 0.45 ? 2.4 : 0.1;
      break;
    case "charge": {
      // A brief stop telegraphs a synchronized rush.
      const phase = elapsed % 3;
      forward *= phase < 1.8 ? 0.8 : phase < 2.4 ? 0 : 2.8;
      break;
    }
    case "weave":
      sideways = forward * Math.sin(elapsed * 5);
      break;
  }
  enemy.x = Math.min(
    GAME_WIDTH,
    Math.max(0, enemy.x + x * forward - y * sideways),
  );
  enemy.y = Math.min(
    GAME_HEIGHT,
    Math.max(0, enemy.y + y * forward + x * sideways),
  );
}

export function updateEnemies(
  enemies: Enemy[],
  players: Player[],
  deltaTime: number,
  elapsed: number,
): DamageEvent[] {
  const events: DamageEvent[] = [];
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    // Keep tracking the nearest survivor even when the boss is off-screen.
    let target: Player | undefined;
    let nearest = Number.POSITIVE_INFINITY;
    for (const player of players) {
      if (!player.alive) continue;
      const dist = distance(player, enemy);
      if (dist < nearest) {
        nearest = dist;
        target = player;
      }
    }
    if (!target) continue;
    if (nearest > (enemy.boss ? PLAYER_SIZE * 1.5 : PLAYER_SIZE)) {
      pursue(enemy, target, deltaTime, elapsed);
    } else if (target.invulnerabilityFrames <= 0) {
      const damage = randomBetweenExclusive(enemy.damageMin, enemy.damageMax);
      events.push({
        playerId: target.id,
        damageType: enemy.damageType,
        amount: damage,
      });
      target.invulnerabilityFrames = INVULNERABILITY_SECONDS;
      target.hp -= damage;
      target.alive = target.hp > 0;
    }
  }

  return events;
}
export function removeDeadEnemies(enemies: Enemy[]) {
  return enemies.filter((enemy) => enemy.alive);
}
