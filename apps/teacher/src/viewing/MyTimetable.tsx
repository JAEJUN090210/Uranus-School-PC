import type { Mark } from "@uranus/shared/components/WeekTable";
import { changeOf, type Day, dateOf, type Lesson, moveWeek } from "@uranus/shared/week";
import { useState } from "react";
import { isPast } from "../changes/data";
import { MySubstitutions } from "../changes/MySubstitutions";
import { type Mine, SwapRequest } from "../changes/SwapRequest";
import { isPending, SWAP_WEEKS, useMySwaps } from "../changes/swaps";
import { useSession } from "../session";
import { WeekView } from "./WeekView";

/** 로그인한 교사 본인의 시간표. 수업을 누르면 다른 교사와 바꾸자고 요청할 수 있다. */
export function MyTimetable({ start }: { start?: string }) {
  const { me, reconnect } = useSession();
  const [asking, setAsking] = useState<Mine>();
  const swaps = useMySwaps().data;

  if (asking) return <SwapRequest mine={asking} onClose={() => setAsking(undefined)} />;

  const markOf = (day: Day, lesson: Lesson): Mark | undefined => {
    if (reconnect || !swaps || !isSwappable(day, lesson)) return undefined;
    const waiting = swaps.some(
      (swap) =>
        isPending(swap) &&
        [swap.requester, swap.peer].some(
          (side) => side.blockId === lesson.id && side.date === day.date,
        ),
    );
    if (waiting) return { note: "교체 요청 중" };
    return { action: "교체 요청하기", onPick: () => setAsking({ day, lesson }) };
  };
  return (
    <WeekView
      heading="내 시간표"
      name={`${me.name} 선생님`}
      view="teacher"
      query=""
      start={start}
      markOf={markOf}
      hint={reconnect ? undefined : "수업을 누르면 다른 선생님과 교체할 수 있어요."}
      below={(monday) => <MySubstitutions monday={monday} />}
    />
  );
}

/** 이동수업, 여러 교사가 함께하는 수업, 이미 바뀌었거나 일부를 삭제한 수업, 지났거나 4주가 넘는 수업은 교체할 수 없다. */
function isSwappable(day: Day, lesson: Lesson): boolean {
  const now = new Date();
  return (
    lesson.name === null &&
    lesson.classes.length === 1 &&
    lesson.sections.length === 1 &&
    lesson.sections[0]?.teachers.length === 1 &&
    !changeOf(day, lesson, "teacher") &&
    !day.removed?.some((item) => item.closure && item.id === lesson.id) &&
    !isPast(day.date, day.periods[lesson.period - 1]?.startsAt.slice(0, 5) ?? "", now) &&
    day.date <= moveWeek(dateOf(now), SWAP_WEEKS)
  );
}
