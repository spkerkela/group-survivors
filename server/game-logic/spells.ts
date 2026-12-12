import { SCREEN_HEIGHT, SCREEN_WIDTH } from "../../common/constants";
import {
  auraRadius,
  MAX_ACTIVE_SPELLS,
  type SpellData,
  spellDB,
} from "../../common/data";
import { distance, normalize } from "../../common/math";
import type QuadTree from "../../common/QuadTree";
import type {
  Enemy,
  GameObject,
  Player,
  Position,
  PowerUp,
  SpellCastEvent,
  SpellDamageEvent,
  SpellProjectileEvent,
} from "../../common/types";
import SpellStateMachine from "../state-machines/SpellStateMachine";
import type { ServerPlayer } from "../types";

export function updateSpells(
  players: ServerPlayer[],
  gameObjectQuadTree: QuadTree<GameObject>,
  deltaTime: number,
): SpellCastEvent {
  const events: SpellCastEvent = {
    damageEvents: [],
    projectileEvents: [],
  };
  for (let i = 0; i < players.length; i++) {
    const player = players[i];
    if (player.alive) {
      const enemies = gameObjectQuadTree
        .retrieve({
          x: player.x - SCREEN_WIDTH / 2,
          y: player.y - SCREEN_HEIGHT / 2,
          width: SCREEN_WIDTH,
          height: SCREEN_HEIGHT,
        })
        .filter(
          (gameObject): gameObject is Enemy =>
            gameObject.objectType === "enemy",
        );

      Object.keys(player.spells).forEach((spell) => {
        const spellData = spellDB[spell];
        if (player.spellSMs[spell] == null) {
          player.spellSMs[spell] = new SpellStateMachine(
            spellData,
            player,
            enemies,
          );
        }

        player.spellSMs[spell].update(deltaTime, {
          events: events,
          spellData: spellData,
          player: player,
          enemies: enemies,
        });
      });
    }
  }
  return events;
}

export function castSpell(
  spell: string,
  player: Player,
  enemies: Enemy[],
  powerUps: PowerUp[] = [],
): SpellCastEvent {
  const spellData = spellDB[spell];
  // Use the player's powerUps for this spell if not provided
  const spellPowerUps = powerUps.length
    ? powerUps
    : player.powerUps?.[spellData.id] || [];
  const result: SpellCastEvent = {
    damageEvents: [],
    projectileEvents: [],
  };
  switch (spellData.type) {
    case "aura":
      result.damageEvents = tickAura(
        spellData,
        { x: player.x, y: player.y },
        player.id,
        player.level,
        enemies,
        spellPowerUps,
      );
      break;
    case "projectile-target": {
      if (spellData.id === "venom") {
        const targets = enemies
          .filter((enemy) => enemy.alive)
          .sort((a, b) => distance(player, a) - distance(player, b))
          .slice(0, 3);
        for (const target of targets) {
          const shot = shootAtNearestEnemy(
            spellData,
            player,
            [target],
            spellPowerUps,
          );
          if (shot) result.projectileEvents.push(shot);
        }
        break;
      }
      const projectileEvent = shootAtNearestEnemy(
        spellData,
        player,
        enemies,
        spellPowerUps,
      );
      if (!projectileEvent) break;
      const { x, y } = projectileEvent.targetDirection;
      const aim = Math.atan2(y, x);
      const offsets =
        spellData.id === "frostFan"
          ? [-0.38, 0, 0.38]
          : spellData.id === "starburst"
            ? Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4)
            : null;
      if (!offsets) {
        result.projectileEvents.push(projectileEvent);
        break;
      }
      for (const offset of offsets) {
        const angle = aim + offset;
        result.projectileEvents.push({
          ...projectileEvent,
          targetDirection: { x: Math.cos(angle), y: Math.sin(angle) },
        });
      }
      break;
    }
    default:
      return result;
  }
  return result;
}

export function addSpellToPlayer(
  spellId: string,
  player: ServerPlayer,
  level = 1,
): boolean {
  if (
    player.spells[spellId] != null ||
    Object.keys(player.spells).length >= MAX_ACTIVE_SPELLS
  ) {
    return false;
  }
  if (player.spellSMs[spellId] == null) {
    const spellData = spellDB[spellId];
    if (spellData == null) {
      return false;
    }
    player.spellSMs[spellId] = new SpellStateMachine(spellData, player);
  }
  player.spells[spellId] = level;
  return true;
}
export function shootAtNearestEnemy(
  spellData: SpellData,
  player: Player,
  enemies: Enemy[],
  powerUps: PowerUp[] = [],
): SpellProjectileEvent | null {
  const nearestEnemy = enemies.reduce(
    (nearest: { distance: number; enemy: Enemy | null }, enemy: Enemy) => {
      const dist = distance(player, enemy);
      if (enemy.alive && dist < nearest.distance) {
        return { distance: dist, enemy };
      }
      return nearest;
    },
    { distance: Number.POSITIVE_INFINITY, enemy: null },
  );
  const { enemy } = nearestEnemy;

  if (enemy?.alive) {
    const additionalSpellDamage = powerUps
      .filter((powerUp) => powerUp.type === "damage")
      .map((powerUp) => powerUp.value)
      .reduce((a, b) => a + b, 0);

    const x = enemy.x - player.x;
    const y = enemy.y - player.y;
    const { x: nx, y: ny } = normalize(x, y);
    const direction = { x: nx, y: ny };

    const critical = Math.random() < spellData.critChance + 0.01 * player.level;
    const baseDamage = spellData.baseDamage * (1 + additionalSpellDamage);
    const damage = critical
      ? baseDamage * spellData.critMultiplier
      : baseDamage;
    return {
      fromId: player.id,
      position: { x: player.x, y: player.y },
      targetDirection: direction,
      spellId: spellData.id,
      damage: damage * player.level,
      damageType: spellData.damageType,
      critical: critical,
      lifetime: spellData.lifetime,
      speed: spellData.speed,
      maxPierceCount: spellData.maxPierceCount + player.level - 1,
    };
  }
  return null;
}

export function tickAura(
  spellData: SpellData,
  position: Position,
  fromId: string,
  playerLevel: number,
  enemies: Enemy[],
  powerUps: PowerUp[] = [],
): SpellDamageEvent[] {
  const radius = auraRadius(spellData, playerLevel, powerUps);
  const enemiesInRange = enemies.filter(
    (enemy) => distance(position, enemy) < radius,
  );
  const additionalSpellDamage = powerUps
    .filter((powerUp) => powerUp.type === "damage")
    .map((powerUp) => powerUp.value)
    .reduce((a, b) => a + b, 0);
  return enemiesInRange.map((enemy) => {
    const critical = Math.random() < spellData.critChance + 0.01 * playerLevel;
    const baseDamage = spellData.baseDamage * (1 + additionalSpellDamage);
    const damage = critical
      ? baseDamage * spellData.critMultiplier
      : baseDamage;
    return {
      fromId: fromId,
      targetId: enemy.id,
      damage: damage * playerLevel,
      damageType: spellData.damageType,
      critical: critical,
      spellId: spellData.id,
    };
  });
}
