import assert from "node:assert/strict";
import { test } from "node:test";
import EventSystem from "../common/EventSystem";
import ClientStateMachine, {
  ConnectedState,
  DisconnectedState,
  GameLoopState,
  UpgradeState,
} from "../web-client/ClientStateMachine";

// Replay the Client.tla scenarios with both delayed and normal frame delivery.
for (const { events, expected, scene } of [
  {
    events: ["disconnect"],
    expected: DisconnectedState,
    scene: "lobby",
  },
  {
    events: ["endMatch", "gameOver"],
    expected: ConnectedState,
    scene: "gameOver",
  },
  {
    events: ["endMatch", "upgrade", "beginMatch"],
    expected: GameLoopState,
    scene: "match",
  },
  {
    events: ["endMatch", "upgrade", "disconnect"],
    expected: DisconnectedState,
    scene: "lobby",
  },
  {
    events: ["endMatch", "upgrade", "gameOver"],
    expected: ConnectedState,
    scene: "gameOver",
  },
]) {
  for (const betweenFrames of events.length === 1 ? [true] : [true, false]) {
    const timing = betweenFrames ? "between frames" : "one event per frame";
    test(`${events.join(" → ")} (${timing}) ends in ${scene}`, () => {
      const serverEvents = new EventSystem();
      let currentScene: string | undefined;
      const sm = new ClientStateMachine(serverEvents, {
        init() {},
        update() {},
        setScene(name) {
          currentScene = name;
        },
      });
      serverEvents.dispatchEvent("joined", { id: "p1" });
      sm.update(0);
      serverEvents.dispatchEvent("beginMatch", { id: "p1" });
      sm.update(0);
      assert.ok(sm.stateMachine.state instanceof GameLoopState);

      for (const event of events) {
        serverEvents.dispatchEvent(event, { id: "p1" });
        if (!betweenFrames) {
          sm.update(0);
          if (event === "upgrade") {
            assert.ok(sm.stateMachine.state instanceof UpgradeState);
          }
        }
      }
      sm.update(0);
      assert.ok(sm.stateMachine.state instanceof expected);
      assert.equal(currentScene, scene);
      const settled = sm.stateMachine.state;
      sm.update(0);
      assert.equal(sm.stateMachine.state, settled);
    });
  }
}
