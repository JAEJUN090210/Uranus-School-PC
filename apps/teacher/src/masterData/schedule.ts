import type { Schedule } from "./data";

export interface Pattern {
  startsAt: string;
  lesson: number;
  rest: number;
  /** 이 교시가 끝나면 점심시간이다. 0이면 점심시간이 없다. */
  lunchAfter: number;
  lunch: number;
  count: number;
}

export type Period = Schedule["periods"][number];

const toMinutes = (time: string) => {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  return hour * 60 + minute;
};

const toTime = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** 규칙대로 모든 교시의 시각을 채운다. 자정을 넘으면 undefined이다. */
export function fillPeriods(pattern: Pattern): Period[] | undefined {
  const periods: Period[] = [];
  let start = toMinutes(pattern.startsAt);
  for (let number = 1; number <= pattern.count; number++) {
    const end = start + pattern.lesson;
    if (end >= 24 * 60) return undefined;
    periods.push({ startsAt: toTime(start), endsAt: toTime(end) });
    start = end + (number === pattern.lunchAfter ? pattern.lunch : pattern.rest);
  }
  return periods;
}

/** 시각이 비었거나, 끝나는 시각이 이르거나, 앞 교시와 겹치는 교시. */
export const invalidPeriods = (periods: Period[]): number[] =>
  periods.flatMap((period, index) => {
    const previous = periods[index - 1];
    const wrong =
      !period.startsAt ||
      !period.endsAt ||
      period.startsAt >= period.endsAt ||
      (previous !== undefined && period.startsAt < previous.endsAt);
    return wrong ? [index] : [];
  });
