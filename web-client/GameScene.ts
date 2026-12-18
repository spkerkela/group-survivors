import Phaser from "phaser";
import {
  GAME_HEIGHT,
  GAME_WIDTH,
  INVULNERABILITY_SECONDS,
  NUMBER_SCALE,
} from "../common/constants";
import type EventSystem from "../common/EventSystem";
import { randomBetweenExclusive } from "../common/random";
import type {
  ClientGameState,
  DamageEvent,
  Enemy,
  LevelEvent,
  PickUp,
  Player,
  Position,
  Projectile,
  SpellDamageEvent,
  StaticObject,
} from "../common/types";
import { ArenaFx, reducedMotion } from "./arenaFx";
import { assets, sounds, spriteSheets } from "./assets";
import { globalEventSystem } from "./eventSystems";
import {
  destroyPlayer,
  instantiateEnemy,
  instantiatePickUp,
  instantiatePlayer,
  instantiateProjectile,
  instantiateStaticObject,
  type Middleware,
  removeInvalidGameObjects,
  updateGameObject,
  updateMiddleWare,
  updatePlayer,
} from "./middleware";
import { colorFromDamageType } from "./phaser-middleware";
import { playCue } from "./sound";
import { createTerrain } from "./terrain";

export class GameScene extends Phaser.Scene implements Middleware {
  serverEventSystem: EventSystem;
  inputKeys: { [key: string]: Phaser.Input.Keyboard.Key } = {};
  constructor(serverEventSystem: EventSystem) {
    super({ key: "Game", active: false });
    this.serverEventSystem = serverEventSystem;
  }
  restartGame(data: { gameState: ClientGameState }) {
    this.scene.restart(data);
  }
  updateEnemy(enemy: Enemy): void {
    const sprite = updateGameObject(
      this,
      enemy.id,
      enemy,
      instantiateEnemy,
    ) as Phaser.GameObjects.Sprite;
    sprite.setData("chargeVector", enemy.chargeVector);
    if (enemy.boss) sprite.setData("boss", true);
  }
  updatePickUp(gem: PickUp): void {
    updateGameObject(this, gem.id, gem, instantiatePickUp);
  }
  updateStaticObject(staticObject: StaticObject): void {
    updateGameObject(
      this,
      staticObject.id,
      staticObject,
      instantiateStaticObject,
    );
  }
  updatePlayerLevel(player: Player): void {
    this.updateLevel(player);
  }
  instantiatePlayer(player: Player): void {
    instantiatePlayer(this, player);
  }
  updatePlayer(player: Player): void {
    updateGameObject(this, player.id, player, instantiatePlayer, updatePlayer);
  }
  destroyPlayer(playerId: string): void {
    const player = this.children.getByName(playerId);
    if (player instanceof Phaser.GameObjects.Container) {
      destroyPlayer(player);
    }
  }
  instantiateEnemy(enemy: Enemy): void {
    instantiateEnemy(this, enemy);
  }
  instantiatePickUp(gem: PickUp): void {
    instantiatePickUp(this, gem);
  }
  instantiateProjectile(projectile: Projectile): void {
    instantiateProjectile(this, projectile);
  }
  updateProjectile(projectile: Projectile): void {
    updateGameObject(this, projectile.id, projectile, instantiateProjectile);
  }
  instantiateStaticObject(staticObject: StaticObject): void {
    updateGameObject(
      this,
      staticObject.id,
      staticObject,
      instantiateStaticObject,
    );
  }
  removeInvalidGameObjects(type: string, validIds: string[]): void {
    removeInvalidGameObjects(
      this,
      type,
      validIds,
      type === "player" ? destroyPlayer : undefined,
    );
  }

  preload() {
    assets.forEach(({ id, url }) => {
      if (!this.textures.exists(id)) this.load.image(id, url);
    });
    spriteSheets.forEach(({ id, url }) => {
      if (!this.textures.exists(id))
        this.load.spritesheet(id, url, { frameWidth: 16, frameHeight: 16 });
    });
    sounds.forEach(({ id, url }) => {
      if (!this.cache.audio.exists(id)) this.load.audio(id, url);
    });
  }

  private fitCamera() {
    const { width, height } = this.scale.gameSize;
    // Keep all visible terrain inside the server's 800x600 interest area.
    this.cameras.main.setZoom(
      Math.max(width / 680, height / 550, Math.min(width / 410, height / 260)),
    );
  }

  private arena!: ArenaFx;
  private lastState?: ClientGameState;
  private lastSound = 0;
  private playEffect(key: string, volume: number) {
    if (this.time.now - this.lastSound < 90 || !this.cache.audio.exists(key))
      return;
    this.lastSound = this.time.now;
    this.sound.play(key, { volume, detune: randomBetweenExclusive(-150, 150) });
  }

  create(data: { gameState: ClientGameState }) {
    this.data.set("gameState", data.gameState);
    this.fitCamera();
    this.scale.on("resize", this.fitCamera, this);
    this.cameras.main.centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    if (!reducedMotion()) this.cameras.main.fadeFrom(350, 0, 0, 0);
    spriteSheets.forEach(({ id, frames }) => {
      if (this.anims.exists(id)) return;
      this.anims.create({
        key: id,
        frames: this.anims.generateFrameNumbers(id, {
          start: 0,
          end: frames - 1,
        }),
        frameRate: frames === 4 ? 8 : 4,
      });
    });
    this.inputKeys = this.input.keyboard.addKeys({
      north: Phaser.Input.Keyboard.KeyCodes.UP,
      south: Phaser.Input.Keyboard.KeyCodes.DOWN,
      west: Phaser.Input.Keyboard.KeyCodes.LEFT,
      east: Phaser.Input.Keyboard.KeyCodes.RIGHT,
      up: Phaser.Input.Keyboard.KeyCodes.W,
      down: Phaser.Input.Keyboard.KeyCodes.S,
      left: Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
    }) as { [key: string]: Phaser.Input.Keyboard.Key };

    createTerrain(this, data.gameState.wave);
    this.arena = new ArenaFx(this);
    this.lastState = undefined;
    // Keep the hero centered at the edge, with the impassable area dark.
    const outside = this.add.graphics().setDepth(-2).fillStyle(0x08091d, 0.86);
    outside
      .fillRect(-400, -300, GAME_WIDTH + 800, 300)
      .fillRect(-400, GAME_HEIGHT, GAME_WIDTH + 800, 300)
      .fillRect(-400, 0, 400, GAME_HEIGHT)
      .fillRect(GAME_WIDTH, 0, 400, GAME_HEIGHT);
    let nextShake = 0;
    const damageCallback: (data: DamageEvent) => void = ({
      amount,
      damageType,
    }) => {
      const gameState = this.data.get("gameState") as ClientGameState;
      const player = gameState.players.find((p) => p.id === gameState.id);
      if (!player) return;
      this.arena.impact(player, colorFromDamageType(damageType), false);
      this.arena.label(
        player,
        `-${Math.round(amount * NUMBER_SCALE)}`,
        "#ff7685",
        true,
        -27,
      );
      this.flashWhite(player.id);
      if (
        amount >= player.maxHp * 0.1 &&
        this.time.now >= nextShake &&
        !reducedMotion()
      ) {
        // Phaser scales offsets by viewport size and zoom. Limit heavy hits
        // to one pixel of world movement, even on large displays.
        const camera = this.cameras.main;
        camera.shake(
          40,
          1 / (Math.max(camera.width, camera.height) * camera.zoom),
        );
        nextShake = this.time.now + 1000;
      }
      this.playEffect("hit", 0.15);
    };
    this.serverEventSystem.addEventListener("damage", damageCallback);

    const spellCallBack: (s: SpellDamageEvent) => void = (data) => {
      const color = colorFromDamageType(data.damageType);

      this.showDamageToTarget(data.targetId, data.damage, color, data.critical);
      this.flashWhite(data.targetId);
      this.playEffect("hit", 0.15);
    };
    this.serverEventSystem.addEventListener("spell", spellCallBack);
    const levelCallback: (e: LevelEvent) => void = (data) => {
      const gameState = this.data.get("gameState") as ClientGameState;
      if (data.playerId !== gameState.id) return;
      globalEventSystem.dispatchEvent("level", data.player.level);
      this.updateLevel(data.player);
    };
    const cleanup = () => {
      this.scale.off("resize", this.fitCamera, this);
      this.serverEventSystem.removeEventListener("level", levelCallback);
      this.serverEventSystem.removeEventListener("spell", spellCallBack);
      this.serverEventSystem.removeEventListener("damage", damageCallback);
    };
    this.serverEventSystem.addEventListener("level", levelCallback);
    this.events.once("shutdown", cleanup);
  }

  update() {
    const gameState = this.data.get("gameState") as ClientGameState;
    const inputState = this.getInputState();
    this.serverEventSystem.dispatchEvent("move", {
      ...inputState,
      id: gameState.id,
    });
    if (gameState !== this.lastState) {
      const player = gameState.player;
      const previous = this.lastState?.player;
      if (player && previous) {
        this.arena.rewards(player, previous);
        if (player.pendingLevels > previous.pendingLevels) playCue("level");
        if (
          player.gold > previous.gold ||
          player.experience > previous.experience ||
          player.hp > previous.hp
        )
          this.playEffect("pickup", 0.2);
      }
      if (player && gameState.strike && !this.lastState?.strike)
        playCue("warning");
      this.lastState = gameState;
      updateMiddleWare(gameState, this);
    }
    const background = this.children.getByName("background");
    const player = this.getActivePlayer();
    if (
      background instanceof Phaser.GameObjects.TileSprite &&
      player instanceof Phaser.GameObjects.Container
    ) {
      background.setPosition(player.x, player.y);
      background.tilePositionX = player.x;
      background.tilePositionY = player.y;

      this.cameras.main.startFollow(player, true);
    }
    this.arena.draw(
      player instanceof Phaser.GameObjects.Container ? player : null,
      gameState.strike,
    );
  }

  showDamageToTarget(
    targetId: string,
    amount: number,
    color = "#fff6da",
    critical = false,
  ) {
    const target = this.children.getByName(targetId);
    if (target instanceof Phaser.GameObjects.Sprite) {
      this.arena.impact(target, color, critical);
      const anchor = !target.getData("boss")
        ? target
        : { x: target.x, y: target.y - 22 };
      this.showDamage(amount, anchor, color, critical);
    }
  }
  showDamage(
    amount: number,
    position: Position,
    color = "#fff6da",
    critical = false,
  ) {
    const value = Math.round(amount * NUMBER_SCALE).toLocaleString();
    this.arena.label(
      position,
      critical ? `${value}!` : value,
      critical ? "#ffe372" : color,
      critical,
    );
  }
  getInputState() {
    const keys = this.inputKeys;
    const pointer = this.input.activePointer;
    const dx = pointer.isDown ? pointer.x - pointer.downX : 0;
    const dy = pointer.isDown ? pointer.y - pointer.downY : 0;
    const x = Math.abs(dx) > Math.max(9, Math.abs(dy) * 0.4) ? dx : 0;
    const y = Math.abs(dy) > Math.max(9, Math.abs(dx) * 0.4) ? dy : 0;
    this.arena.stick(pointer, x, y);
    return {
      up: keys.up.isDown || keys.north.isDown || y < 0,
      down: keys.down.isDown || keys.south.isDown || y > 0,
      left: keys.left.isDown || keys.west.isDown || x < 0,
      right: keys.right.isDown || keys.east.isDown || x > 0,
    };
  }
  flashWhite(id: string) {
    const object = this.children.getByName(id);
    const target =
      object instanceof Phaser.GameObjects.Container
        ? object.getData("model")
        : object;
    if (
      target instanceof Phaser.GameObjects.Sprite &&
      !target.isTinted &&
      !reducedMotion()
    ) {
      target.setTintFill(0xffffff);
      this.tweens.add({
        targets: target,
        alpha: 0.6,
        duration: INVULNERABILITY_SECONDS * 300,
        ease: "Linear",
        onComplete: () => {
          target.clearTint();
          target.setAlpha(1);
        },
      });
    }
  }

  private getActivePlayer(): Phaser.GameObjects.GameObject | null {
    return this.children.getByName(this.data.get("gameState").id);
  }

  updateLevel(_serverPlayer: Player) {}
}
