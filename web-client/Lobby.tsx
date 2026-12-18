import { useEffect, useRef, useState } from "react";
import { stages } from "../common/campaign";
import { STARTING_WEAPONS, spellDB } from "../common/data";
import { globalEventSystem } from "./eventSystems";
import { useAppDispatch, useAppSelector } from "./hooks";
import SoundButton from "./SoundButton";
import { serverEventSystem } from "./serverEventSystem";
import { playCue } from "./sound";
import { set } from "./state/userNameSlice";

// A fast way to jump into a shared run without a keyboard.
const names = [
  "Ember",
  "Rowan",
  "Aster",
  "Ash",
  "Briar",
  "Hazel",
  "Reed",
  "Sage",
  "Pip",
  "Finn",
  "Wren",
  "Ivy",
];
function rollName(current: string) {
  const options = names.filter((n) => n !== current);
  return options[Math.floor(Math.random() * options.length)];
}

const heroes: Record<string, { name: string; attack: string }> = {
  missile: {
    name: "Wizard",
    attack: "Fires a powerful bolt at the nearest enemy.",
  },
  damageAura: {
    name: "Knight",
    attack: "Burns all enemies within your fiery ring.",
  },
  dagger: {
    name: "Rogue",
    attack: "Throws fast daggers with deadly critical hits.",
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
        onClick={() => {
          playCue("select");
          guide.current?.showModal();
        }}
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
          automatically. Moving pulls in loot from further away. Nearby
          teammates share gem XP. Save gold to reroll upgrades and use potions
          to heal.
        </p>
        <p>
          On the map, gold marks you, blue marks allies and red marks enemies.
          The red diamond is the boss. Sidestep charge arrows and leave red
          circles before they fill. Survive to earn an upgrade. Press M to
          toggle sound.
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
      playCue("select");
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

let lastHero = STARTING_WEAPONS[0];

export default function JoinGame() {
  const dispatch = useAppDispatch();
  const { input, sanitized, error, isValid } = useAppSelector(
    (state) => state.userName,
  );
  const [locked, setLocked] = useState(false);
  const [weapon, setWeapon] = useState(lastHero);
  const previous = useAppSelector((state) => state.game.result);
  function selectHero(id: string) {
    setWeapon(id);
    playCue("select");
  }

  useEffect(() => {
    const disable = () => setLocked(true);
    const enable = () => setLocked(false);
    globalEventSystem.addEventListener("disableJoinUI", disable);
    globalEventSystem.addEventListener("enableJoinUI", enable);
    return () => {
      globalEventSystem.removeEventListener("disableJoinUI", disable);
      globalEventSystem.removeEventListener("enableJoinUI", enable);
    };
  }, []);

  function join() {
    if (!isValid || locked || !serverEventSystem) return;
    lastHero = weapon;
    playCue("confirm");
    serverEventSystem.dispatchEvent("join", sanitized, weapon);
    globalEventSystem.dispatchEvent("disableJoinUI");
  }

  return (
    <section className="lobby" aria-labelledby="lobby-title">
      <div className="valley" aria-hidden="true">
        <div className="campfire" />
        <div className="motes" />
        <div className={`camper ${weapon}`} />
      </div>
      <nav>
        <FieldGuide />
        <div className="lobby-actions">
          <Invite />
          <SoundButton />
        </div>
      </nav>
      <h1 id="lobby-title">Group Survivors</h1>
      <form
        className="frame camp"
        onSubmit={(event) => {
          event.preventDefault();
          join();
        }}
      >
        <div className="selection">
          <h2 className="ornament">Choose your hero</h2>
          <div className="heroes">
            {STARTING_WEAPONS.map((id) => (
              <button
                type="button"
                key={id}
                disabled={locked}
                aria-pressed={id === weapon}
                className="hero"
                onClick={() => selectHero(id)}
              >
                <span className={`portrait ${id}`} aria-hidden="true" />
                <span className="class-name">{heroes[id].name}</span>
              </button>
            ))}
          </div>
          <div className="starter">
            <Icon key={weapon} id={weapon} />
            <div>
              <select
                id="starting-weapon"
                aria-label="Starting weapon"
                value={weapon}
                disabled={locked}
                onChange={(e) => selectHero(e.target.value)}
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
        </div>
        <div className="entry">
          <label htmlFor="name">Your survivor name</label>
          <div className="name-field">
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
            <button
              type="button"
              className="roll"
              disabled={locked}
              aria-label="Random name"
              title="Random name"
              onClick={() => {
                dispatch(set(rollName(input)));
                playCue("roll");
              }}
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 16 16"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M1 3h2V1h10v2h2v10h-2v2H3v-2H1zM4 4v2h2V4zm6 0v2h2V4zM7 7v2h2V7zm-3 3v2h2v-2zm6 0v2h2v-2z"
                />
              </svg>
            </button>
          </div>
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
            {locked ? "Joining…" : previous ? "Fight again" : "Join the fight"}
          </button>
          {locked && <p role="status">Waiting for the game…</p>}
        </div>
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
