import { expect, test } from "@playwright/test";
import type Phaser from "phaser";
import { monsterSprites } from "../common/campaign";

declare global {
  interface Window {
    testRenderer: Phaser.Game;
  }
}

// Unlike the regular page fixture, this boots the real Phaser renderer.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    let phaser: typeof Phaser;
    Object.defineProperty(window, "Phaser", {
      configurable: true,
      get: () => phaser,
      set(value: typeof Phaser) {
        phaser = value;
        value.Game = new Proxy(value.Game, {
          construct(target, args) {
            const game = Reflect.construct(target, args);
            window.testRenderer = game;
            return game;
          },
        });
      },
    });
  });
  await page.goto("/");
  await page.waitForFunction(() => window.testRenderer?.isBooted);
});

test("heroes equip their visible skill and the whole roster loads in Phaser", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Field guide" }).click();
  await page.getByLabel("Campaign route").selectOption("The Void");
  await expect(page.getByText("Eclipse End")).toBeVisible();
  await page.getByRole("button", { name: "Close guide" }).click();
  await page.getByRole("button", { name: "Knight" }).click();
  await expect(page.getByLabel("Starting weapon")).toHaveValue("damageAura");
  await page.getByTestId("name").fill("Dawn");
  await page.getByTestId("start").click();
  await expect(page.locator(".active-spell-card .damageAura")).toBeVisible();
  await page.waitForFunction(() =>
    window.testRenderer.scene
      .getScene("Game")
      .children.list.some((child) => child.getData("hero") === "knight"),
  );
  const missing = await page.evaluate(
    (types) =>
      types.filter((type) => {
        const game = window.testRenderer;
        return (
          !game.textures.exists(type) ||
          game.anims.get(type)?.frames.length !== 2
        );
      }),
    Object.keys(monsterSprites),
  );
  expect(missing).toEqual([]);
});

test("sound controls persist, leave typing alone and mute Phaser in battle", async ({
  page,
}) => {
  const name = page.getByTestId("name");
  await name.pressSequentially("Mira");
  await expect(name).toHaveValue("Mira");
  await page.getByRole("button", { name: "Mute sound" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Enable sound" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Random name" }).click();
  await page.getByTestId("start").click();
  await expect(page.locator(".arena-map .self")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.testRenderer.sound.mute))
    .toBe(true);
  await page.keyboard.press("m");
  await expect
    .poll(() => page.evaluate(() => window.testRenderer.sound.mute))
    .toBe(false);
});

test("Phaser menu scenes stay free of placeholder text and align with the UI", async ({
  page,
}) => {
  for (const name of ["Lobby", "Upgrade", "GameOver"]) {
    await page.evaluate((name) => window.testRenderer.scene.start(name), name);
    await page.waitForFunction(
      (name) => window.testRenderer.scene.isActive(name),
      name,
    );
    expect(
      await page.evaluate(
        (name) =>
          window.testRenderer.scene
            .getScene(name)
            .children.list.filter(
              (child): child is Phaser.GameObjects.Text =>
                child.type === "Text",
            )
            .map((child) => child.text),
        name,
      ),
    ).toEqual([]);
  }
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const canvas = await page.locator("#canvas").boundingBox();
    const ui = await page.locator("#ui").boundingBox();
    expect(canvas).toEqual(ui);
    expect(canvas?.width).toBeLessThan(width);
    expect(
      await page
        .locator(".game-stage")
        .evaluate((el) => getComputedStyle(el).position),
    ).toBe("relative");
  }
});
