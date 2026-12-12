import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { GameOverData } from "../../common/types";

export type UiState = "lobby" | "match" | "upgrade" | "gameOver";

export const gameSlice = createSlice({
  name: "game",
  initialState: {
    state: "lobby" as UiState,
    timeLeft: 0,
    wave: 0,
    result: null as GameOverData | null,
  },
  reducers: {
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

export const { setResult, setState, setTimeLeft, setWave } = gameSlice.actions;
export default gameSlice.reducer;
