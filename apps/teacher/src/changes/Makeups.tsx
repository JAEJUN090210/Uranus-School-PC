import { ActionButton } from "@seed-design/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ConfirmDialog } from "@uranus/shared/components/ConfirmDialog";
import { FormField } from "@uranus/shared/components/FormField";
import { Notice } from "@uranus/shared/components/Notice";
import { SelectField } from "@uranus/shared/components/SelectField";
import { useToast } from "@uranus/shared/components/Toast";
import { useNow } from "@uranus/shared/useNow";
import { covers, currentMonday, dateOf, longestPeriods } from "@uranus/shared/week";
import { type FormEvent, useState } from "react";
import { request } from "../api";
import { useGuard, useUnsaved } from "../components/UnsavedGuard";
import { useSubjects } from "../masterData/data";
import master from "../masterData/MasterData.module.css";
import shared from "../masterData/RecordScreen.module.css";
import { messageOf } from "../messages";
import { useDirectory, useWeek } from "../viewing/data";
import styles from "./Changes.module.css";
import { isPast, isWeekend, type Makeup, placeOf, useMakeups, usePeriods } from "./data";
import { NO_RANGE, PeriodRange, type Range } from "./PeriodRange";

/** 정한 날짜의 빈 시간에 수업을 한 번 더 넣는다. */
export function Makeups() {
  const makeups = useMakeups();
  const [cancelling, setCancelling] = useState<Makeup>();
  return (
    <>
      <header className={master.header}>
        <div className={master.title}>
          <h1 className="screenTitle">보강</h1>
        </div>
      </header>
      <div className={master.content}>
        <div className={shared.layout}>
          <section className={shared.card} aria-label="앞으로의 보강">
            <h2 className="t6Bold">앞으로의 보강</h2>
            {makeups.error ? <Notice tone="critical">{messageOf(makeups.error)}</Notice> : null}
            {makeups.data?.length === 0 && (
              <p className={`t5Regular ${shared.empty}`}>넣어 둔 보강이 없어요.</p>
            )}
            {makeups.data && makeups.data.length > 0 && (
              <table className={`${shared.table} ${styles.table}`}>
                <thead>
                  <tr>
                    {["언제", "수업", "교사", "교실", "사유"].map((header) => (
                      <th key={header} scope="col" className="t3Medium">
                        {header}
                      </th>
                    ))}
                    <th scope="col" aria-label="취소" />
                  </tr>
                </thead>
                <tbody>
                  {makeups.data.map((item) => (
                    <tr key={item.id}>
                      <th scope="row" className="t4Bold">
                        {placeOf(item)}
                      </th>
                      <td className="t4Regular">
                        {item.schoolClass} {item.lesson}
                      </td>
                      <td className="t4Regular">{item.teacher.name}</td>
                      <td className="t4Regular">{item.room ?? "정하지 않음"}</td>
                      <td className="t4Regular">{item.reason}</td>
                      <td>
                        <ActionButton
                          variant="neutralWeak"
                          size="small"
                          aria-label={`${placeOf(item)} 보강 취소`}
                          onClick={() => setCancelling(item)}
                        >
                          취소
                        </ActionButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <section className={shared.card} aria-label="보강 넣기">
            <MakeupForm />
          </section>
        </div>
      </div>
      {cancelling && <CancelDialog makeup={cancelling} onClose={() => setCancelling(undefined)} />}
    </>
  );
}

interface Draft {
  date: string;
  /** "1-2" */
  schoolClass: string;
  teacherId: string;
  subjectId: string;
  roomId: string;
  range: Range;
  reason: string;
}

/** 교사가 자신이 할 보강을 신청할 때 정해져 있는 것. */
interface Asking {
  teacherId: string;
  date: string;
  period: number;
  onChange: (at: { date: string; schoolClass: string }) => void;
  onSent: () => void;
  onCancel: () => void;
}

/** 관리자가 보강을 넣는다. asking이 있으면 교사가 자신의 보강을 신청한다. */
export function MakeupForm({ asking }: { asking?: Asking }) {
  const now = useNow();
  const toast = useToast();
  const queries = useQueryClient();
  const directory = useDirectory();
  const { leave } = useGuard();
  const allSubjects = useSubjects(!asking).data;
  const subjects = asking ? directory.data?.subjects : allSubjects;
  const [initial, setInitial] = useState<Draft>(() => ({
    date: asking?.date ?? dateOf(new Date()),
    schoolClass: "",
    teacherId: asking?.teacherId ?? "",
    subjectId: "",
    roomId: "",
    range: asking ? { first: asking.period, last: asking.period } : NO_RANGE,
    reason: "",
  }));
  const [draft, setDraft] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  useUnsaved(JSON.stringify(draft) !== JSON.stringify(initial));

  const { date, range } = draft;
  const [grade, number] = draft.schoolClass.split("-");
  const valid = date !== "" && !isWeekend(date);
  const termPeriods = usePeriods(date, !asking);
  // 반, 교사, 교실이 모두 비어 있는 교시만 고를 수 있게 한다.
  const day = valid ? date : undefined;
  const classLessons = useWeekOf(day, number && `grade=${grade}&number=${number}`).lessons;
  const teacher = useWeekOf(day, draft.teacherId && `teacherId=${draft.teacherId}`);
  const roomLessons = useWeekOf(day, draft.roomId && `roomId=${draft.roomId}`).lessons;
  // 학기의 교시는 관리자만 읽을 수 있어서, 교사는 시간표에서 가장 늦게 끝나는 날의 교시를 쓴다.
  const periods = asking ? teacher.periods : termPeriods;
  const problemOf = (period: number) => {
    const taken = (lessons: typeof classLessons) =>
      lessons.some((lesson) => covers(lesson, period));
    if (isPast(date, periods[period - 1]?.startsAt.slice(0, 5) ?? "", now)) return "지난 시간";
    if (taken(classLessons)) return "반 수업";
    if (taken(teacher.lessons)) return "교사 수업";
    if (taken(roomLessons)) return "교실 사용";
    return undefined;
  };

  const saving = useMutation({
    mutationFn: () =>
      request<unknown>("POST", asking ? "/teacher/requests/makeup" : "/admin/makeups", {
        date,
        ...lengthOf(range),
        grade: Number(grade),
        number: Number(number),
        subjectId: draft.subjectId,
        ...(asking ? {} : { teacherId: draft.teacherId }),
        roomId: draft.roomId || null,
        reason: draft.reason,
      }),
    onSuccess: async () => {
      if (asking) {
        asking.onSent();
        await queries.invalidateQueries();
        toast("보강을 신청했어요. 관리자가 승인하면 시간표에 반영돼요");
        return;
      }
      // 같은 반이나 교사의 보강을 이어서 넣기 쉽게 나머지는 그대로 둔다.
      const next = { ...draft, range: NO_RANGE };
      setInitial(next);
      setDraft(next);
      setSubmitted(false);
      await queries.invalidateQueries();
      toast(`${placeOf({ date, ...lengthOf(range) })} 보강을 넣었어요`);
    },
  });
  const change = (part: Partial<Draft>) => {
    saving.reset();
    const next = { ...draft, ...part };
    setDraft(next);
    asking?.onChange(next);
  };
  // 날짜나 반을 바꾸면 골라 둔 교시에 다른 수업이 있을 수 있다.
  const clash =
    range.first > 0 &&
    Array.from({ length: lengthOf(range).length }, (_, index) => range.first + index).some(
      problemOf,
    );
  const missing =
    !valid || !draft.schoolClass || !draft.teacherId || !draft.subjectId || !range.first;
  const noReason = asking !== undefined && !draft.reason.trim();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (!missing && !clash && !noReason && !saving.isPending) saving.mutate();
  };
  const pickable = (value: string, label: string, items: { id: string; name: string }[]) => [
    ...(value ? [] : [{ value: "", label }]),
    ...items.map(({ id, name }) => ({ value: id, label: name })),
  ];
  const classes = (directory.data?.classes ?? []).map((item) => {
    const name = `${item.grade}-${item.number}`;
    return { id: name, name };
  });

  return (
    <form className={shared.form} onSubmit={submit} noValidate>
      <h2 className="t6Bold">{asking ? "보강 신청" : "보강 넣기"}</h2>
      <FormField
        label="날짜"
        type="date"
        value={date}
        onValueChange={(value) => change({ date: value })}
        error={date !== "" && !valid ? "주말에는 넣을 수 없어요." : undefined}
      />
      <div className={styles.range}>
        <SelectField
          label="학급"
          value={draft.schoolClass}
          options={pickable(draft.schoolClass, "골라 주세요", classes)}
          onValueChange={(schoolClass) => change({ schoolClass })}
        />
        {!asking && (
          <SelectField
            label="교사"
            value={draft.teacherId}
            options={pickable(draft.teacherId, "골라 주세요", directory.data?.teachers ?? [])}
            onValueChange={(teacherId) => change({ teacherId })}
          />
        )}
        <SelectField
          label="과목"
          value={draft.subjectId}
          options={pickable(draft.subjectId, "골라 주세요", subjects ?? [])}
          onValueChange={(subjectId) => change({ subjectId })}
        />
        <SelectField
          label="교실"
          value={draft.roomId}
          options={[
            { value: "", label: "정하지 않음" },
            ...(directory.data?.rooms ?? []).map(({ id, name }) => ({ value: id, label: name })),
          ]}
          onValueChange={(roomId) => change({ roomId })}
        />
      </div>
      <PeriodRange
        value={range}
        periods={valid ? periods : []}
        problemOf={problemOf}
        onValueChange={(next) => change({ range: next })}
      />
      <FormField
        label="사유"
        maxLength={200}
        value={draft.reason}
        onValueChange={(reason) => change({ reason })}
        description={
          asking ? "관리자에게만 보여요." : "쓰지 않아도 돼요. 관리자와 그 교사에게만 보여요."
        }
        error={submitted && noReason ? "사유를 써 주세요." : undefined}
      />
      {clash ? (
        <Notice tone="critical">고른 교시에 다른 수업이 있어요.</Notice>
      ) : (
        submitted &&
        missing && (
          <Notice tone="critical">
            {asking
              ? "날짜, 학급, 과목, 교시를 골라 주세요."
              : "날짜, 학급, 교사, 과목, 교시를 골라 주세요."}
          </Notice>
        )
      )}
      {saving.error ? <Notice tone="critical">{messageOf(saving.error)}</Notice> : null}
      <div className={shared.actions}>
        {asking && (
          <ActionButton
            type="button"
            variant="neutralWeak"
            size="large"
            onClick={() => leave(asking.onCancel)}
          >
            그만두기
          </ActionButton>
        )}
        <ActionButton type="submit" variant="brandSolid" size="large" loading={saving.isPending}>
          {asking ? "신청하기" : "보강 넣기"}
        </ActionButton>
      </div>
    </form>
  );
}

const lengthOf = ({ first, last }: Range) => ({ period: first, length: last - first + 1 });

/** 그 날의 수업과 그 주의 교시. query는 누구의 것인지이고, 아직 고르지 않았으면 비어 있다. */
function useWeekOf(date: string | undefined, query: string | undefined) {
  const monday = date ? currentMonday(new Date(`${date}T00:00`)) : "";
  const week = useWeek(date && query ? query : undefined, monday).data;
  return {
    lessons: week?.days.find((day) => day.date === date)?.lessons ?? [],
    periods: week ? longestPeriods(week) : [],
  };
}

function CancelDialog({ makeup, onClose }: { makeup: Makeup; onClose: () => void }) {
  const toast = useToast();
  const queries = useQueryClient();
  const deleting = useMutation({
    mutationFn: () => request<null>("DELETE", `/admin/makeups/${makeup.id}`),
    onSuccess: async () => {
      await queries.invalidateQueries();
      toast("보강을 취소했어요");
      onClose();
    },
  });
  return (
    <ConfirmDialog
      title="보강을 취소할까요?"
      confirm="보강 취소하기"
      cancel="그대로 두기"
      pending={deleting.isPending}
      onConfirm={() => deleting.mutate()}
      onCancel={onClose}
    >
      {deleting.error ? (
        messageOf(deleting.error)
      ) : (
        <>
          {placeOf(makeup)}
          <br />
          {makeup.schoolClass} {makeup.lesson} ({makeup.teacher.name})
        </>
      )}
    </ConfirmDialog>
  );
}
