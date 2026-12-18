import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { enemyDB } from "../../common/data";
import type { Enemy } from "../../common/types";
import { updateEnemies } from "../../server/game-logic/enemies";
import { createPlayer } from "../../server/game-logic/player";
import { StrikeClock } from "../../server/game-logic/strikes";

function attacker(type: string): Enemy {
  return {
    ...enemyDB[type],
    objectType: "enemy",
    type,
    id: type,
    alive: true,
    x: 100,
    y: 100,
  };
}

describe("Enemy movement", () => {
  it("telegraphs a charge, commits through a sidestep and then reacquires", () => {
    const boss = attacker("treant");
    boss.boss = true;
    const player = createPlayer("p", "Player", { x: 200, y: 100 });
    let tick = 0;
    function advanceTo(seconds: number) {
      while (tick / 32 < seconds) {
        tick++;
        updateEnemies([boss], [player], 1 / 32, tick / 32);
      }
    }
    advanceTo(1.9);
    const stoppedAt = boss.x;
    assert.deepEqual(boss.chargeVector, { x: 0.6 * 2.8 * boss.speed, y: 0 });
    assert.ok(stoppedAt > 100 && stoppedAt < player.x);
    player.y += 40;
    advanceTo(2.35);
    assert.equal(boss.x, stoppedAt);
    advanceTo(2.95);
    assert.ok(boss.x > player.x);
    assert.equal(boss.chargeVector, undefined);
    assert.equal(boss.y, 100);
    assert.equal(player.hp, player.maxHp);
    advanceTo(3.1);
    assert.ok(boss.y > 100);
  });

  it("starts new arrivals in approach, not mid-rush, and carries a charge through contact", () => {
    const charging = attacker("demon");
    const arriving = attacker("demon");
    const player = createPlayer("p", "Player", { x: 230, y: 100 });
    for (let tick = 1; tick <= 80; tick++) {
      updateEnemies([charging], [player], 1 / 32, tick / 32);
    }
    for (let tick = 81; tick < 96; tick++) {
      updateEnemies([charging, arriving], [player], 1 / 32, tick / 32);
    }
    assert.ok(arriving.x > 100 && arriving.x < 100 + arriving.speed * 0.5);
    assert.ok(player.hp < player.maxHp);
    assert.ok(charging.x > player.x);
  });

  it("warns before each strike, lets players dodge and never stacks overlapping hits", () => {
    const a = createPlayer("a", "A", { x: 100, y: 100 });
    const b = createPlayer("b", "B", { x: 110, y: 100 });
    const clock = new StrikeClock();
    const tick = (time: number) => clock.update([a, b], 2, time, true);
    assert.equal(tick(4.99).strike, undefined);
    const start = tick(5);
    assert.equal(start.strike?.progress, 0);
    a.y += 60;
    const warning = tick(6.3);
    assert.equal(warning.hits.length, 0);
    assert.equal(warning.strike?.centers[0].y, 100);
    const impact = tick(6.41);
    assert.deepEqual(
      impact.hits.map((hit) => hit.playerId),
      ["b"],
    );
    assert.equal(b.hp, b.maxHp - impact.hits[0].amount);
    b.invulnerabilityFrames = 0;
    assert.equal(tick(6.5).hits.length, 0);
    assert.equal(tick(7).strike, undefined);
    assert.equal(tick(10).strike?.centers[0].y, 160);
  });

  it("does not steer a leap toward a closer teammate in midair", () => {
    const frog = attacker("frog");
    const player = createPlayer("p", "Player", { x: 200, y: 100 });
    const ally = createPlayer("a", "Ally", { x: 108, y: 130 });
    for (let tick = 1; tick <= 36; tick++) {
      updateEnemies(
        [frog],
        tick > 26 ? [player, ally] : [player],
        1 / 32,
        tick / 32,
      );
    }
    assert.ok(frog.x > 145);
    assert.equal(frog.y, 100);
    assert.equal(ally.hp, ally.maxHp);
  });
});
