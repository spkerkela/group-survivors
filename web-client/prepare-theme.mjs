import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";

const root = new URL("./assets/", import.meta.url);
const theme = new URL("theme/", root);
mkdirSync(theme, { recursive: true });

// Parcel resolves image URLs at build time. Prefer privately installed art
// for each slot, with a complete original theme for clean checkouts.
for (const name of readdirSync(new URL("defaults/", root))) {
  if (!name.endsWith(".png")) continue;
  const folder = /^(heart|window)/.test(name) ? "ui" : "icons";
  const local = new URL(`7soul/${folder}/${name}`, root);
  const fallback = new URL(`defaults/${name}`, root);
  copyFileSync(existsSync(local) ? local : fallback, new URL(name, theme));
}
