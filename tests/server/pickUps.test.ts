import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pickUpDB } from "../../common/data";
import { updatePickUps } from "../../server/game-logic/pickUps";
import {
  createPickUp,
  createPlayer,
  updatePlayers,
} from "../../server/game-logic/player";

const origin = { x: 100, y: 100 };

describe("Pickups", () => {
  it("pulls a nearby gem fast enough to catch a running player but leaves distant gems behind", () => {
    const runner = createPlayer("p", "Player", { x: 130, y: 100 });
    const gem = createPickUp("gem", "exp", origin);
    const distant = createPickUp("far", "exp", { x: 60, y: 100 });
    const tick = () => updatePickUps([gem, distant], [runner], 0.05);
    const run = () => {
      updatePlayers([runner], { moves: { p: { x: 1, y: 0 } } }, 0.05);
      tick();
    };
    assert.deepEqual(tick().pickUpEvents, []);
    assert.equal(gem.x, origin.x);
    run();
    assert.ok(gem.x > origin.x && gem.x < runner.x);
    assert.equal(runner.experience, 0);
    for (let i = 0; i < 5 && !runner.experience; i++) run();
    assert.equal(runner.experience, pickUpDB.exp.value);
    assert.equal(distant.x, 60);
  });

  it("lets a moving pickup finish after release but does not reward pushing into a wall", () => {
    const runner = createPlayer("p", "Player", { x: 5, y: 100 });
    const runLeft = () =>
      updatePlayers([runner], { moves: { p: { x: -1, y: 0 } } }, 0.05);
    const gem = createPickUp("gem", "exp", { x: 45, y: 100 });
    runLeft();
    updatePickUps([gem], [runner], 0.05);
    for (let i = 0; i < 3; i++) {
      updatePlayers([runner], { moves: {} }, 0.05);
      updatePickUps([gem], [runner], 0.05);
    }
    assert.equal(runner.experience, pickUpDB.exp.value);
    updatePlayers([runner], { moves: {} }, 0.3);
    runLeft();
    const next = createPickUp("next", "exp", { x: 45, y: 100 });
    updatePickUps([next], [runner], 0.05);
    assert.equal(next.x, 45);
  });

  it("shares XP once with nearby living allies and banks upgrades until the break", () => {
    const collector = createPlayer("c", "Collector", origin);
    const ally = createPlayer("a", "Ally", { x: 160, y: 100 });
    const far = createPlayer("f", "Far", { x: 280, y: 100 });
    const fallen = createPlayer("d", "Fallen", origin);
    fallen.alive = false;
    const gems = Array.from({ length: 4 }, (_, i) =>
      createPickUp(`gem${i}`, "exp", origin),
    );
    const events = updatePickUps(gems, [fallen, ally, far, collector], 0.03);
    assert.equal(events.pickUpEvents.length, gems.length);
    assert.equal(events.levelEvents.length, 0);
    for (const player of [collector, ally]) {
      assert.equal(player.experience, 400);
      assert.equal(player.pendingLevels, 1);
      assert.equal(player.level, 1);
    }
    assert.equal(fallen.experience, 0);
    assert.equal(far.experience, 0);
  });

  it("saves potions for wounded players, even behind a healthy teammate", () => {
    const healthy = createPlayer("h", "Healthy", origin);
    const hurt = createPlayer("p", "Player", { x: 122, y: 100 });
    hurt.hp -= 10;
    const potion = createPickUp("hp", "hp", origin);
    const spare = createPickUp("spare", "hp", origin);
    const { pickUpEvents } = updatePickUps(
      [potion, spare],
      [healthy, hurt],
      0.1,
    );
    assert.deepEqual(pickUpEvents, [
      { playerId: hurt.id, pickUpId: potion.id },
    ]);
    assert.equal(hurt.hp, hurt.maxHp);
    assert.equal(spare.x, origin.x);
  });

  it("awards gold only to the closest player and never pulls expired drops", () => {
    const farther = createPlayer("a", "Ally", { x: 110, y: 100 });
    const closer = createPlayer("p", "Player", origin);
    const gold = createPickUp("gold", "gold", origin);
    const expired = createPickUp("expired", "gold", origin);
    expired.lifetime = 0.02;
    const events = updatePickUps([gold, expired], [farther, closer], 0.03);
    assert.deepEqual(events.expiredPickUps, [expired.id]);
    assert.deepEqual(events.pickUpEvents, [
      { playerId: closer.id, pickUpId: gold.id },
    ]);
    assert.equal(closer.gold, pickUpDB.gold.value);
    assert.equal(farther.gold, 0);
  });
});
