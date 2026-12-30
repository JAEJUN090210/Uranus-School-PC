import type { Timetable } from "./data";

/** 지금까지의 결과를 알려준다. */
export function progressText(timetable: Pick<Timetable, "status" | "hardPenalty">): string {
  if (timetable.status === "QUEUED") return "차례를 기다리고 있어요. 곧 시작해요.";
  if (timetable.hardPenalty === null) return "수업을 놓을 자리를 찾고 있어요.";
  if (timetable.hardPenalty > 0)
    return `꼭 지킬 조건 중 ${timetable.hardPenalty}건을 아직 못 지켰어요.`;
  return "꼭 지킬 조건은 모두 지켰어요. 수업을 더 고르게 나누고 있어요.";
}

/** 정한 시간 중 지나간 비율과 남은 시간. 더 나아지지 않으면 서버가 일찍 끝낼 수 있다. */
export function timeLeft(
  timetable: Pick<Timetable, "status" | "minutes" | "startedAt">,
  now: number,
): { ratio: number; text: string } {
  if (timetable.status !== "RUNNING" || !timetable.startedAt) {
    return { ratio: 0, text: `시작하면 최대 ${timetable.minutes}분 걸려요` };
  }
  const total = timetable.minutes * 60_000;
  const passed = Math.min(total, Math.max(0, now - Date.parse(timetable.startedAt)));
  const minutes = Math.ceil((total - passed) / 60_000);
  return {
    ratio: passed / total,
    text: minutes > 0 ? `최대 ${minutes}분 남았어요` : "곧 끝나요",
  };
}
