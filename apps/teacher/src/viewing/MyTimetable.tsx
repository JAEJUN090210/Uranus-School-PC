import type { Mark } from "@uranus/shared/components/WeekTable";
import { changeOf, type Day, dateOf, type Lesson, moveWeek } from "@uranus/shared/week";
import { useState } from "react";
import { isPast } from "../changes/data";
import { LessonActions } from "../changes/LessonActions";
import { MakeupRequest } from "../changes/MakeupRequest";
import { MyChanges } from "../changes/MyChanges";
import { type ChangeRequest, useMyRequests } from "../changes/requests";
import { type Mine, SwapRequest } from "../changes/SwapRequest";
import { isPending, SWAP_WEEKS, useMySwaps } from "../changes/swaps";
import { useSession } from "../session";
import { useDirectory } from "./data";
import { WeekView } from "./WeekView";

/** 누른 것에 따라 하고 있는 일. */
type Doing =
  { name: "choosing" | "swapping"; mine: Mine } | { name: "makeup"; date: string; period: number };

/**
 * 로그인한 교사 본인의 시간표. 수업을 누르면 교체를 요청하거나 대강을 부탁하고, 빈칸을 누르면 보강을
 * 신청한다.
 */
export function MyTimetable({ start }: { start?: string }) {
  const { me, reconnect } = useSession();
  const [doing, setDoing] = useState<Doing>();
  /** 신청하는 화면을 닫으면 보던 주로 돌아온다. */
  const [week, setWeek] = useState(start);
  const directory = useDirectory().data;
  const swaps = useMySwaps().data;
  const requests = useMyRequests().data;
  const open = (next: Doing, date: string) => {
    setWeek(date);
    setDoing(next);
  };
  const close = () => setDoing(undefined);

  if (doing?.name === "swapping") {
    return <SwapRequest mine={doing.mine} onClose={close} />;
  }
  if (doing?.name === "makeup" && directory?.teacherId) {
    return <MakeupRequest {...doing} teacherId={directory.teacherId} onClose={close} />;
  }

  // 불러오지 못했으면 이미 요청한 수업인지 알 수 없으므로 누를 수 없게 한다.
  const ready = !reconnect && swaps && requests && directory?.teacherId;
  const name = directory?.teachers.find(({ id }) => id === directory.teacherId)?.name;
  const isRequested = (kind: ChangeRequest["kind"], date: string, period: number) =>
    requests?.some(
      (item) =>
        item.kind === kind &&
        isPending(item) &&
        item.requester.id === directory?.teacherId &&
        item.date === date &&
        item.period <= period &&
        period < item.period + item.length,
    );
  const isOver = (day: Day, startsAt = "") => isPast(day.date, startsAt.slice(0, 5), new Date());

  const markOf = (day: Day, lesson: Lesson): Mark | undefined => {
    if (!ready || isOver(day, day.periods[lesson.period - 1]?.startsAt) || !isMine(lesson, name))
      return undefined;
    const swapping = swaps.some(
      (swap) =>
        isPending(swap) &&
        [swap.requester, swap.peer].some(
          (side) => side.blockId === lesson.id && side.date === day.date,
        ),
    );
    if (swapping) return { note: "교체 요청 중" };
    if (isRequested("SUBSTITUTION", day.date, lesson.period)) return { note: "대강 신청 중" };
    return {
      action: "바꾸기",
      onPick: () => open({ name: "choosing", mine: { day, lesson } }, day.date),
    };
  };
  const emptyMarkOf = (day: Day, period: number, startsAt: string): Mark | undefined => {
    if (!ready || isOver(day, startsAt)) return undefined;
    if (isRequested("MAKEUP", day.date, period)) return { note: "보강 신청 중" };
    return {
      action: "보강 신청하기",
      onPick: () => open({ name: "makeup", date: day.date, period }, day.date),
    };
  };
  return (
    <>
      <WeekView
        heading="내 시간표"
        name={`${me.name} 선생님`}
        view="teacher"
        query=""
        start={week}
        markOf={markOf}
        emptyMarkOf={emptyMarkOf}
        hint={reconnect ? undefined : "수업이나 빈칸을 누르면 교체, 대강, 보강을 신청할 수 있어요."}
        below={(monday) => <MyChanges monday={monday} />}
      />
      {doing?.name === "choosing" && (
        <LessonActions
          mine={doing.mine}
          swappable={isSwappable(doing.mine.day, doing.mine.lesson)}
          onSwap={() => setDoing({ ...doing, name: "swapping" })}
          onClose={close}
        />
      )}
    </>
  );
}

/** 보강과 다른 교사 대신 하는 수업은 바꿀 수 없다. */
const isMine = (lesson: Lesson, name: string | undefined) =>
  !lesson.makeup &&
  lesson.sections.every(
    ({ originalTeachers }) => !originalTeachers || (name && originalTeachers.includes(name)),
  );

/** 이동수업, 여러 교사가 함께하는 수업, 이미 바뀌었거나 일부를 삭제한 수업, 4주가 넘는 수업은 교체할 수 없다. */
function isSwappable(day: Day, lesson: Lesson): boolean {
  return (
    lesson.name === null &&
    lesson.classes.length === 1 &&
    lesson.sections.length === 1 &&
    lesson.sections[0]?.teachers.length === 1 &&
    !changeOf(day, lesson, "teacher") &&
    !day.removed?.some((item) => item.closure && item.id === lesson.id) &&
    day.date <= moveWeek(dateOf(new Date()), SWAP_WEEKS)
  );
}
