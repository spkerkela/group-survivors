import type { Socket } from "socket.io-client";
import type {
  FromServerEventMap,
  MoveUpdate,
  ToServerEventMap,
  UpgradeChoice,
} from "../common/types";

// Send selected upgrades to the server (custom event)
export function sendUpgradeSelectionMessage(
  socket: Socket<FromServerEventMap, ToServerEventMap>,
  selected: UpgradeChoice[],
) {
  socket.emit("upgradeSelection", selected);
}

export function sendMoveMessage(
  socket: Socket<FromServerEventMap, ToServerEventMap>,
  moveMessage: MoveUpdate,
) {
  socket.emit("move", moveMessage);
}

export function sendJoinMessage(
  socket: Socket<FromServerEventMap, ToServerEventMap>,
  name: string,
  startingWeapon: string,
) {
  socket.emit("join", name, startingWeapon);
}

export function sendUpgradeRerollMessage(
  socket: Socket<FromServerEventMap, ToServerEventMap>,
  levelIndex: number,
) {
  socket.emit("upgradeReroll", levelIndex);
}
