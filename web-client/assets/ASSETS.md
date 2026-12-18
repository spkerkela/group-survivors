# Group Survivors art

7Soul (Henrique Lazarini, @7SoulDesign) created the character and monster sprites and the optional UI and icon packs. The field guide includes the credit. Files under `7soul/` are selected, unmodified copies from the local GameAssets library. The game reads only the project copies. Keep the pack notices with them and check the applicable terms before public distribution. The project code license does not cover these assets.

## Sprites

Source root is `packs/7soulsrpggraphics_sprites_V3/RPG Graphics Pack - Sprites/`. The original `readme.txt` is preserved as `7soul/sprites-readme.txt`. It specifies [CC BY-ND 4.0](https://creativecommons.org/licenses/by-nd/4.0/).

| Original directory            | Destination       | Selection                                      |
| ----------------------------- | ----------------- | ---------------------------------------------- |
| `Human (Front)/Full - Sheet/` | `7soul/front/`    | wizard1, knight3, rogue3                       |
| `Human (Side)/Full - Sheet/`  | `7soul/side/`     | wizard1, knight2, rogue2                       |
| `Human (Back)/Full - Sheet/`  | `7soul/back/`     | full_21, full_14, full_48                      |
| `Monster/Monsters - Sheet/`   | `7soul/monsters/` | The 26 monster numbers in `common/campaign.ts` |

All filenames are unchanged. Each row uses 16 × 16 frames from left to right. Heroes walk at eight frames per second with four frames and idle on the first frame. Right-facing movement mirrors the side sheet at runtime. Monsters loop two frames at four frames per second. Phaser loads the sheets in `web-client/assets.ts` with pixel art filtering.

## Icons and UI

Clean checkouts use original pixel art from `defaults/`. The npm client scripts run `web-client/prepare-theme.mjs` to populate the ignored `theme/` directory before Parcel starts. To use the optional commercial packs locally, copy the matching filenames from the sources below into the ignored `7soul/icons/` and `7soul/ui/` directories, then rebuild. Keep those PNGs and accompanying notices local.

The icon source is `packs/7soulsrpggraphics_iconpack_windows/7soulsrpggraphics_iconpack/Pack 1A-Renamed/`. The files under `7soul/icons/` retain their names. The first word before the underscore identifies the original subdirectory (skill, weapon, material, potion or quest). The local pack readme is preserved in `7soul/icon-readme.txt`.

The UI source is `packs/7soulsrpggraphics_uipack_windows/7soulsrpggraphics_uipack/Assets/`. The two window frames from `Windows/` and the health icon from `Hearts/` are in `7soul/ui/`. CSS slices the borders at runtime. The local readme is in `7soul/ui-readme.txt`.

Both packs included the same `Important - Read Me.pdf`, kept locally in `7soul/`. It refers to the GameDev Market Humble Bundle licensing terms. The sprite notice applies separately.

## Other artwork

`heroes.webp` and `wordmark.png` are original AI-generated pixel art (Gemini 3.1 Flash Image, text prompts only). The three hero portraits are packed left-to-right at 192 × 192 each; the wordmark is chroma-keyed and scaled. `trim.png` is an original 40 × 40 nine-slice frame. The UI and wave cues are original synthesized notes in `sound.ts`. No new commercial assets are needed.

The existing `valley.png` is an original AI-generated lobby backdrop. The five regions use procedural pixel art in `web-client/terrain.ts`. Jersey 10 is bundled locally from `@fontsource/jersey-10` under the SIL Open Font License. The rock, grave, particle pixel, fallback bat and sounds come from the existing project.
