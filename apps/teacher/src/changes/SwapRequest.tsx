import { ActionButton } from "@seed-design/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormField } from "@uranus/shared/components/FormField";
import { Notice } from "@uranus/shared/components/Notice";
import { useToast } from "@uranus/shared/components/Toast";
import { type Mark, WeekTable } from "@uranus/shared/components/WeekTable";
import { useNow } from "@uranus/shared/useNow";
import {
  currentMonday,
  type Day,
  emptyReason,
  type Lesson,
  moveWeek,
  textOf,
  weekLabel,
} from "@uranus/shared/week";
import { type FormEvent, useState } from "react";
import { request } from "../api";
import { useGuard, useUnsaved } from "../components/UnsavedGuard";
import master from "../masterData/MasterData.module.css";
import shared from "../masterData/RecordScreen.module.css";
import { messageOf } from "../messages";
import screen from "../timetable/TimetableScreen.module.css";
import { useWeek } from "../viewing/data";
import view from "../viewing/WeekView.module.css";
import styles from "./Changes.module.css";
import { isPast, placeOf } from "./data";
import { type Option, PROBLEMS, SWAP_WEEKS, type Swap, useOptions } from "./swaps";

/** 바꾸려는 내 수업. */
export interface Mine {
  day: Day;
  lesson: Lesson;
}

/** 우리 반 시간표에서 바꿀 수업을 고르고, 사유를 적어 상대 교사에게 요청한다. */
export function SwapRequest({ mine, onClose }: { mine: Mine; onClose: () => void }) {
  const { day, lesson } = mine;
  const now = useNow();
  const { leave } = useGuard();
  const toast = useToast();
  const queries = useQueryClient();
  const thisWeek = currentMonday(now);
  const [monday, setMonday] = useState(() => currentMonday(new Date(`${day.date}T00:00`)));
  const [picked, setPicked] = useState<Option>();
  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);
  useUnsaved(picked !== undefined || reason !== "");

  const [className = ""] = lesson.classes;
  const [grade, number] = className.split("-");
  const week = useWeek(`grade=${grade}&number=${number}`, monday);
  const options = useOptions(lesson.id, day.date);
  const reasons = week.data?.days.map(emptyReason) ?? [];
  const empty = reasons.every((item) => item === reasons[0]) ? reasons[0] : undefined;
  const error = options.error ?? week.error;
  const subject = textOf(lesson, "teacher").title;

  const sending = useMutation({
    mutationFn: (peer: Option) =>
      request<Swap>("POST", "/teacher/swaps", {
        blockId: lesson.id,
        date: day.date,
        peerBlockId: peer.blockId,
        peerDate: peer.date,
        reason: reason.trim(),
      }),
    onSuccess: async (swap) => {
      onClose();
      await queries.invalidateQueries();
      toast(`${swap.peer.teacher.name} 선생님에게 교체를 요청했어요`);
    },
    // 그사이 바뀐 수업이 있을 수 있으므로 다시 확인한다.
    onError: () => queries.invalidateQueries(),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (picked && reason.trim() && !sending.isPending) sending.mutate(picked);
  };

  const markOf = (at: Day, item: Lesson): Mark => {
    if (item.id === lesson.id && at.date === day.date) return { note: "바꿀 내 수업" };
    const option = options.data?.find(
      (other) => other.blockId === item.id && other.date === at.date,
    );
    if (!option) return { tone: "none", note: options.data && whyNot(at, item, lesson, now) };
    if (option.problem) return { tone: "none", note: PROBLEMS[option.problem] };
    const chosen = picked?.blockId === item.id && picked.date === at.date;
    return {
      tone: "good",
      note: chosen ? "고른 수업" : "바꿀 수 있어요",
      picked: chosen,
      action: "고르기",
      onPick: () => {
        sending.reset();
        setPicked(option);
      },
    };
  };

  return (
    <>
      <header className={master.header}>
        <div className={master.title}>
          <div className={screen.name}>
            <button
              type="button"
              className={`t4Regular ${screen.back}`}
              onClick={() => leave(onClose)}
            >
              내 시간표
            </button>
            <h1 className="screenTitle">수업 교체 요청</h1>
          </div>
          <div className={view.buttons}>
            <ActionButton
              variant="neutralWeak"
              size="medium"
              disabled={monday <= thisWeek}
              onClick={() => setMonday(moveWeek(monday, -1))}
            >
              이전 주
            </ActionButton>
            <ActionButton
              variant="neutralWeak"
              size="medium"
              disabled={monday >= moveWeek(thisWeek, SWAP_WEEKS)}
              onClick={() => setMonday(moveWeek(monday, 1))}
            >
              다음 주
            </ActionButton>
          </div>
        </div>
      </header>
      <div className={master.content}>
        <div className={shared.layout}>
          <section className={shared.card} aria-label={`${className} 시간표`}>
            <div className={view.week}>
              <h2 className="t6Bold">{weekLabel(monday)}</h2>
              <span className="t4Regular muted">
                {grade}학년 {number}반
              </span>
              {options.data && !empty && (
                <span className={`t4Regular muted ${view.hint}`}>
                  {countLabel(options.data, monday)}
                </span>
              )}
            </div>
            {error ? <Notice tone="critical">{messageOf(error)}</Notice> : null}
            {empty && <p className={`t5Regular ${shared.empty}`}>{empty}.</p>}
            {week.data && !empty && (
              <WeekTable week={week.data} view="class" now={now} markOf={markOf} />
            )}
          </section>
          <section className={shared.card} aria-label="교체 요청">
            <form className={shared.form} onSubmit={submit} noValidate>
              <h2 className="t6Bold">교체 요청</h2>
              <dl className={`t4Regular ${styles.details}`}>
                <dt>내 수업</dt>
                <dd>
                  {placeOf({ date: day.date, period: lesson.period, length: lesson.length })}{" "}
                  {subject}
                </dd>
                <dt>바꿀 수업</dt>
                <dd>
                  {picked ? (
                    `${placeOf(picked)} ${picked.lesson} (${picked.teacher.name})`
                  ) : (
                    <span className="muted">왼쪽에서 골라 주세요</span>
                  )}
                </dd>
              </dl>
              {submitted && !picked && <Notice tone="critical">바꿀 수업을 골라 주세요.</Notice>}
              <FormField
                label="사유"
                maxLength={200}
                value={reason}
                onValueChange={(next) => {
                  sending.reset();
                  setReason(next);
                }}
                description="상대 선생님과 관리자에게만 보여요."
                error={submitted && !reason.trim() ? "사유를 써 주세요." : undefined}
              />
              {sending.error ? <Notice tone="critical">{messageOf(sending.error)}</Notice> : null}
              <div className={shared.actions}>
                <ActionButton
                  type="button"
                  variant="neutralWeak"
                  size="large"
                  onClick={() => leave(onClose)}
                >
                  그만두기
                </ActionButton>
                <ActionButton
                  type="submit"
                  variant="brandSolid"
                  size="large"
                  loading={sending.isPending}
                >
                  요청하기
                </ActionButton>
              </div>
            </form>
          </section>
        </div>
      </div>
    </>
  );
}

/** 이 주에 바꿀 수 있는 수업이 있는지, 없으면 다른 주에는 있는지 알려준다. */
function countLabel(options: Option[], monday: string): string {
  const free = options.filter((option) => !option.problem);
  if (free.length === 0) return "바꿀 수 있는 수업이 없어요.";
  const here = free.filter((o) => o.date >= monday && o.date < moveWeek(monday, 1)).length;
  if (here > 0) return `바꿀 수 있는 수업이 ${here}개 있어요.`;
  return "이 주에는 바꿀 수 있는 수업이 없어요. 다른 주를 확인해 주세요.";
}

/** 서버가 후보로 주지 않은 수업인 이유. */
function whyNot(at: Day, item: Lesson, mine: Lesson, now: Date): string {
  if (isPast(at.date, at.periods[item.period - 1]?.startsAt.slice(0, 5) ?? "", now)) {
    return "지난 수업";
  }
  if (item.makeup) return "교체할 수 없어요";
  if (item.classes.length > 1 || item.sections.length > 1) return "이동수업";
  const teachers = item.sections.flatMap((section) => section.originalTeachers ?? section.teachers);
  if (teachers.length > 1) return "교사가 여러 명";
  if (teachers.join() === mine.sections.flatMap((section) => section.teachers).join()) {
    return "내 수업";
  }
  if (item.length !== mine.length) return "수업 길이가 달라요";
  return "4주가 넘어요";
}
