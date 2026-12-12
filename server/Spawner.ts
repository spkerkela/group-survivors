import { GAME_HEIGHT, GAME_WIDTH } from "../common/constants";
import { enemyDB } from "../common/data";
import { distance } from "../common/math";
import { chooseRandom, randomBetweenExclusive } from "../common/random";
import type { Enemy, GameState, Position } from "../common/types";
import { generateId } from "./id-generator";

function spawnPosition(players: Position[]): Position | undefined {
  if (!players.length) {
    return {
      x: randomBetweenExclusive(10, GAME_WIDTH - 10),
      y: randomBetweenExclusive(10, GAME_HEIGHT - 10),
    };
  }
  // Reflect inward at the arena edges, preserving the player's reaction distance.
  const target = chooseRandom(players);
  for (let attempt = 0; attempt < 8; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = randomBetweenExclusive(94, 139);
    const dx = radius * Math.cos(angle);
    const dy = radius * Math.sin(angle);
    const x = target.x + dx;
    const y = target.y + dy;
    const point = {
      x: x < 10 || x > GAME_WIDTH - 10 ? target.x - dx : x,
      y: y < 10 || y > GAME_HEIGHT - 10 ? target.y - dy : y,
    };
    if (players.every((player) => distance(player, point) >= 70)) return point;
  }
}

function createEnemy(type: string, point: Position, bossPartySize = 0): Enemy {
  const data = enemyDB[type];
  const hp = data.hp * Math.max(1, bossPartySize);
  return {
    id: generateId(type),
    objectType: "enemy",
    ...point,
    hp,
    maxHp: hp,
    boss: bossPartySize > 0,
    alive: true,
    speed: data.speed,
    type,
    damageType: data.damageType,
    damageMin: data.damageMin,
    damageMax: data.damageMax,
    dropTable: bossPartySize ? ["gold"] : data.dropTable,
  };
}

export default class Spawner {
  constructor(private spawnTable: Record<string, number>) {}

  spawnOpening(
    gameState: GameState,
    center: Position,
    partySize: number,
    boss?: string,
  ) {
    const roster = Object.keys(this.spawnTable);
    const count = 4 + gameState.wave + (boss ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const angle = ((i + 0.5) * Math.PI * 2) / count;
      const point = {
        x: center.x + 115 * Math.cos(angle),
        y: center.y + 90 * Math.sin(angle),
      };
      const enemy =
        i === 0 && boss
          ? createEnemy(boss, point, partySize)
          : createEnemy(roster[i % roster.length], point);
      gameState.enemies.push(enemy);
    }
  }

  spawnEnemy(gameState: GameState, players: Position[] = []) {
    const available = Object.keys(this.spawnTable).filter(
      (type) =>
        gameState.enemies.filter((enemy) => enemy.type === type).length <
        this.spawnTable[type],
    );
    if (!available.length) return;
    const point = spawnPosition(players);
    if (!point) return;
    const enemy = createEnemy(chooseRandom(available), point);
    gameState.enemies.push(enemy);
    return enemy;
  }
}
