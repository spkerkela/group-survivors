import Phaser from "phaser";
import { SCREEN_HEIGHT, SCREEN_WIDTH } from "../common/constants";
import type EventSystem from "../common/EventSystem";
import type { ClientGameState } from "../common/types";
import { GameScene } from "./GameScene";
import type { FrontendGameScene, GameFrontend } from "./middleware";

export const colorFromDamageType = (damageType: string) => {
  switch (damageType) {
    case "fire":
      return "#ff9754";
    case "cold":
      return "#90eaff";
    case "poison":
      return "#baff68";
    case "light":
      return "#ffdc75";
    default:
      return "#fff6da";
  }
};

class LobbyScene extends Phaser.Scene {
  constructor() {
    super({ key: "Lobby", active: false });
  }
}

class UpgradeScene extends Phaser.Scene {
  constructor() {
    super({ key: "Upgrade", active: false });
  }
}

class GameOverScene extends Phaser.Scene {
  constructor() {
    super({ key: "GameOver", active: false });
  }
}

export default class PhaserMiddleware implements GameFrontend {
  phaserInstance: Phaser.Game;
  currentScene: Phaser.Scene | null = null;
  private gameState: ClientGameState | null = null;
  canvas: HTMLCanvasElement;
  constructor(canvas: HTMLCanvasElement, serverEventSystem: EventSystem) {
    this.canvas = canvas;
    this.phaserInstance = new Phaser.Game({
      canvas: this.canvas,
      width: SCREEN_WIDTH,
      height: SCREEN_HEIGHT,
      parent: canvas.parentElement ?? undefined,
      scale: { mode: Phaser.Scale.RESIZE },
      type: document.createElement("canvas").getContext("webgl")
        ? Phaser.WEBGL
        : Phaser.CANVAS,
      roundPixels: true,
      pixelArt: true,
      scene: [
        new LobbyScene(),
        new GameScene(serverEventSystem),
        new UpgradeScene(),
        new GameOverScene(),
      ],
      backgroundColor: "#13101e",
    });

    this.phaserInstance.scene.start("Lobby");
  }

  update(gameState: ClientGameState) {
    this.gameState = gameState;
    if (this.currentScene instanceof GameScene) {
      this.currentScene.data.set("gameState", gameState);
    }
  }

  init(gameState: ClientGameState): void {
    this.gameState = gameState;
    this.currentScene = this.phaserInstance.scene.getScene("Lobby");
  }

  setScene(scene: FrontendGameScene, _data?: ClientGameState): void {
    switch (scene) {
      case "lobby":
        this.currentScene?.scene.start("Lobby");
        this.currentScene = this.phaserInstance.scene.getScene("Lobby");
        break;
      case "match":
        this.currentScene?.scene.start("Game", { gameState: this.gameState });
        this.currentScene = this.phaserInstance.scene.getScene("Game");
        break;
      case "upgrade":
        this.currentScene?.scene.start("Upgrade");
        this.currentScene = this.phaserInstance.scene.getScene("Upgrade");
        break;
      case "gameOver":
        this.currentScene?.scene.start("GameOver");
        this.currentScene = this.phaserInstance.scene.getScene("GameOver");
        break;
      default:
        break;
    }
  }
}
