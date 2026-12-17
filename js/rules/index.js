import * as gomoku from './gomoku.js';
import * as chess from './chess.js';
import * as janggi from './janggi.js';
import * as baduk from './baduk.js';
import * as alkkagi from './alkkagi.js';
import * as orbit from './orbit.js';

export const RULES = { gomoku, chess, janggi, baduk, alkkagi, orbit };
export const canAct = (state, side, move) => {
  const r = RULES[state.game];
  return r.canAct ? r.canAct(state, side, move) : side === state.turn;
};
