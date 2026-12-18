import { useCallback, useEffect, useEffectEvent, useState } from "react";
import { stages } from "../common/campaign";
import { MAX_ACTIVE_SPELLS, spellDB } from "../common/data";
import type { PowerUp } from "../common/types";
import ArenaMap from "./ArenaMap";
import { useAppSelector } from "./hooks";
import JoinGame, { Icon } from "./Lobby";
import SoundButton from "./SoundButton";
import { serverEventSystem } from "./serverEventSystem";
import { playCue, toggleSound } from "./sound";

export default function UI() {
  const screen = useAppSelector((state) => state.game.state);
  useEffect(() => {
    const mute = (e: KeyboardEvent) => {
      if (
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        e.key.toLowerCase() === "m" &&
        !(e.target instanceof HTMLInputElement && e.target.type === "text")
      ) {
        toggleSound();
      }
    };
    window.addEventListener("keydown", mute);
    return () => window.removeEventListener("keydown", mute);
  }, []);
  const ui = (() => {
    switch (screen) {
      case "lobby":
        return <JoinGame />;
      case "match":
        return <MatchUI />;
      case "upgrade":
        return <Upgrade />;
      case "gameOver":
        return <GameOver />;
      default:
        return <JoinGame />;
    }
  })();
  return (
    <div id="ui" data-screen={screen}>
      {ui}
    </div>
  );
}

function GameOver() {
  const { result, wave } = useAppSelector((state) => state.game);
  const level = useAppSelector((state) => state.level.level);
  const gold = useAppSelector((state) => state.gold.gold);
  return (
    <section className="frame game-over" aria-labelledby="game-over-title">
      <Icon id={result?.victory ? "diamond" : "skull"} />
      <h2 id="game-over-title">{result?.victory ? "Victory!" : "Game Over"}</h2>
      <p>
        Wave {wave} of {stages.length} · {stages[wave - 1]?.name}
      </p>
      <Route wave={wave} />
      <div className="run-totals">
        <div>
          <strong>{result?.monstersKilled ?? 0}</strong>Party kills
        </div>
        <div>
          <strong>{level}</strong>Level
        </div>
        <div>
          <strong>{gold}</strong>Gold
        </div>
      </div>
      <ActiveSpells />
      <p role="status" className="waiting-note">
        Returning to the lobby shortly…
      </p>
    </section>
  );
}

function Route({ wave }: { wave: number }) {
  return (
    <div className="route" aria-hidden="true">
      {stages.map((stage, i) => (
        <i
          key={stage.name}
          className={`${i < wave ? "reached" : ""} ${stage.boss ? "gate" : ""}`}
        />
      ))}
    </div>
  );
}

function formatTime(seconds: number) {
  const wholeSeconds = Math.max(0, Math.floor(seconds));
  return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, "0")}`;
}

function SpellPowerUp({
  powerUp,
  spellId,
}: {
  powerUp: PowerUp | null;
  spellId: string;
}) {
  const spell = spellDB[spellId];
  const level = useAppSelector((state) => state.activeSpells.spells[spellId]);
  if (!powerUp) {
    return (
      <span className="power-up-card">
        <span className="power-up-card-spell">{spell.name}</span>
        <span className="power-up-card-title">New weapon</span>
        <span className="power-up-card-value">Unlock</span>
        <span className="power-up-card-description">{spell.description}</span>
      </span>
    );
  }
  const powerUpTitle = (() => {
    switch (powerUp.type) {
      case "damage":
        return "Damage";
      case "cooldown":
        return "Cooldown";
      case "range":
        return "Range";
      case "additionalCast":
        return "Additional Cast";
    }
  })();

  const valueAsPercentage = Number((powerUp.value * 100).toFixed(2));
  const description = ((spellName: string) => {
    switch (powerUp.type) {
      case "damage":
        return `Increases ${spellName} damage by ${valueAsPercentage}%`;
      case "cooldown":
        return `Reduces the cooldown of ${spellName} by ${valueAsPercentage}%`;
      case "range":
        return `Increases the range of ${spellName} by ${valueAsPercentage}%`;
      case "additionalCast":
        return `Increases the number of ${spellName} casts by ${powerUp.value}`;
    }
  })(spell.name);

  return (
    <span className="power-up-card">
      <span className="power-up-card-spell">{spell.name}</span>
      <span className="power-up-card-title">
        {powerUpTitle}
        {level && ` · Lv. ${level} → ${level + 1}`}
      </span>
      <span className="power-up-card-value">
        {powerUp.type === "cooldown" ? "−" : "+"}
        {powerUp.type === "additionalCast"
          ? powerUp.value
          : `${valueAsPercentage}%`}
      </span>
      <span className="power-up-card-description">{description}</span>
    </span>
  );
}

function Loadout() {
  const weapons = useAppSelector((state) => state.activeSpells.spells);
  const ids = Object.keys(weapons);
  if (!ids.length) return null;
  return (
    <div className="build">
      <span className="used">
        Weapons {ids.length}/{MAX_ACTIVE_SPELLS}
      </span>
      {ids.map((id) => (
        <span key={id} title={`${spellDB[id].name} · Lv. ${weapons[id]}`}>
          <Icon id={id} />
        </span>
      ))}
    </div>
  );
}

function Upgrade() {
  const wave = useAppSelector((state) => state.game.wave);
  const { choices, remaining, rerollCost, timeLeft } = useAppSelector(
    (state) => state.upgradeChoices,
  );
  const { gold } = useAppSelector((state) => state.gold);
  useEffect(() => playCue("clear"), []);
  const [confirmed, setConfirmed] = useState(false);
  const [rerolling, setRerolling] = useState(false);
  const focusLevel = useCallback((fieldset: HTMLFieldSetElement | null) => {
    fieldset?.focus();
  }, []);
  const choiceGroup = choices[0];
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    setSelected((previous) =>
      choices[0]?.some((choice) => choice.id === previous) ? previous : null,
    );
    setConfirmed(false);
    setRerolling(false);
  }, [choices]);

  function handleSelect(upgradeId: string) {
    if (confirmed || rerolling) return;
    setSelected(upgradeId);
    playCue("select");
  }

  function handleConfirm() {
    if (confirmed || rerolling || (choices.length > 0 && !selected)) return;
    const selectedChoices = choices.map((group) =>
      group.find((choice) => choice.id === selected),
    );
    if (selectedChoices.every(Boolean) && serverEventSystem) {
      serverEventSystem.dispatchEvent("upgradeSelection", selectedChoices);
      playCue("confirm");
      setConfirmed(true);
    }
  }

  function handleReroll() {
    if (
      !confirmed &&
      !rerolling &&
      choiceGroup &&
      serverEventSystem &&
      gold >= rerollCost
    ) {
      playCue("roll");
      setRerolling(true);
      serverEventSystem.dispatchEvent("upgradeReroll", 0);
    }
  }

  const shortcut = useEffectEvent((event: KeyboardEvent) => {
    if (
      confirmed ||
      rerolling ||
      event.repeat ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return;
    if (/^[1-4]$/.test(event.key)) {
      const choice = choiceGroup?.[Number(event.key) - 1];
      if (choice) {
        handleSelect(choice.id);
        document
          .querySelectorAll<HTMLInputElement>(".upgrade-choice-wrapper input")
          [Number(event.key) - 1]?.focus();
      }
    } else if (
      event.key === "Enter" &&
      !(event.target instanceof HTMLButtonElement)
    ) {
      event.preventDefault();
      handleConfirm();
    }
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => shortcut(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <section className="frame upgrade-ui" aria-labelledby="upgrade-title">
      <header className="upgrade-ui-header">
        <div>
          <p className="eyebrow">
            {wave ? `Wave ${wave} cleared` : "Between waves"}
          </p>
          <h2 id="upgrade-title">Choose an upgrade</h2>
          <p className="muted">
            {choices.length
              ? `Next up · ${stages[wave]?.name}`
              : "No upgrades this round. Ready for another wave?"}
          </p>
        </div>
        {timeLeft !== null && (
          <div
            className={timeLeft <= 10 ? "timer-chip urgent" : "timer-chip"}
            role="timer"
            aria-label="Upgrade time remaining"
          >
            <span>Time to choose</span>
            <strong>{formatTime(timeLeft)}</strong>
          </div>
        )}
      </header>
      <Route wave={wave} />
      <div className="upgrade-toolbar">
        <span className="upgrade-ui-gold">
          <Icon id="gold" />
          Gold: {gold}
        </span>
        <Loadout />
        <button
          type="button"
          className="upgrade-reroll-btn secondary-button"
          disabled={
            confirmed || rerolling || gold < rerollCost || choices.length === 0
          }
          onClick={handleReroll}
        >
          {rerolling ? "Rerolling…" : `Reroll · ${rerollCost} Gold`}
        </button>
      </div>
      <div className="upgrade-sets">
        {choiceGroup && (
          <fieldset
            ref={focusLevel}
            tabIndex={-1}
            key={choiceGroup.map((choice) => choice.id).join(",")}
            className="upgrade-level-section"
            disabled={confirmed || rerolling}
          >
            <legend className="upgrade-level-title">
              {remaining} {remaining === 1 ? "upgrade" : "upgrades"} remaining
            </legend>
            <div className="upgrade-choices-row">
              {choiceGroup.map((data, index) => (
                <label
                  key={data.id}
                  className={`upgrade-choice-wrapper ${selected === data.id ? "selected" : ""}`}
                >
                  <input
                    type="radio"
                    name="upgrade"
                    value={data.id}
                    checked={selected === data.id}
                    onChange={() => handleSelect(data.id)}
                  />
                  <kbd>{index + 1}</kbd>
                  <Icon id={data.spellId} />
                  <SpellPowerUp powerUp={data.powerUp} spellId={data.spellId} />
                  <span className="choice-state" aria-hidden="true">
                    {selected === data.id ? "✓ Selected" : "Select boost"}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </div>
      <footer className="upgrade-footer">
        {!confirmed && choiceGroup && (
          <span className="keyboard-hint muted">
            Press 1–{choiceGroup.length} to select · Enter to confirm
          </span>
        )}
        <div role="status" className="waiting-note">
          {confirmed &&
            (remaining > 1
              ? "Loading next upgrade…"
              : "Waiting for other players…")}
        </div>
        <button
          type="button"
          className="upgrade-confirm-btn button"
          disabled={confirmed || rerolling || (choices.length > 0 && !selected)}
          onClick={handleConfirm}
        >
          {confirmed
            ? remaining > 1
              ? "Applying upgrade…"
              : "Upgrades Confirmed"
            : remaining > 1
              ? "Next level"
              : choices.length
                ? "Confirm Upgrades"
                : "Continue"}
        </button>
      </footer>
    </section>
  );
}

function MatchUI() {
  const wave = useAppSelector((state) => state.game.wave);
  const stage = stages[wave - 1];
  const { currentHealth, maxHealth } = useAppSelector((state) => state.health);
  const starter = useAppSelector(
    (state) => Object.keys(state.activeSpells.spells)[0],
  );
  return (
    <div
      className={
        currentHealth > 0 && currentHealth <= maxHealth * 0.25
          ? "match-ui danger"
          : "match-ui"
      }
    >
      {stage && (
        <div className="stage-intro" key={wave}>
          <span className="eyebrow">
            {stage.region} · {stage.boss ? "Boss wave" : "Wave"} {wave}
          </span>
          <h2>{stage.name}</h2>
        </div>
      )}
      <div className="hud-top">
        <div className="bars">
          {starter && (
            <div className={`portrait ${starter}`} aria-hidden="true" />
          )}
          <div className="resources">
            <HealthBar />
            <ExperienceBar />
          </div>
        </div>
        <div className="wave-info">
          <div className="wave-controls">
            <MatchStatus />
            <SoundButton />
          </div>
          <ArenaMap />
        </div>
      </div>
      {currentHealth <= 0 && (
        <div role="status" className="death-notice">
          <span className="eyebrow">Hold on, survivor</span>
          <strong>You fell in battle.</strong>
          <span>Wait for the round to end. Your group fights on.</span>
        </div>
      )}
      <div className="hud-bottom">
        <div className="player-stats">
          <PlayerLevel />
          <Gold />
          <Kills />
        </div>
        <ActiveSpells />
      </div>
    </div>
  );
}

function ActiveSpells() {
  const { spells } = useAppSelector((state) => state.activeSpells);
  return (
    <section className="active-spells" aria-label="Active spells">
      {Object.entries(spells).map(([spellId, level]) => {
        const spell = spellDB[spellId];
        if (!spell) return null;
        return (
          <div key={spellId} className="active-spell-card" title={spell.name}>
            <Icon id={spellId} />
            <div className="spell-name">{spell.name}</div>
            <div className="spell-level">Lv. {level}</div>
          </div>
        );
      })}
    </section>
  );
}

function Kills() {
  const kills = useAppSelector((state) => state.game.arena?.kills ?? 0);
  return (
    <div className="kills">
      <Icon id="skull" /> <span className="stat-label">Party kills</span>{" "}
      <strong key={kills}>{kills}</strong>
    </div>
  );
}

function MatchStatus() {
  const wave = useAppSelector((state) => state.game.wave);
  const timeLeft = useAppSelector((state) => state.game.timeLeft);
  return (
    <div className="match-status">
      {wave > 0 && (
        <>
          <div id="wave">
            <span className="stat-label">{stages[wave - 1]?.name}</span>
            <strong>
              Wave {wave}/{stages.length}
            </strong>
          </div>
          <div
            id="timeRemaining"
            className={timeLeft <= 5 ? "urgent" : ""}
            role="timer"
            aria-label="Wave time remaining"
          >
            <span className="stat-label">
              {stages[wave - 1]?.boss ? "Boss wave" : "Time"}
            </span>
            <strong>{formatTime(timeLeft)}</strong>
          </div>
        </>
      )}
    </div>
  );
}

function Bar({
  current,
  max,
  label,
  kind,
}: {
  current: number;
  max: number;
  label: string;
  kind: string;
}) {
  const limit = Math.max(0, max);
  const value = Math.max(0, Math.min(current, limit));
  const percent = limit > 0 ? (value / limit) * 100 : 0;
  return (
    <div className={`resource-bar ${kind}`}>
      <div className="bar-label">
        <span>
          <Icon id={kind === "health" ? "heart" : "diamond"} />
          {label}
        </span>
        <span>
          {Math.floor(value)}/{Math.ceil(limit)}
        </span>
      </div>
      <div
        className="bar-outer"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={value}
      >
        <div className="bar-inner" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function HealthBar() {
  const { currentHealth, maxHealth } = useAppSelector((state) => state.health);
  return (
    <Bar current={currentHealth} max={maxHealth} label="Health" kind="health" />
  );
}

function ExperienceBar() {
  const { experienceToNextLevel, currentExperience } = useAppSelector(
    (state) => state.experience,
  );
  return (
    <Bar
      current={currentExperience}
      max={experienceToNextLevel}
      label="Experience"
      kind="experience"
    />
  );
}

function PlayerLevel() {
  const { level, pendingLevels } = useAppSelector((state) => state.level);
  return (
    <div className="player-level">
      <span className="stat-label">Level</span> <strong>{level}</strong>
      {pendingLevels > 0 && (
        <span
          className="pending-levels"
          title="Upgrades available after this wave"
        >
          +{pendingLevels} pending
        </span>
      )}
    </div>
  );
}
function Gold() {
  const gold = useAppSelector((state) => state.gold);
  return (
    <div id="gold">
      <Icon id="gold" />
      <span className="stat-label">Gold</span>{" "}
      <strong key={gold.gold}>{gold.gold}</strong>
    </div>
  );
}
