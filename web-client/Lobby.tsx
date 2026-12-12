import { useEffect, useRef, useState } from "react";
import { stages } from "../common/campaign";
import { STARTING_WEAPONS, spellDB } from "../common/data";
import { globalEventSystem } from "./eventSystems";
import { useAppDispatch, useAppSelector } from "./hooks";
import { serverEventSystem } from "./serverEventSystem";
import { reset, set } from "./state/userNameSlice";

const heroes: Record<string, { name: string; attack: string }> = {
  missile: {
    name: "Wizard",
    attack: "Fires a magic bolt at the nearest enemy.",
  },
  damageAura: {
    name: "Knight",
    attack: "Burns all enemies within your fiery ring.",
  },
  dagger: {
    name: "Rogue",
    attack: "Hits the nearest enemy with quick throws.",
  },
};

export function Icon({ id }: { id: string }) {
  return <span aria-hidden="true" className={`icon ${id}`} />;
}

function FieldGuide() {
  const guide = useRef<HTMLDialogElement>(null);
  const regions = [...new Set(stages.map((stage) => stage.region))];
  const [region, setRegion] = useState(regions[0]);
  return (
    <>
      <button
        className="utility"
        type="button"
        onClick={() => guide.current?.showModal()}
      >
        <Icon id="book" />
        Field guide
      </button>
      <dialog ref={guide} className="frame guide" aria-labelledby="guide-title">
        <header>
          <h2 id="guide-title">Field guide</h2>
          <button
            type="button"
            className="utility"
            onClick={() => guide.current?.close()}
            aria-label="Close guide"
          >
            ×
          </button>
        </header>
        <p>
          Survive all {stages.length} waves, solo or with friends. Share your
          invite link to play together. If you fall, a surviving teammate can
          bring you back next wave.
        </p>
        <p>
          Move with WASD, arrow keys or drag on the arena. Attacks fire
          automatically. Collect gems for extra upgrades, gold to reroll and
          potions to heal. Press M in battle to toggle sound.
        </p>
        <label htmlFor="region">Campaign route</label>
        <select
          value={region}
          id="region"
          onChange={(e) => setRegion(e.target.value)}
        >
          {regions.map((name, i) => (
            <option key={name} value={name}>
              {i + 1}. {name}
            </option>
          ))}
        </select>
        {stages.map(
          (stage, i) =>
            stage.region === region && (
              <div className="guide-stage" key={stage.name}>
                <span className="index">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <h3>{stage.name}</h3>
                  <p>
                    {Object.keys(stage.enemyTable)
                      .map((type) =>
                        type.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`),
                      )
                      .join(", ")}
                  </p>
                </div>
                {stage.boss && (
                  <span className="boss">
                    <Icon id={stage.boss} />
                    Boss
                  </span>
                )}
              </div>
            ),
        )}
        <small>
          Character and monster sprites and optional UI art by 7Soul (Henrique
          Lazarini). Sprites licensed under CC BY-ND 4.0.
        </small>
      </dialog>
    </>
  );
}

function Invite() {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timeout = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timeout);
  }, [copied]);
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      window.prompt("Copy this link to invite friends", window.location.href);
    }
  }
  return (
    <button type="button" className="utility" onClick={copyLink}>
      <Icon id="scroll" />
      {copied ? "Link copied!" : "Invite friends"}
    </button>
  );
}

export default function JoinGame() {
  const dispatch = useAppDispatch();
  const { input, sanitized, error, isValid } = useAppSelector(
    (state) => state.userName,
  );
  const [locked, setLocked] = useState(false);
  const [weapon, setWeapon] = useState(STARTING_WEAPONS[0]);

  useEffect(() => {
    const disable = () => setLocked(true);
    const enable = () => {
      setLocked(false);
      dispatch(reset());
    };
    globalEventSystem.addEventListener("disableJoinUI", disable);
    globalEventSystem.addEventListener("enableJoinUI", enable);
    return () => {
      globalEventSystem.removeEventListener("disableJoinUI", disable);
      globalEventSystem.removeEventListener("enableJoinUI", enable);
    };
  }, [dispatch]);

  function join() {
    if (!isValid || locked || !serverEventSystem) return;
    serverEventSystem.dispatchEvent("join", sanitized, weapon);
    globalEventSystem.dispatchEvent("disableJoinUI");
  }

  return (
    <section className="lobby" aria-labelledby="lobby-title">
      <nav>
        <FieldGuide />
        <Invite />
      </nav>
      <h1 id="lobby-title">
        Group <span>Survivors</span>
      </h1>
      <form
        className="frame camp"
        onSubmit={(event) => {
          event.preventDefault();
          join();
        }}
      >
        <h2 className="ornament">Choose your hero</h2>
        <div className="heroes">
          {STARTING_WEAPONS.map((id) => (
            <button
              type="button"
              key={id}
              disabled={locked}
              aria-pressed={id === weapon}
              className="hero"
              onClick={() => setWeapon(id)}
            >
              <span className={`portrait ${id}`} aria-hidden="true" />
              {heroes[id].name}
            </button>
          ))}
        </div>
        <div className="starter">
          <Icon id={weapon} />
          <div>
            <select
              id="starting-weapon"
              aria-label="Starting weapon"
              value={weapon}
              disabled={locked}
              onChange={(e) => setWeapon(e.target.value)}
              aria-describedby="starting-weapon-description"
            >
              {STARTING_WEAPONS.map((id) => (
                <option key={id} value={id}>
                  {spellDB[id].name}
                </option>
              ))}
            </select>
            <p id="starting-weapon-description">{heroes[weapon].attack}</p>
          </div>
        </div>
        <label htmlFor="name">Your survivor name</label>
        <input
          autoComplete="off"
          spellCheck={false}
          id="name"
          data-testid="name"
          type="text"
          placeholder="Enter your name"
          maxLength={20}
          value={input}
          disabled={locked}
          aria-invalid={input.length > 0 && !isValid}
          aria-describedby="error"
          onChange={(event) => dispatch(set(event.target.value))}
        />
        <div id="error" data-testid="error" aria-live="polite">
          {input.length > 0 && error}
        </div>
        <button
          className="button"
          id="start"
          data-testid="start"
          type="submit"
          disabled={!isValid || locked}
        >
          {locked ? "Joining…" : "Join the fight"}
        </button>
        {locked && <p role="status">Waiting for the game…</p>}
      </form>
      <div className="hints">
        <span className="keys">
          <kbd>W</kbd>
          <kbd>A</kbd>
          <kbd>S</kbd>
          <kbd>D</kbd>
        </span>
        <span className="keyboard-hint">Move</span>
        <span className="touch-hint">Drag to move</span>
        <i />
        Auto-attack
        <i />
        {stages.length} waves
      </div>
    </section>
  );
}
