import type { FixedSlot, Schedule, SchoolClass } from "./data";

const MAX_BLOCK = 4;

/** 주당 시수를 나누는 방법. 1시간씩이 먼저이고, 한 번에 이어서 하는 수업은 4시간까지 고를 수 있다. */
export function splits(hours: number): number[][] {
  const result: number[][] = [];
  const divide = (left: number, max: number, parts: number[]) => {
    if (left === 0) result.push(parts);
    for (let part = Math.min(left, max); part >= 1; part--)
      divide(left - part, part, [...parts, part]);
  };
  // 시수가 많으면 방법이 너무 많아지므로 2시간 연속까지만 보여준다.
  divide(hours, hours > 8 ? 2 : MAX_BLOCK, []);
  return result.reverse();
}

export const splitLabel = (blocks: number[]) =>
  blocks.every((block) => block === 1)
    ? "1시간씩"
    : blocks.length === 1
      ? `${blocks[0]}시간 연속`
      : blocks.join("+");

/** 고른 학급이 모두 수업하는 교시 안에서, 길이만큼 이어서 할 수 있는 시작 위치. */
export function possibleStarts(
  length: number,
  classes: SchoolClass[],
  schedule: Schedule | undefined,
): { day: number; period: number }[] {
  const days = classes.map(
    (item) =>
      schedule?.grades.find((grade) => grade.grade === item.grade)?.periodsByDay ?? [0, 0, 0, 0, 0],
  );
  return [1, 2, 3, 4, 5].flatMap((day) => {
    const last = Math.min(...days.map((periods) => periods[day - 1] ?? 0));
    if (!Number.isFinite(last)) return [];
    return Array.from({ length: Math.max(0, last - length + 1) }, (_, index) => ({
      day,
      period: index + 1,
    }));
  });
}

/** 나누는 방법이나 학급을 바꿔 더는 맞지 않는 고정 시간을 뺀다. */
export const keepValidSlots = (
  slots: FixedSlot[],
  blocks: number[],
  classes: SchoolClass[],
  schedule: Schedule | undefined,
): FixedSlot[] =>
  slots.filter((slot) => {
    const length = blocks[slot.block];
    return (
      length !== undefined &&
      possibleStarts(length, classes, schedule).some(
        (start) => start.day === slot.day && start.period === slot.period,
      )
    );
  });
