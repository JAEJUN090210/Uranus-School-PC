import { DAYS } from "@uranus/shared/days";
import type { Slot } from "./data";

export { DAYS };

/** 이어진 교시를 묶어 "월1, 금5-7"처럼 적는다. */
export function formatSlots(slots: Slot[]): string {
  return DAYS.flatMap((name, index) => {
    const periods = slots
      .filter((slot) => slot.day === index + 1)
      .map((slot) => slot.period)
      .sort((a, b) => a - b);
    const runs: [number, number][] = [];
    for (const period of periods) {
      const last = runs.at(-1);
      if (last && last[1] === period - 1) last[1] = period;
      else runs.push([period, period]);
    }
    return runs.map(([from, to]) => name + (from === to ? from : `${from}-${to}`));
  }).join(", ");
}
