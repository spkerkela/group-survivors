import type EventSystem from "../common/EventSystem";
import StateMachine, { type State } from "../common/StateMachine";
import type { ClientGameState } from "../common/types";
import type { GameFrontend } from "./middleware";

interface ClientState {
  id: string;
  serverEvents: EventSystem;
  frontend: GameFrontend;
}

export class DisconnectedState implements State<ClientState> {
  id = "";
  update(_dt: number, _: ClientState): State<ClientState> {
    if (this.id !== "") {
      return new ConnectedState(this.id);
    }
    return this;
  }
  setId!: (state: ClientGameState) => void;

  enter({ serverEvents, frontend }: ClientState): void {
    this.setId = (state) => {
      const { id } = state;
      this.id = id;
      frontend.init(state, serverEvents);
    };
    serverEvents.addEventListener("joined", this.setId);
  }
  exit({ serverEvents }: ClientState): void {
    serverEvents.removeEventListener("joined", this.setId);
  }
}

export class ConnectedState implements State<ClientState> {
  id: string;
  constructor(id: string) {
    this.id = id;
  }
  receivedMatchBegin = false;
  receivedDisconnect = false;
  receivedUpdate = false;
  update(_dt: number, { frontend }: ClientState): State<ClientState> {
    if (this.receivedDisconnect) {
      frontend.setScene("lobby");
      return new DisconnectedState();
    }
    if (this.receivedMatchBegin || this.receivedUpdate) {
      return new GameLoopState(this.id);
    }
    return this;
  }
  updateCallback!: (data: ClientGameState) => void;
  beginMatchCallback!: (data: ClientGameState) => void;
  disconnectCallback = () => {
    this.receivedDisconnect = true;
  };
  enter({ serverEvents, frontend }: ClientState): void {
    this.updateCallback = (data) => {
      if (!data.player) return;
      frontend.update(data);
      this.receivedUpdate = true;
    };
    this.beginMatchCallback = (data: ClientGameState) => {
      frontend.update(data);
      this.receivedMatchBegin = true;
    };
    serverEvents.addEventListener("disconnect", this.disconnectCallback);
    serverEvents.addEventListener("beginMatch", this.beginMatchCallback);
    serverEvents.addEventListener("update", this.updateCallback);
  }
  exit({ serverEvents }: ClientState): void {
    serverEvents.removeEventListener("disconnect", this.disconnectCallback);
    serverEvents.removeEventListener("beginMatch", this.beginMatchCallback);
    serverEvents.removeEventListener("update", this.updateCallback);
  }
}

export class GameLoopState implements State<ClientState> {
  id: string;
  gameState: ClientGameState | null = null;
  receivedDisconnect = false;
  gameOverCalled = false;
  upgradeCalled = false;
  constructor(id: string) {
    this.id = id;
  }

  update(_dt: number, data: ClientState): State<ClientState> {
    if (this.receivedDisconnect) {
      data.frontend.setScene("lobby");
      return new DisconnectedState();
    }
    if (this.gameOverCalled) {
      return new ConnectedState(this.id);
    }
    if (this.upgradeCalled) {
      return new UpgradeState(this.id);
    }
    if (!this.gameState) {
      return this;
    }
    data.frontend.update(this.gameState);
    return this;
  }
  updateCallback: (data: ClientGameState) => void = (data) => {
    this.gameState = data;
  };
  disconnectCallback = () => {
    this.receivedDisconnect = true;
  };
  gameOverCallback!: () => void;
  upgradeCallback!: () => void;
  // Fallen teammates skip upgrades and return straight to the next arena.
  beginNextWave!: (data: ClientGameState) => void;
  enter({ frontend, serverEvents }: ClientState) {
    this.beginNextWave = (state) => {
      // The next wave can arrive before a frame processes the upgrade.
      this.upgradeCalled = false;
      this.gameState = state;
      frontend.update(state);
      frontend.setScene("match");
    };
    this.upgradeCallback = () => {
      this.upgradeCalled = true;
    };
    this.gameOverCallback = () => {
      this.gameOverCalled = true;
      frontend.setScene("gameOver");
    };

    serverEvents.addEventListener("disconnect", this.disconnectCallback);
    serverEvents.addEventListener("update", this.updateCallback);
    serverEvents.addEventListener("upgrade", this.upgradeCallback);
    serverEvents.addEventListener("gameOver", this.gameOverCallback);
    serverEvents.addEventListener("beginMatch", this.beginNextWave);
    frontend.setScene("match");
  }
  exit({ serverEvents }: ClientState) {
    serverEvents.removeEventListener("disconnect", this.disconnectCallback);
    serverEvents.removeEventListener("update", this.updateCallback);
    serverEvents.removeEventListener("upgrade", this.upgradeCallback);
    serverEvents.removeEventListener("gameOver", this.gameOverCallback);
    serverEvents.removeEventListener("beginMatch", this.beginNextWave);
  }
}

export class UpgradeState implements State<ClientState> {
  receivedDisconnect = false;
  disconnectCallback = () => {
    this.receivedDisconnect = true;
  };
  beginMatchCalled = false;
  gameOverCalled = false;
  gameOverCallback!: () => void;
  beginMatchCallback!: (data: ClientGameState) => void;
  id: string;
  constructor(id: string) {
    this.id = id;
  }
  update(_dt: number, { frontend }: ClientState): State<ClientState> {
    if (this.receivedDisconnect) {
      frontend.setScene("lobby");
      return new DisconnectedState();
    }
    if (this.gameOverCalled) {
      return new ConnectedState(this.id);
    }
    if (this.beginMatchCalled) {
      return new GameLoopState(this.id);
    }
    return this;
  }
  enter({ frontend, serverEvents }: ClientState) {
    frontend.setScene("upgrade");
    this.beginMatchCallback = (data: ClientGameState) => {
      frontend.update(data);
      this.beginMatchCalled = true;
    };
    this.gameOverCallback = () => {
      this.gameOverCalled = true;
      frontend.setScene("gameOver");
    };
    serverEvents.addEventListener("disconnect", this.disconnectCallback);
    serverEvents.addEventListener("beginMatch", this.beginMatchCallback);
    serverEvents.addEventListener("gameOver", this.gameOverCallback);
  }

  exit({ serverEvents }: ClientState) {
    serverEvents.removeEventListener("disconnect", this.disconnectCallback);
    serverEvents.removeEventListener("beginMatch", this.beginMatchCallback);
    serverEvents.removeEventListener("gameOver", this.gameOverCallback);
  }
}

export default class ClientStateMachine {
  stateMachine: StateMachine<ClientState>;
  data: ClientState;
  constructor(serverEvents: EventSystem, frontend: GameFrontend) {
    this.data = {
      id: "",
      serverEvents,
      frontend,
    };

    this.stateMachine = new StateMachine(new DisconnectedState(), this.data);
  }
  update(dt: number) {
    this.stateMachine.update(dt, this.data);
  }
}
