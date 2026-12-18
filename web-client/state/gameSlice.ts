import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { ArenaSummary, GameOverData, Position } from "../../common/types";

type Radar = ArenaSummary & { contacts: Position[] };

export type UiState = "lobby" | "match" | "upgrade" | "gameOver";

export const gameSlice = createSlice({
  name: "game",
  initialState: {
    state: "lobby" as UiState,
    timeLeft: 0,
    wave: 0,
    result: null as GameOverData | null,
    arena: undefined as Radar | undefined,
  },
  reducers: {
    setArena: (state, action: PayloadAction<Radar | undefined>) => {
      state.arena = action.payload;
    },
    setResult: (state, action: PayloadAction<GameOverData>) => {
      state.result = action.payload;
    },
    setState: (state, action: PayloadAction<UiState>) => {
      state.state = action.payload;
    },
    setTimeLeft: (state, action: PayloadAction<number>) => {
      state.timeLeft = action.payload;
    },
    setWave: (state, action: PayloadAction<number>) => {
      state.wave = action.payload;
    },
  },
});

export const { setArena, setResult, setState, setTimeLeft, setWave } =
  gameSlice.actions;
export default gameSlice.reducer;
