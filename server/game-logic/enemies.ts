import {
  GAME_HEIGHT,
  GAME_WIDTH,
  INVULNERABILITY_SECONDS,
  PLAYER_SIZE,
} from "../../common/constants";
import { enemyDB } from "../../common/data";
import { distance, normalize } from "../../common/math";
import { randomBetweenExclusive } from "../../common/random";
import type { DamageEvent, Enemy, Player, Position } from "../../common/types";

// Give each new arrival its full approach, even if another monster is mid-charge.
const movement = new WeakMap<Enemy, { spawnedAt: number; aim?: Position }>();

function pursue(
  enemy: Enemy,
  player: Player,
  inContact: boolean,
  dt: number,
  elapsed: number,
) {
  let state = movement.get(enemy);
  if (!state) {
    state = { spawnedAt: elapsed - dt };
    movement.set(enemy, state);
  }
  const age = elapsed - state.spawnedAt;
  const direction = normalize(player.x - enemy.x, player.y - enemy.y);
  let forward = enemy.speed * dt;
  let sideways = 0;
  switch (enemyDB[enemy.type]?.movement) {
    case "leap":
      if (age % 1.2 < 0.75) {
        state.aim = undefined;
        forward *= 0.1;
      } else {
        state.aim ??= direction;
        forward *= 2.4;
      }
      break;
    case "charge": {
      const phase = age % 3;
      if (enemy.chargeVector && (phase < 1.8 || phase >= 2.4))
        delete enemy.chargeVector;
      if (phase < 1.8) {
        state.aim = undefined;
        forward *= 0.8;
      } else {
        // Lock aim at the start of the stop so a sidestep beats the rush.
        state.aim ??= direction;
        if (phase < 2.4) {
          const length = 0.6 * 2.8 * enemy.speed;
          enemy.chargeVector ??= {
            x: state.aim.x * length,
            y: state.aim.y * length,
          };
          forward = 0;
        } else forward *= 2.8;
      }
      break;
    }
    case "weave":
      sideways = forward * Math.sin(age * 5);
      break;
  }
  // A committed attack carries past its victim instead of pinning them.
  if (inContact && !state.aim) return;
  const { x, y } = state.aim ?? direction;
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
    const inContact = nearest <= (enemy.boss ? PLAYER_SIZE * 1.5 : PLAYER_SIZE);
    pursue(enemy, target, inContact, deltaTime, elapsed);
    if (inContact && target.invulnerabilityFrames <= 0) {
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
