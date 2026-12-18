import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { monsterSprites, stages } from "../../common/campaign";
import { enemyDB } from "../../common/data";
import EventSystem from "../../common/EventSystem";
import { distance } from "../../common/math";
import type { ClientGameState, GameOverData } from "../../common/types";
import { campaignLevel, GameServer } from "../../server/GameServer";
import { EndMatchState } from "../../server/game-session/EndMatchState";
import { PreMatchState } from "../../server/game-session/PreMatchState";
import { UpgradeState } from "../../server/game-session/UpgradeState";
import { ServerScene } from "../../server/ServerScene";
import { createTestConnection } from "./connectionUtils";

function startCampaign() {
  const scene = new ServerScene({
    gameEventSystem: new EventSystem(),
    connectionSystems: {},
  });
  const server = new GameServer(scene, campaignLevel);
  const player = createTestConnection(scene, "player");
  const results: GameOverData[] = [];
  const waves: number[] = [];
  player.addEventListener("gameOver", (result: GameOverData) => {
    results.push(result);
  });
  player.addEventListener("beginMatch", (state: ClientGameState) => {
    waves.push(state.wave);
  });
  player.dispatchEvent("join", "Hero", "damageAura");
  server.update(0);
  server.update(0);
  return { scene, server, player, results, waves };
}

describe("Campaign", () => {
  it("uses the full roster in five regions with one unique boss each", () => {
    assert.equal(stages.length, 15);
    assert.equal(new Set(stages.map((s) => s.name)).size, stages.length);
    assert.equal(new Set(stages.map((s) => s.region)).size, 5);
    const roster = new Set<string>();
    for (const [wave, stage] of stages.entries()) {
      assert.equal(!!stage.boss, wave % 3 === 2);
      if (stage.boss) {
        assert.ok(!roster.has(stage.boss));
        assert.ok(!(stage.boss in stage.enemyTable));
        roster.add(stage.boss);
      }
      for (const type of Object.keys(stage.enemyTable)) roster.add(type);
    }
    assert.deepEqual(roster, new Set(Object.keys(monsterSprites)));
    for (const type of roster) assert.ok(enemyDB[type]);
  });

  it("alternates pressure and collection windows without inflating the wave budget", () => {
    const { scene, server } = startCampaign();
    const opening = scene.gameState.enemies.length;
    const arrivals = () =>
      scene.monstersKilled +
      scene.gameState.enemies.filter((e) => e.alive).length;
    // Stop one tick before the upgrade transition.
    for (let beat = 0; beat < 2; beat++) {
      const counts: number[] = [];
      for (let third = 0; third < 3; third++) {
        const before = arrivals();
        const ticks = beat === 1 && third === 2 ? 159 : 160;
        for (let i = 0; i < ticks; i++) server.update(1 / 32);
        counts.push(arrivals() - before);
      }
      const [steady, surge, recovery] = counts;
      assert.ok(surge > steady && steady > recovery);
    }
    assert.equal(
      arrivals() - opening,
      Math.floor(campaignLevel.waveLength / stages[0].spawnRate),
    );
  });

  it("marks distant allies and bosses on the map independently of entity culling", () => {
    const { scene, server } = startCampaign();
    createTestConnection(scene, "distant").dispatchEvent(
      "join",
      "Scout",
      "dagger",
    );
    server.update(0);
    const scout = scene.gameState.players[1];
    const boss = scene.gameState.enemies[0];
    Object.assign(scout, { x: 10, y: 15 });
    Object.assign(boss, { x: 50, y: 80, boss: true, hp: 3, maxHp: 12 });
    scene.updateQuadTree();
    const snapshot = scene.createGameStateMessage("player");
    assert.equal(
      snapshot.players.some((p) => p.id === scout.id),
      false,
    );
    assert.deepEqual(snapshot.arena?.allies, [{ x: 10, y: 15 }]);
    assert.deepEqual(snapshot.arena?.boss, { x: 50, y: 80, health: 25 });
  });

  it("advances all waves with a survival upgrade, ends in victory and waits for replay", () => {
    const { scene, server, player, results, waves } = startCampaign();
    for (const [wave, stage] of stages.entries()) {
      const { players, enemies } = scene.gameState;
      assert.equal(waves[wave], wave);
      assert.equal(players[0].level, wave + 1);
      assert.ok(enemies.length >= 4);
      assert.deepEqual(
        new Set(
          enemies.filter((enemy) => !enemy.boss).map((enemy) => enemy.type),
        ),
        new Set(Object.keys(stage.enemyTable)),
      );
      assert.equal(
        enemies.filter((enemy) => enemy.boss).length,
        stage.boss ? 1 : 0,
      );
      for (const enemy of enemies) {
        if (enemy.boss) assert.equal(enemy.type, stage.boss);
        else assert.ok(enemy.type in stage.enemyTable);
        assert.ok(distance(enemy, players[0]) >= 70);
        assert.ok(distance(enemy, players[0]) < 140);
      }
      server.update(campaignLevel.waveLength);
      if (wave + 1 === stages.length) break;
      assert.ok(
        server.gameStateMachine.stateMachine.state instanceof UpgradeState,
      );
      const choice = scene.getUpgradeChoices("player")[0][0];
      player.dispatchEvent("upgradeSelection", [choice]);
      server.update(0);
      server.update(0);
    }
    assert.ok(
      server.gameStateMachine.stateMachine.state instanceof EndMatchState,
    );
    server.update(5);
    server.update(0);
    assert.deepEqual(results, [{ victory: true, monstersKilled: 0 }]);
    assert.ok(
      server.gameStateMachine.stateMachine.state instanceof PreMatchState,
    );
    player.dispatchEvent("join", "Again", "dagger");
    server.update(0);
    server.update(0);
    assert.equal(scene.gameState.wave, 0);
    assert.equal(scene.gameState.players[0].level, 1);
    assert.deepEqual(scene.gameState.players[0].spells, { dagger: 1 });
  });

  it("restores fallen teammates next wave, counts kills once and excludes idle browsers", () => {
    const { scene, server, results } = startCampaign();
    const friend = createTestConnection(scene, "friend");
    const idle = createTestConnection(scene, "idle");
    for (const event of ["upgrade", "beginMatch", "gameOver"]) {
      idle.addEventListener(event, () => assert.fail(event));
    }
    friend.dispatchEvent("join", "Friend", "dagger");
    server.update(0);
    const fallen = scene.gameState.players[0];
    const friendPosition = scene.gameState.players[1];
    assert.equal(distance(friendPosition, fallen), 40);
    const enemy = scene.gameState.enemies[0];
    enemy.x = fallen.x + 30;
    enemy.y = fallen.y;
    enemy.hp = 1;
    scene.updateQuadTree();
    server.update(0.5);
    server.update(0.01);
    assert.equal(scene.monstersKilled, 1);
    fallen.alive = false;
    server.update(0);
    server.update(campaignLevel.waveLength);
    assert.deepEqual(scene.getUpgradeChoices("player"), []);
    friend.dispatchEvent("upgradeSelection", [
      scene.getUpgradeChoices("friend")[0][0],
    ]);
    server.update(0);
    server.update(0);
    const returned = scene.gameState.players.find((p) => p.id === "player");
    assert.ok(returned?.alive);
    assert.equal(returned.hp, returned.maxHp);
    assert.deepEqual(returned.spells, { damageAura: 1 });
    for (const p of scene.gameState.players) p.alive = false;
    server.update(0);
    server.update(0);
    assert.deepEqual(results, [{ victory: false, monstersKilled: 1 }]);
  });
});
