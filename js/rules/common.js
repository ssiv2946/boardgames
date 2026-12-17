export const clone = (s) => JSON.parse(JSON.stringify(s));

/** 게임 종료 표시. winner: 0(선) | 1(후) | null(무승부) */
export function finish(state, winner, reason) {
  state.over = { winner, reason };
  return state;
}
