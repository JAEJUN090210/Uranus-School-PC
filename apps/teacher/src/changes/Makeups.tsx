import { ActionButton } from "@seed-design/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ConfirmDialog } from "@uranus/shared/components/ConfirmDialog";
import { FormField } from "@uranus/shared/components/FormField";
import { Notice } from "@uranus/shared/components/Notice";
import { SelectField } from "@uranus/shared/components/SelectField";
import { useToast } from "@uranus/shared/components/Toast";
import { useNow } from "@uranus/shared/useNow";
import { covers, currentMonday, dateOf } from "@uranus/shared/week";
import { type FormEvent, useState } from "react";
import { request } from "../api";
import { useUnsaved } from "../components/UnsavedGuard";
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

function MakeupForm() {
  const now = useNow();
  const toast = useToast();
  const queries = useQueryClient();
  const directory = useDirectory();
  const subjects = useSubjects();
  const [initial, setInitial] = useState<Draft>(() => ({
    date: dateOf(new Date()),
    schoolClass: "",
    teacherId: "",
    subjectId: "",
    roomId: "",
    range: NO_RANGE,
    reason: "",
  }));
  const [draft, setDraft] = useState(initial);
  const [missing, setMissing] = useState(false);
  useUnsaved(JSON.stringify(draft) !== JSON.stringify(initial));

  const { date, range } = draft;
  const [grade, number] = draft.schoolClass.split("-");
  const valid = date !== "" && !isWeekend(date);
  const periods = usePeriods(date);
  // 반, 교사, 교실이 모두 비어 있는 교시만 고를 수 있게 한다.
  const day = valid ? date : undefined;
  const classLessons = useLessonsOn(day, number && `grade=${grade}&number=${number}`);
  const teacherLessons = useLessonsOn(day, draft.teacherId && `teacherId=${draft.teacherId}`);
  const roomLessons = useLessonsOn(day, draft.roomId && `roomId=${draft.roomId}`);
  const problemOf = (period: number) => {
    const taken = (lessons: typeof classLessons) =>
      lessons.some((lesson) => covers(lesson, period));
    if (isPast(date, periods[period - 1]?.startsAt.slice(0, 5) ?? "", now)) return "지난 시간";
    if (taken(classLessons)) return "반 수업";
    if (taken(teacherLessons)) return "교사 수업";
    if (taken(roomLessons)) return "교실 사용";
    return undefined;
  };

  const saving = useMutation({
    mutationFn: () =>
      request<Makeup>("POST", "/admin/makeups", {
        date,
        period: range.first,
        length: range.last - range.first + 1,
        grade: Number(grade),
        number: Number(number),
        subjectId: draft.subjectId,
        teacherId: draft.teacherId,
        roomId: draft.roomId || null,
        reason: draft.reason,
      }),
    onSuccess: async (saved) => {
      // 같은 반이나 교사의 보강을 이어서 넣기 쉽게 나머지는 그대로 둔다.
      const next = { ...draft, range: NO_RANGE };
      setInitial(next);
      setDraft(next);
      await queries.invalidateQueries();
      toast(`${placeOf(saved)} 보강을 넣었어요`);
    },
  });
  const change = (part: Partial<Draft>) => {
    saving.reset();
    setMissing(false);
    // 비어 있는 시간이 달라지므로 교시는 다시 고른다.
    const moved =
      "date" in part || "schoolClass" in part || "teacherId" in part || "roomId" in part;
    setDraft((current) => ({ ...current, ...(moved ? { range: NO_RANGE } : {}), ...part }));
  };
  const ready = valid && draft.schoolClass && draft.teacherId && draft.subjectId && range.first;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setMissing(!ready);
    if (ready && !saving.isPending) saving.mutate();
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
      <h2 className="t6Bold">보강 넣기</h2>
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
        <SelectField
          label="교사"
          value={draft.teacherId}
          options={pickable(draft.teacherId, "골라 주세요", directory.data?.teachers ?? [])}
          onValueChange={(teacherId) => change({ teacherId })}
        />
        <SelectField
          label="과목"
          value={draft.subjectId}
          options={pickable(draft.subjectId, "골라 주세요", subjects.data ?? [])}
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
        description="쓰지 않아도 돼요. 관리자와 그 교사에게만 보여요."
      />
      {missing && <Notice tone="critical">날짜, 학급, 교사, 과목, 교시를 골라 주세요.</Notice>}
      {saving.error ? <Notice tone="critical">{messageOf(saving.error)}</Notice> : null}
      <div className={shared.actions}>
        <ActionButton type="submit" variant="brandSolid" size="large" loading={saving.isPending}>
          보강 넣기
        </ActionButton>
      </div>
    </form>
  );
}

/** 그 날의 수업. query는 누구의 수업인지이고, 아직 고르지 않았으면 비어 있다. */
function useLessonsOn(date: string | undefined, query: string | undefined) {
  const monday = date ? currentMonday(new Date(`${date}T00:00`)) : "";
  const week = useWeek(date && query ? query : undefined, monday);
  return week.data?.days.find((day) => day.date === date)?.lessons ?? [];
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
