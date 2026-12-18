import type { Logger } from "winston";
import { GAME_HEIGHT, GAME_WIDTH } from "../../common/constants";
import { STARTING_WEAPONS } from "../../common/data";
import type EventSystem from "../../common/EventSystem";
import { distance, normalize } from "../../common/math";
import { chooseRandom } from "../../common/random";
import type { State } from "../../common/StateMachine";
import { experienceRequiredForLevel, sanitizeName } from "../../common/shared";
import type {
  InputState,
  MoveUpdate,
  Position,
  SpellProjectileEvent,
} from "../../common/types";
import { removeDeadEnemies, updateEnemies } from "../game-logic/enemies";
import { checkPlayerExperience, updatePickUps } from "../game-logic/pickUps";
import {
  createPickUp,
  createPlayer,
  updatePlayers,
} from "../game-logic/player";
import { updateProjectiles } from "../game-logic/projectiles";
import { addSpellToPlayer, updateSpells } from "../game-logic/spells";
import { StrikeClock } from "../game-logic/strikes";
import { generateId } from "../id-generator";
import logger from "../logger";
import type { ServerScene } from "../ServerScene";
import Spawner from "../Spawner";
import { EndMatchState } from "./EndMatchState";
import type { StateMachineData } from "./GameSessionStateMachine";
import { UpgradeState } from "./UpgradeState";

export function createMoveUpdate(inputState: InputState): Position {
  const { up, down, left, right } = inputState;
  const x = (right ? 1 : 0) - (left ? 1 : 0);
  const y = (down ? 1 : 0) - (up ? 1 : 0);
  return normalize(x, y);
}

// Two beats per campaign wave: steady arrivals, a rush, then room to collect.
// The equal-length thirds average back to the stage's normal spawn rate.
function spawnTempo(waveProgress: number) {
  const beat = (waveProgress * 2) % 1;
  if (beat < 1 / 3) return 1;
  if (beat < 2 / 3) return 1.65;
  return 0.35;
}

// Enter beside a teammate, including when joining an active wave away from camp.
function partySpawn(scene: ServerScene, center: Position) {
  const { players, enemies } = scene.gameState;
  if (!players.length) return center;
  const leader = players[0];
  const candidates = Array.from({ length: 8 }, (_, index) => {
    const angle = (index * Math.PI) / 4;
    return {
      x: leader.x + 40 * Math.cos(angle),
      y: leader.y + 40 * Math.sin(angle),
    };
  }).filter(
    ({ x, y }) =>
      x >= 10 && y >= 10 && x <= GAME_WIDTH - 10 && y <= GAME_HEIGHT - 10,
  );
  return (
    candidates.find(
      (point) =>
        players.every((p) => distance(point, p) > 24) &&
        enemies.every((e) => distance(point, e) > 35),
    ) ?? leader
  );
}

export class MatchState implements State<StateMachineData> {
  spawner: Spawner | null = null;
  spawnTicker = 0;
  private strikes = new StrikeClock();
  matchLogger: Logger;
  wave: number;
  timer: number;
  constructor(wave: number) {
    this.wave = wave;
    this.timer = 0;
    this.matchLogger = logger.child({ matchId: generateId("match") });
  }
  update(
    dt: number,
    { levelData, scene }: StateMachineData,
  ): State<StateMachineData> {
    const stage = levelData.stages?.[this.wave];
    this.timer += dt;
    scene.gameState.waveSecondsRemaining = Math.max(
      0,
      levelData.waveLength - this.timer,
    );
    scene.updates.newPlayers.forEach((player) => {
      if (!scene.gameState.players.find((p) => p.id === player.id)) {
        const playerToAdd = createPlayer(
          player.id,
          player.screenName,
          stage
            ? partySpawn(scene, levelData.playerStartPosition)
            : levelData.playerStartPosition,
        );
        scene.loadMatchState(playerToAdd);
        if (Object.keys(playerToAdd.spells).length === 0) {
          addSpellToPlayer(scene.startingWeapons[player.id], playerToAdd);
        }
        scene.gameState.players.push(playerToAdd);
      }
    });
    scene.updates.newPlayers = [];
    scene.updates.playersToRemove.forEach((playerId) => {
      const playerToRemove = scene.gameState.players.find(
        (p) => p.id === playerId,
      );
      if (playerToRemove) {
        scene.saveMatchState(playerToRemove);
      }
      scene.gameState.players = scene.gameState.players.filter(
        (p) => p.id !== playerId,
      );
    });
    scene.updates.playersToRemove = [];
    if (this.timer >= levelData.waveLength) {
      const survivors = scene.gameState.players.filter((p) => p.alive);
      if (!survivors.length) return new EndMatchState();
      if (stage) {
        if (this.wave + 1 === levelData.waves) return new EndMatchState(true);
        // Survival always earns one upgrade in addition to those earned from gems.
        for (const player of survivors) {
          const level = player.level + player.pendingLevels;
          player.experience +=
            experienceRequiredForLevel(level + 1) -
            experienceRequiredForLevel(level);
          checkPlayerExperience(player);
        }
      }
      return new UpgradeState(this.wave);
    }

    const pickUpsToSpawn = scene.gameState.enemies
      .filter((enemy) => !enemy.alive)
      .map((enemy) =>
        createPickUp(
          generateId(`pickup-${enemy.id}`),
          chooseRandom(enemy.dropTable),
          {
            x: enemy.x,
            y: enemy.y,
          },
        ),
      );

    scene.gameState.pickUps = scene.gameState.pickUps.concat(pickUpsToSpawn);

    scene.gameState.enemies = removeDeadEnemies(scene.gameState.enemies);
    updatePlayers(scene.gameState.players, scene.updates, dt);
    const spellEvents = updateSpells(
      scene.gameState.players,
      scene.gameObjectQuadTree,
      dt,
    );
    const projectileEvents = updateProjectiles(
      scene.gameState.projectiles,
      scene.gameObjectQuadTree,
      dt,
    );

    const spellDamageEvents = spellEvents.damageEvents.concat(projectileEvents);

    spellDamageEvents.forEach((spellEvent) => {
      const target = scene.gameState.enemies.find(
        (e) => e.id === spellEvent.targetId,
      );
      if (target?.alive) {
        target.hp -= spellEvent.damage;
        if (target.hp <= 0) {
          target.alive = false;
          scene.monstersKilled++;
        }
      }
    });
    const enemyEvents = updateEnemies(
      scene.gameState.enemies,
      scene.gameState.players,
      dt,
      this.timer,
    );
    // The opening meadow teaches movement and pickups before ground attacks.
    if (stage && this.wave > 0) {
      const { strike, hits } = this.strikes.update(
        scene.gameState.players,
        this.wave,
        this.timer,
        !!stage.boss,
      );
      scene.gameState.strike = strike;
      enemyEvents.push(...hits);
    }
    scene.gameState.players.forEach((p) => {
      if (p.id.startsWith("bot-")) {
        return;
      }
      if (!p.alive) {
        scene.lobby.push(p.id);
        return;
      }
    });
    enemyEvents.forEach((e) => {
      scene.pushEvent("damage", e.playerId, e);
    });

    spellDamageEvents.forEach((e) => {
      scene.pushEvent("spell", e.fromId, e);
    });
    spellEvents.projectileEvents.forEach((e) => {
      scene.pushEvent("projectile", e.fromId, e);
    });
    scene.gameState.projectiles = scene.gameState.projectiles
      .concat(
        spellEvents.projectileEvents.map((e: SpellProjectileEvent) => ({
          id: generateId(e.spellId),
          objectType: "projectile",
          type: e.spellId,
          x: e.position.x,
          y: e.position.y,
          direction: e.targetDirection,
          damageType: e.damageType,
          damage: e.damage,
          critical: e.critical,
          lifetime: e.lifetime,
          fromId: e.fromId,
          speed: e.speed,
          maxPierceCount: e.maxPierceCount,
          hitEnemies: [],
          spellId: e.spellId,
        })),
      )
      .filter((p) => p.lifetime > 0);
    const { pickUpEvents, levelEvents, expiredPickUps } = updatePickUps(
      scene.gameState.pickUps,
      scene.gameState.players,
      dt,
    );

    scene.gameState.pickUps = scene.gameState.pickUps.filter(
      (g) => !pickUpEvents.map((e) => e.pickUpId).includes(g.id), // remove gems that have been picked up
    );
    levelEvents.forEach((e) => {
      scene.pushEvent("level", e.playerId, e);
    });
    scene.gameState.players.forEach((p) => {
      if (!p.alive) {
        scene.saveMatchState(p);
        scene.gameState.staticObjects.push({
          id: generateId("grave"),
          objectType: "staticObject",
          type: "grave",
          x: p.x,
          y: p.y,
        });
      }
    });
    scene.gameState.players = scene.gameState.players.filter((p) => p.alive);
    scene.gameState.pickUps = scene.gameState.pickUps.filter(
      (g) => !expiredPickUps.includes(g.id),
    );

    const tempo = stage ? spawnTempo(this.timer / levelData.waveLength) : 1;
    this.spawnTicker += dt * tempo;
    const players = scene.gameState.players;
    const partyScale = Math.min(3, 1 + (players.length - 1) * 0.6);
    const interval = stage ? stage.spawnRate / partyScale : levelData.spawnRate;
    if (this.spawnTicker >= interval && players.length) {
      this.spawnTicker %= interval;
      if (stage) {
        // Enemies left far behind must not consume the population cap forever.
        scene.gameState.enemies = scene.gameState.enemies.filter(
          (enemy) =>
            enemy.boss ||
            players.some((player) => distance(enemy, player) < 400),
        );
      }
      this.spawner?.spawnEnemy(scene.gameState, stage ? players : []);
    }

    scene.updateQuadTree();
    Object.entries(scene.eventSystems.connectionSystems).forEach(([id]) => {
      const gameState = scene.createGameStateMessage(id);
      scene.pushEvent("update", id, gameState);
    });
    scene.sendEvents();
    if (scene.gameState.players.length === 0) {
      return new EndMatchState();
    }
    return this;
  }
  enter({ levelData, scene }: StateMachineData): void {
    this.connectionCallback = (id: string, connection: EventSystem) => {
      this.callbacks.join[id] = (
        screenName: string,
        startingWeapon = STARTING_WEAPONS[0],
      ) => {
        if (
          typeof screenName !== "string" ||
          !STARTING_WEAPONS.includes(startingWeapon)
        )
          return;
        const sanitizedScreenName = sanitizeName(screenName);
        if (!sanitizedScreenName) return;
        scene.updates.newPlayers.push({ id, screenName: sanitizedScreenName });
        scene.pushEvent("beginMatch", id, scene.createGameStateMessage(id));
      };
      connection.addEventListener("join", this.callbacks.join[id]);
      this.setupMoveListener(id, connection, scene);
    };
    scene.eventSystems.gameEventSystem.addEventListener(
      "connection",
      this.connectionCallback,
    );
    Object.entries(scene.eventSystems.connectionSystems).forEach(
      ([id, connection]) => {
        this.connectionCallback(id, connection);
      },
    );
    const stage = levelData.stages?.[this.wave];
    this.spawner = new Spawner(stage?.enemyTable ?? levelData.enemyTable);
    scene.loadLevel(levelData);
    scene.initializeState(this.wave);
    if (stage) {
      this.spawner.spawnOpening(
        scene.gameState,
        levelData.playerStartPosition,
        scene.readyToJoin.length,
        stage.boss,
      );
    }
    scene.updateQuadTree();
    scene.readyToJoin.forEach(({ id }) => {
      scene.pushEvent("beginMatch", id, scene.createGameStateMessage(id));
    });
    this.matchLogger.info("Match started");
  }
  exit({ scene }: StateMachineData): void {
    scene.eventSystems.gameEventSystem.removeEventListener(
      "connection",
      this.connectionCallback,
    );
    scene.connectionIds().forEach((id) => {
      scene.pushEvent("endMatch", id, {});
    });
    Object.entries(scene.eventSystems.connectionSystems).forEach(
      ([id, connection]) => {
        connection.removeEventListener("join", this.callbacks.join[id]);
        connection.removeEventListener("move", this.callbacks.move[id]);
      },
    );

    this.spawner = null;
    scene.gameState.players.forEach((p) => {
      scene.lobby.push(p.id);
      scene.saveMatchState(p);
    });
    this.matchLogger.info("Match ended");
  }
  connectionCallback!: (id: string, connection: EventSystem) => void;
  callbacks: {
    join: {
      [id: string]: (screenName: string, startingWeapon?: string) => void;
    };
    move: { [id: string]: (moveUpdate: MoveUpdate) => void };
  } = {
    join: {},
    move: {},
  };
  setupMoveListener(id: string, connection: EventSystem, scene: ServerScene) {
    this.callbacks.move[id] = (data: MoveUpdate) => {
      const { up, down, left, right } = data;
      scene.updates.moves[id] = createMoveUpdate({
        up,
        down,
        left,
        right,
      });
    };
    connection.addEventListener("move", this.callbacks.move[id]);
  }
}
