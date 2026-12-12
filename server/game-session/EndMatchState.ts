import type { State } from "../../common/StateMachine";
import type { StateMachineData } from "./GameSessionStateMachine";
import { PreMatchState } from "./PreMatchState";

export class EndMatchState implements State<StateMachineData> {
  constructor(
    private victory = false,
    public timeRemaining = 5,
  ) {}
  update(dt: number, { scene }: StateMachineData): State<StateMachineData> {
    scene.sendEvents();
    this.timeRemaining -= dt;
    if (this.timeRemaining <= 0) {
      return new PreMatchState();
    }
    if (scene.connectionIds().length === 0) {
      return new PreMatchState();
    }
    return this;
  }
  enter({ scene }: StateMachineData) {
    scene.readyToJoin.forEach(({ id }) => {
      scene.pushEvent("gameOver", id, {
        victory: this.victory,
        monstersKilled: scene.monstersKilled,
      });
    });
    // Only an explicit join should start a fresh run after the results screen.
    scene.readyToJoin = [];
  }
}
