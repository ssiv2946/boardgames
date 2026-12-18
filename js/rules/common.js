export const clone = (s) => JSON.parse(JSON.stringify(s));

/**
 * 게임 종료 표시. winner: 이긴 자리 번호(0~3) | null(무승부)
 * extra: { winners: [이긴 자리들], label: '이긴 쪽 이름' } — 팀전처럼 이긴 사람이 여럿일 때
 */
export function finish(state, winner, reason, extra = {}) {
  state.over = { winner, reason, ...extra };
  return state;
}
