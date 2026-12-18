import { stages } from "../common/campaign";
import { GAME_HEIGHT, GAME_WIDTH } from "../common/constants";
import type { Position } from "../common/types";
import { useAppSelector } from "./hooks";

const width = 480,
  height = 360;
// Center on the survivor; keep distant teammates and bosses pinned to the rim.
function marker(center: Position, point: Position) {
  const x = (point.x - center.x) / width;
  const y = (point.y - center.y) / height;
  const scale = Math.max(0.5, Math.abs(x), Math.abs(y));
  return {
    left: `${50 + (x * 50) / scale}%`,
    top: `${50 + (y * 50) / scale}%`,
  };
}

export default function ArenaMap() {
  const arena = useAppSelector((state) => state.game.arena);
  const wave = useAppSelector((state) => state.game.wave);
  if (!arena) return null;
  const { self, boss, allies, contacts } = arena;
  const center = self ?? { x: GAME_WIDTH / 2, y: GAME_HEIGHT / 2 };
  const view = `${center.x - width / 2} ${center.y - height / 2} ${width} ${height}`;
  const dots = contacts
    .map((p) => `M${Math.round(p.x)} ${Math.round(p.y)}h1`)
    .join("");
  const name = stages[wave - 1]?.boss?.replace(/[A-Z]/g, (c) => ` ${c}`);
  return (
    <>
      <div
        className="arena-map"
        role="img"
        aria-label={`Arena map · ${allies.length} allies${boss ? ` and ${name}` : ""}`}
      >
        <div>
          <svg aria-hidden="true" viewBox={view} preserveAspectRatio="none">
            <rect
              width={GAME_WIDTH}
              height={GAME_HEIGHT}
              fill="#35656e"
              fillOpacity=".22"
              stroke="#fdcc73"
              strokeWidth="5"
            />
            <path
              d={dots}
              stroke="#ff8577"
              strokeWidth="14"
              strokeLinecap="round"
            />
          </svg>
          {allies.map((ally, index) => (
            // There are no IDs in the position-only map feed. Dots have no state.
            // biome-ignore lint/suspicious/noArrayIndexKey: positional markers
            <i key={index} className="ally" style={marker(center, ally)} />
          ))}
          {boss && <i className="foe" style={marker(center, boss)} />}
          {self && <i className="self" style={marker(center, self)} />}
        </div>
      </div>
      {boss && name && (
        <div className="boss-meter">
          <span>
            {name} · {boss.health}%
          </span>
          <div className="bar-outer">
            <div className="bar-inner" style={{ width: `${boss.health}%` }} />
          </div>
        </div>
      )}
    </>
  );
}
