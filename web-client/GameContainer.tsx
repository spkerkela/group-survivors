import { useEffect, useRef } from "react";
import { io } from "socket.io-client";
import parser from "socket.io-msgpack-parser";
import { stages } from "../common/campaign";
import EventSystem from "../common/EventSystem";
import { experienceRequiredForLevel } from "../common/shared";
import type {
  ClientGameState,
  GameOverData,
  LevelEvent,
  UpgradeEvent,
} from "../common/types";
import ClientStateMachine from "./ClientStateMachine";
import { globalEventSystem, initServerEventSystem } from "./eventSystems";
import { useAppDispatch } from "./hooks";
import PhaserMiddleware from "./phaser-middleware";
import { setServerEventSystem } from "./serverEventSystem";
import { isMuted, onSoundChange, playCue } from "./sound";
import { setActiveSpells } from "./state/activeSpellsSlice";
import { setExperience } from "./state/experienceSlice";
import {
  setArena,
  setResult,
  setState,
  setTimeLeft,
  setWave,
} from "./state/gameSlice";
import { setGold } from "./state/goldSlice";
import { setHealth } from "./state/healthSlice";
import { set } from "./state/levelSlice";
import {
  setUpgradeChoices,
  setUpgradeTimeLeft,
} from "./state/upgradeChoicesSlice";

export default function GameContainer() {
  const ref = useRef<HTMLCanvasElement>(null);
  const dispatch = useAppDispatch();

  useEffect(() => {
    // Skip game initialization if we're in a test environment
    if (
      !ref.current ||
      ("__PLAYWRIGHT_TEST__" in window && window.__PLAYWRIGHT_TEST__)
    ) {
      return;
    }

    const gameId = new URLSearchParams(window.location.search).get("game");
    const socket = io({ parser, auth: { gameId } });

    const serverEventSystem = initServerEventSystem(new EventSystem(), socket);
    setServerEventSystem(serverEventSystem);

    serverEventSystem.addEventListener(
      "update",
      ({
        player,
        wave,
        waveSecondsRemaining,
        arena,
        enemies,
      }: ClientGameState) => {
        if (arena) {
          // Reuse the local interest set for radar; don't send enemy positions twice.
          const contacts = enemies
            .filter((e) => e.alive && !e.boss)
            .map(({ x, y }) => ({ x, y }));
          dispatch(setArena({ ...arena, contacts }));
        }
        const timeRemaining = Math.ceil(waveSecondsRemaining);
        dispatch(setTimeLeft(timeRemaining));
        dispatch(setWave(wave + 1));
        dispatch(
          setHealth({
            currentHealth: player?.hp ?? 0,
            maxHealth: player?.maxHp ?? 100,
          }),
        );
        if (player != null) {
          dispatch(
            set({ level: player.level, pendingLevels: player.pendingLevels }),
          );
          dispatch(setActiveSpells(player.spells));
          const effectiveLevel = player.level + player.pendingLevels;
          const experience =
            player.experience - experienceRequiredForLevel(effectiveLevel);
          const experienceToNextLevel =
            experienceRequiredForLevel(effectiveLevel + 1) -
            experienceRequiredForLevel(effectiveLevel);

          // Clamp experience so the bar never overflows
          const clampedExperience = Math.max(
            0,
            Math.min(experience, experienceToNextLevel),
          );

          dispatch(
            setExperience({
              currentExperience: clampedExperience,
              experienceToNextLevel,
            }),
          );
          dispatch(setGold(player.gold));
        }
      },
    );
    serverEventSystem.addEventListener("level", (data: LevelEvent) => {
      if (data.player) {
        dispatch(
          set({
            level: data.player.level,
            pendingLevels: data.player.pendingLevels,
          }),
        );
        dispatch(setGold(data.player.gold));
        dispatch(setActiveSpells(data.player.spells));
      }
    });

    const showLobby = () => {
      globalEventSystem.dispatchEvent("enableJoinUI");
      dispatch(setState("lobby"));
    };
    serverEventSystem.addEventListener("preMatch", showLobby);
    serverEventSystem.addEventListener("disconnect", showLobby);
    serverEventSystem.addEventListener(
      "beginMatch",
      ({ wave }: ClientGameState) => {
        playCue(stages[wave]?.boss ? "boss" : "wave");
        dispatch(setWave(wave + 1));
        dispatch(setArena(undefined));
        dispatch(setState("match"));
      },
    );
    serverEventSystem.addEventListener("upgrade", (data: UpgradeEvent) => {
      dispatch(setState("upgrade"));
      dispatch(setUpgradeChoices(data));
    });
    serverEventSystem.addEventListener(
      "upgradeTimeLeft",
      (timeLeft: number | null) => {
        dispatch(setUpgradeTimeLeft(timeLeft));
      },
    );
    serverEventSystem.addEventListener("gameOver", (result: GameOverData) => {
      playCue(result.victory ? "victory" : "defeat");
      dispatch(setResult(result));
      dispatch(setState("gameOver"));
    });
    const frontend = new PhaserMiddleware(ref.current, serverEventSystem);
    const sm = new ClientStateMachine(serverEventSystem, frontend);
    const game = frontend.phaserInstance;
    const syncMute = () => {
      if (game?.sound) game.sound.mute = isMuted();
    };
    syncMute();
    game?.events.once("ready", syncMute);
    const unsubscribe = onSoundChange(syncMute);
    let previousTime = Date.now();
    let deltaTime = 0;

    function update() {
      const currentTime = Date.now();
      const elapsedTime = currentTime - previousTime;
      previousTime = currentTime;
      deltaTime = elapsedTime / 1000;
      sm.update(deltaTime);
      frame = requestAnimationFrame(update);
    }

    let frame = requestAnimationFrame(update);
    return () => {
      cancelAnimationFrame(frame);
      unsubscribe();
      socket.disconnect();
      game?.destroy(false);
    };
  }, [dispatch]);
  return (
    <canvas
      ref={ref}
      id="canvas"
      data-testid="canvas"
      width="800"
      height="600"
    />
  );
}
