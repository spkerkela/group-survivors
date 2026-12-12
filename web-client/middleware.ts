import { SERVER_UPDATE_RATE } from "../common/constants";
import { auraRadius, spellDB } from "../common/data";
import type EventSystem from "../common/EventSystem";
import type {
  ClientGameState,
  Enemy,
  PickUp,
  Player,
  Position,
  Projectile,
  StaticObject,
} from "../common/types";

function updateSpellEmitters(
  p: Player,
  instantiated: Phaser.GameObjects.GameObject,
) {
  const emitter = instantiated.getData(
    "auraEmitter",
  ) as Phaser.GameObjects.Particles.ParticleEmitter;

  if (!emitter) return;

  const aura = instantiated.getData("aura") as Phaser.GameObjects.Graphics;
  const radius = p.spells.damageAura
    ? auraRadius(spellDB.damageAura, p.level, p.powerUps.damageAura)
    : 0;
  if (instantiated.getData("auraRadius") === radius) return;

  aura.clear().setVisible(radius > 0);
  emitter.stop().killAll();
  if (radius > 0) {
    // The permanent disk, not individual decorative flames, marks damage range.
    aura.fillStyle(0xff5a12, 0.16).fillCircle(0, 0, radius);
    aura.lineStyle(4, 0xff4a0a, 0.5).strokeCircle(0, 0, radius - 2);
    aura.lineStyle(1, 0xffcc55, 0.95).strokeCircle(0, 0, radius - 0.5);
    const area = new Phaser.Geom.Circle(0, 0, radius);
    emitter.setEmitZone({
      source: {
        getRandomPoint: (point) => Object.assign(point, area.getRandomPoint()),
      },
      type: "random",
    });
    emitter.setDeathZone({ source: area, type: "onLeave" });
    emitter.start();
    emitter.emitParticle(32);
  }
  instantiated.setData("auraRadius", radius);
}

export function instantiatePlayer(
  scene: Phaser.Scene,
  player: Player,
): Phaser.GameObjects.GameObject {
  const playerContainer = scene.add
    .container(player.x, player.y)
    .setName(player.id);
  // Spells retain insertion order when the server restores a build.
  const starter = Object.keys(player.spells)[0];
  const hero =
    starter === "damageAura"
      ? "knight"
      : starter === "dagger"
        ? "rogue"
        : "player";
  const playerSprite = scene.add.sprite(0, 0, hero).setOrigin(0.5, 0.5);
  playerContainer.setData("hero", hero).setDepth(3);
  playerContainer.add(playerSprite);
  const playerText = scene.add
    .text(0, -16, player.screenName, {
      fontFamily: "Arial, sans-serif",
      fontSize: "8px",
      resolution: 3,
      color:
        scene.data.get("gameState")?.id === player.id ? "#ffdc75" : "#ccfaff",
      stroke: "#13101e",
      strokeThickness: 2,
    })
    .setOrigin(0.5, 0.5)
    .setShadow(0, 1, "#13101e", 1, true, true);
  playerContainer.add(playerText);
  playerContainer.setData("text", playerText);
  playerContainer.setData("type", "player");
  const aura = scene.add.graphics();
  if (!scene.textures.exists("aura-flame")) {
    const flame = scene.add.graphics();
    flame.fillStyle(0xff5511).fillTriangle(0, 12, 3, 0, 8, 12);
    flame.fillStyle(0xffbb33).fillTriangle(2, 12, 5, 4, 7, 12);
    flame.fillStyle(0xffee99).fillTriangle(3, 12, 4, 7, 5, 12);
    flame.generateTexture("aura-flame", 8, 12);
    flame.destroy();
  }
  const flames = scene.add.particles("aura-flame");
  // Local-space particles move with the damage area, never leaving a false trail.
  playerContainer.addAt(
    [aura, flames, scene.add.ellipse(0, 7, 15, 4, 0x0b081a, 0.55)],
    0,
  );
  playerContainer.setData("model", playerSprite);
  const emitter = flames.createEmitter({
    on: false,
    blendMode: "ADD",
    lifespan: { min: 250, max: 550 },
    frequency: 30,
    quantity: 4,
    speedX: { min: -4, max: 4 },
    speedY: { min: -18, max: -8 },
    alpha: { start: 0.85, end: 0 },
    scale: { start: 0.65, end: 0 },
    reserve: 100,
  });
  playerContainer.setData("aura", aura);
  playerContainer.setData("auraEmitter", emitter);
  updateSpellEmitters(player, playerContainer);
  return playerContainer;
}

export function updatePlayer(
  player: Phaser.GameObjects.GameObject,
  serverPlayer: Player,
) {
  const scene = player.scene;
  const container = player as Phaser.GameObjects.Container;
  const sprite = container.getData("model") as Phaser.GameObjects.Sprite;
  // Ignore sub-pixel tween settling so idle players don't keep walking.
  if (
    Math.hypot(serverPlayer.x - container.x, serverPlayer.y - container.y) > 0.1
  ) {
    const dx = serverPlayer.x - container.x;
    const dy = serverPlayer.y - container.y;
    const sideways = Math.abs(dx) >= Math.abs(dy);
    const key =
      container.getData("hero") + (sideways ? "-side" : dy < 0 ? "-back" : "");
    sprite.setFlipX(sideways && dx > 0);
    sprite.play({ key, repeat: -1, frameRate: 8 }, true);
  } else {
    sprite.stop().setFrame(0);
  }
  scene.add.tween({
    targets: player,
    x: serverPlayer.x,
    y: serverPlayer.y,
    duration: SERVER_UPDATE_RATE,
    ease: "Power1",
  });
  updateSpellEmitters(serverPlayer, player);
}

export function destroyPlayer(player: Phaser.GameObjects.GameObject) {
  player.getData("bar")?.destroy();
  player.destroy();
}

// Share burst emitters for the entire wave, even with hundreds of drops and hits.
function burst(scene: Phaser.Scene, key: string, tint: number) {
  let manager = scene.children.getByName(
    key,
  ) as Phaser.GameObjects.Particles.ParticleEmitterManager;
  if (!manager) {
    manager = scene.add.particles("white-pixel").setName(key).setDepth(4);
    manager.createEmitter({
      on: false,
      blendMode: "ADD",
      lifespan: 240,
      speed: { min: 16, max: 65 },
      alpha: { start: 1, end: 0 },
      scale: { start: 2, end: 0 },
      tint,
    });
  }
  return manager.emitters.first;
}

export function instantiateEnemy(
  scene: Phaser.Scene,
  enemy: Enemy,
): Phaser.GameObjects.Sprite {
  const sprite = scene.add.sprite(enemy.x, enemy.y, enemy.type);
  sprite.play({ key: enemy.type, repeat: -1 });
  sprite.setData("type", "enemy").setName(enemy.id);
  if (enemy.boss) {
    const bar = scene.add.graphics().setDepth(5);
    sprite.setScale(2).setDepth(1).setData("healthBar", bar);
    sprite.once("destroy", () => bar.destroy());
  }
  const hits = burst(scene, "hits", 0xffad5a);
  sprite.on("takeDamage", () => hits.explode(8, sprite.x, sprite.y));
  return sprite;
}

export function instantiatePickUp(scene: Phaser.Scene, pickUp: PickUp) {
  const sprite = scene.add
    .sprite(pickUp.x, pickUp.y, pickUp.visual)
    .setData("type", "pickup")
    .setName(pickUp.id)
    .setScale(0.75)
    .setDepth(-1);
  const sparkle = burst(scene, "sparkle", 0x9feafa);
  sprite.once("destroy", () => {
    if (scene.sys.isActive()) sparkle.explode(6, sprite.x, sprite.y);
  });
  return sprite;
}

export function instantiateProjectile(
  scene: Phaser.Scene,
  projectile: Projectile,
) {
  const { x, y } = projectile.direction;
  const sprite = scene.add
    .sprite(projectile.x, projectile.y, projectile.spellId)
    .setName(projectile.id)
    .setData("type", "projectile")
    .setDepth(2);
  // Native heading of each projectile icon in eighths of a turn.
  const heading: Record<string, number> = {
    missile: 3,
    dagger: -3,
    fireball: 1,
    frostFan: -1,
    venom: -2,
  };
  const offset = heading[projectile.spellId];
  if (offset !== undefined)
    sprite.setRotation(Math.atan2(y, x) - (offset * Math.PI) / 4);
  if (!["voidOrb", "fireball"].includes(projectile.spellId))
    sprite.setScale(0.75);
  return sprite;
}

export function simpleDestroy(gameObject: Phaser.GameObjects.GameObject) {
  gameObject.destroy();
}

export function instantiateStaticObject(
  scene: Phaser.Scene,
  staticObject: StaticObject,
) {
  const newStaticObject = scene.add.sprite(
    staticObject.x,
    staticObject.y,
    staticObject.type,
  );
  newStaticObject.setDepth(-1);
  newStaticObject.setName(staticObject.id);
  newStaticObject.setOrigin(0.5, 0.5);
  newStaticObject.setData("type", "staticObject");
  return newStaticObject;
}

export function simpleUpdate(
  gameObject: Phaser.GameObjects.GameObject,
  obj: Position,
) {
  if (
    gameObject instanceof Phaser.GameObjects.Sprite &&
    gameObject.x === obj.x &&
    gameObject.y === obj.y
  )
    return;
  const scene = gameObject.scene;
  scene.add.tween({
    targets: gameObject,
    x: obj.x,
    y: obj.y,
    duration: SERVER_UPDATE_RATE,
    ease: "Power1",
  });
}

export function updateGameObject<T extends Position>(
  scene: Phaser.Scene,
  id: string,
  obj: T,
  instantiateFn: (scene: Phaser.Scene, obj: T) => Phaser.GameObjects.GameObject,
  updateFn: (
    gameObject: Phaser.GameObjects.GameObject,
    obj: T,
  ) => void = simpleUpdate,
): Phaser.GameObjects.GameObject | null {
  const gameObject = scene.children.getByName(id);
  if (gameObject instanceof Phaser.GameObjects.GameObject) {
    updateFn(gameObject, obj);
    return gameObject;
  }
  if (gameObject == null) {
    return instantiateFn(scene, obj);
  }
  return null;
}

export function removeInvalidGameObjects(
  scene: Phaser.Scene,
  type: string,
  validIds: string[],
  destroyFn: (
    gameObject: Phaser.GameObjects.GameObject,
  ) => void = simpleDestroy,
) {
  scene.children.each((child) => {
    if (
      child instanceof Phaser.GameObjects.GameObject &&
      child.getData("type") === type &&
      !validIds.includes(child.name)
    ) {
      destroyFn(child);
    }
  });
}

export function updateMiddleWare(gameState: ClientGameState, mw: Middleware) {
  gameState.players.forEach((p) => {
    mw.updatePlayer(p);
  });

  const playerIds = gameState.players.map((p) => p.id);
  // remove players that are no longer in the game
  mw.removeInvalidGameObjects("player", playerIds);

  for (const enemy of gameState.enemies) mw.updateEnemy(enemy);
  const enemyIds = gameState.enemies.map((e) => e.id);
  mw.removeInvalidGameObjects("enemy", enemyIds);

  for (const pickup of gameState.pickUps) mw.updatePickUp(pickup);
  const pickUpIds = gameState.pickUps.map((g) => g.id);
  mw.removeInvalidGameObjects("pickup", pickUpIds);
  gameState.projectiles.forEach((p) => {
    mw.updateProjectile(p);
  });

  const projectileIds = gameState.projectiles.map((p) => p.id);
  mw.removeInvalidGameObjects("projectile", projectileIds);

  gameState.staticObjects.forEach((s) => {
    mw.updateStaticObject(s);
  });

  const staticObjectIds = gameState.staticObjects.map((s) => s.id);
  mw.removeInvalidGameObjects("staticObject", staticObjectIds);
}

export type FrontendGameScene = "lobby" | "match" | "upgrade" | "gameOver";

export interface GameFrontend {
  init(initialGameState: ClientGameState, serverEventSystem: EventSystem): void;

  update(gameState: ClientGameState): void;

  setScene(scene: FrontendGameScene): void;
}

export interface Middleware {
  flashWhite(id: string): void;

  showDamage(amount: number, position: Position, color: string): void;

  showDamageToTarget(targetId: string, amount: number, color: string): void;

  instantiatePlayer(player: Player): void;

  updatePlayer(player: Player): void;

  updatePlayerLevel(player: Player): void;

  destroyPlayer(playerId: string): void;

  instantiateEnemy(enemy: Enemy): void;

  updateEnemy(enemy: Enemy): void;

  instantiatePickUp(pickUp: PickUp): void;

  updatePickUp(pickUp: PickUp): void;

  instantiateProjectile(projectile: Projectile): void;

  updateProjectile(projectile: Projectile): void;

  instantiateStaticObject(staticObject: StaticObject): void;

  updateStaticObject(staticObject: StaticObject): void;

  removeInvalidGameObjects(type: string, validIds: string[]): void;
}
