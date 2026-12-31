import { ActionButton, Badge } from "@seed-design/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ConfirmDialog } from "@uranus/shared/components/ConfirmDialog";
import { FormField } from "@uranus/shared/components/FormField";
import { Notice } from "@uranus/shared/components/Notice";
import { SelectField } from "@uranus/shared/components/SelectField";
import { useToast } from "@uranus/shared/components/Toast";
import { useNow } from "@uranus/shared/useNow";
import { currentMonday, dateOf, emptyReason } from "@uranus/shared/week";
import { type FormEvent, useState } from "react";
import { request } from "../api";
import { useGuard, useUnsaved } from "../components/UnsavedGuard";
import master from "../masterData/MasterData.module.css";
import shared from "../masterData/RecordScreen.module.css";
import { messageOf } from "../messages";
import { useDirectory, useWeek } from "../viewing/data";
import styles from "./Changes.module.css";
import {
  dayLabel,
  isPast,
  type Person,
  periodLabel,
  placeOf,
  type Row,
  rowsOf,
  type Substitution,
  useSubstitutions,
} from "./data";

const NONE = { value: "", label: "교사를 골라 주세요" };

const isWeekend = (date: string) => [0, 6].includes(new Date(`${date}T00:00`).getDay());

/** 수업할 수 없는 교사의 수업을 다른 교사에게 맡긴다. */
export function Substitutions() {
  const now = useNow();
  const directory = useDirectory();
  const [date, setDate] = useState(() => dateOf(new Date()));
  const [teacherId, setTeacherId] = useState("");
  /** 고른 수업의 blockId. */
  const [picked, setPicked] = useState<string>();
  const { leave } = useGuard();

  const teachers = directory.data?.teachers ?? [];
  const teacher = teachers.find((item) => item.id === teacherId);
  const valid = date !== "" && !isWeekend(date);
  const week = useWeek(
    teacher && valid ? `teacherId=${teacher.id}` : undefined,
    valid ? currentMonday(new Date(`${date}T00:00`)) : "",
  );
  const day = week.data?.days.find((item) => item.date === date);
  const assigned = useSubstitutions(valid ? date : undefined);
  const upcoming = useSubstitutions();

  const rows = day && teacher ? rowsOf(day, teacher.name) : undefined;
  const substitutionOf = (row: Row) =>
    assigned.data?.find((item) => item.blockId === row.lesson.id && item.teacher.id === teacherId);
  const selected = rows?.find((row) => row.lesson.id === picked && !row.covering);
  const error = directory.error ?? week.error ?? assigned.error;
  const reason = !valid ? "주말에는 수업이 없어요" : day && emptyReason(day);

  const search = (next: { date?: string; teacherId?: string; picked?: string }) =>
    leave(() => {
      setDate(next.date ?? date);
      setTeacherId(next.teacherId ?? teacherId);
      setPicked(next.picked);
    });
  /** 맡긴 뒤에는 아직 맡기지 않은 다음 수업으로 넘어간다. */
  const next = (done: Row) =>
    setPicked(
      rows?.find(
        (row) =>
          row.lesson.id !== done.lesson.id &&
          !row.covering &&
          !substitutionOf(row) &&
          !isPast(date, row.startsAt, now),
      )?.lesson.id ?? done.lesson.id,
    );

  return (
    <>
      <header className={master.header}>
        <div className={master.title}>
          <h1 className="screenTitle">대강</h1>
        </div>
      </header>
      <div className={master.content}>
        <div className={shared.layout}>
          <div className={styles.lists}>
            <section className={shared.card} aria-label="대강할 수업">
              <div className={styles.query}>
                <FormField
                  label="날짜"
                  type="date"
                  value={date}
                  onValueChange={(value) => search({ date: value })}
                />
                <SelectField
                  label="수업할 수 없는 교사"
                  value={teacherId}
                  options={[NONE, ...teachers.map(({ id, name }) => ({ value: id, label: name }))]}
                  onValueChange={(value) => search({ teacherId: value })}
                />
              </div>
              {error ? <Notice tone="critical">{messageOf(error)}</Notice> : null}
              {date !== "" && reason && <p className={`t5Regular ${shared.empty}`}>{reason}.</p>}
              {valid && !teacher && (
                <p className={`t5Regular ${shared.empty}`}>
                  교사를 고르면 그날 수업을 보여 드려요.
                </p>
              )}
              {!reason && rows?.length === 0 && (
                <p className={`t5Regular ${shared.empty}`}>
                  {dayLabel(date)}에는 {teacher?.name} 선생님의 수업이 없어요.
                </p>
              )}
              {!reason && rows && rows.length > 0 && (
                <table className={shared.table}>
                  <thead>
                    <tr>
                      {["교시", "수업", "학급", "대강 교사"].map((header) => (
                        <th key={header} scope="col" className="t3Medium">
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <LessonRow
                        key={row.lesson.id}
                        row={row}
                        substitution={substitutionOf(row)}
                        past={isPast(date, row.startsAt, now)}
                        selected={row === selected}
                        onPick={() => leave(() => setPicked(row.lesson.id))}
                      />
                    ))}
                  </tbody>
                </table>
              )}
            </section>
            <Upcoming
              items={upcoming.data}
              onPick={(item) =>
                search({ date: item.date, teacherId: item.teacher.id, picked: item.blockId })
              }
            />
          </div>
          <section className={shared.card} aria-label="대강 배정">
            {selected && teacher && assigned.data ? (
              <AssignForm
                key={`${date}|${selected.lesson.id}|${substitutionOf(selected)?.id}`}
                row={selected}
                teacher={teacher}
                teachers={teachers}
                substitution={substitutionOf(selected)}
                past={isPast(date, selected.startsAt, now)}
                // 하루를 빠지면 사유가 같으므로 다시 쓰지 않게 한다.
                usualReason={
                  assigned.data.find((item) => item.teacher.id === teacherId)?.reason ?? ""
                }
                onAssigned={() => next(selected)}
              />
            ) : (
              <>
                <h2 className="t6Bold">대강 배정</h2>
                <p className="t4Regular muted">
                  왼쪽에서 수업을 고르면 대신할 교사를 정할 수 있어요.
                </p>
              </>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

function LessonRow(props: {
  row: Row;
  substitution: Substitution | undefined;
  past: boolean;
  selected: boolean;
  onPick: () => void;
}) {
  const { row, substitution, past } = props;
  return (
    <tr data-selected={props.selected ? "" : undefined}>
      <th scope="row">
        {row.covering ? (
          <span className="t5Regular muted">{periodLabel(row.lesson)}</span>
        ) : (
          <button type="button" className={`t5Bold ${shared.pick}`} onClick={props.onPick}>
            {periodLabel(row.lesson)}
          </button>
        )}
      </th>
      <td className="t4Regular">
        {row.name}
        {row.lesson.movedFrom && <span className="muted"> (교체)</span>}
      </td>
      <td className="t4Regular">{row.classes}</td>
      <td className="t4Regular">
        {row.covering ? (
          <span className="muted">다른 교사 대신 하는 수업</span>
        ) : substitution ? (
          substitution.substitute.name
        ) : past ? (
          <span className="muted">지난 수업</span>
        ) : (
          <Badge.Root variant="weak" size="large" tone="warning">
            <Badge.Label>정하지 않음</Badge.Label>
          </Badge.Root>
        )}
      </td>
    </tr>
  );
}

function AssignForm(props: {
  row: Row;
  teacher: Person;
  teachers: Person[];
  substitution: Substitution | undefined;
  past: boolean;
  usualReason: string;
  onAssigned: () => void;
}) {
  const { row, teacher, substitution, past } = props;
  const initial = {
    substituteId: substitution?.substitute.id ?? "",
    reason: substitution ? (substitution.reason ?? "") : props.usualReason,
  };
  const [draft, setDraft] = useState(initial);
  const [missing, setMissing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const toast = useToast();
  const queries = useQueryClient();
  const dirty = draft.substituteId !== initial.substituteId || draft.reason !== initial.reason;
  useUnsaved(dirty);

  const saving = useMutation({
    mutationFn: () =>
      substitution
        ? request<Substitution>("PUT", `/admin/substitutions/${substitution.id}`, draft)
        : request<Substitution>("POST", "/admin/substitutions", {
            blockId: row.lesson.id,
            date: row.date,
            teacherId: teacher.id,
            ...draft,
          }),
    onSuccess: async (saved) => {
      await queries.invalidateQueries();
      toast(`${saved.substitute.name} 선생님에게 맡겼어요`);
      if (!substitution) props.onAssigned();
    },
  });
  const deleting = useMutation({
    mutationFn: () => request<null>("DELETE", `/admin/substitutions/${substitution?.id}`),
    onSuccess: async () => {
      await queries.invalidateQueries();
      toast("대강을 취소했어요");
    },
  });
  const change = (part: Partial<typeof draft>) => {
    saving.reset();
    setMissing(false);
    setDraft((current) => ({ ...current, ...part }));
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setMissing(!draft.substituteId);
    if (draft.substituteId && !saving.isPending) saving.mutate();
  };
  const options = props.teachers
    .filter((item) => item.id !== teacher.id)
    .map(({ id, name }) => ({ value: id, label: name }));

  return (
    <form className={shared.form} onSubmit={submit} noValidate>
      <h2 className="t6Bold">{substitution ? "대강 바꾸기" : "대강 배정"}</h2>
      <dl className={`t4Regular ${styles.details}`}>
        <dt>수업</dt>
        <dd>
          {row.classes} {row.name}
        </dd>
        <dt>시간</dt>
        <dd>
          {periodLabel(row.lesson)} {row.startsAt}
        </dd>
        <dt>원래 교사</dt>
        <dd>{teacher.name}</dd>
        {past && (
          <>
            <dt>대강 교사</dt>
            <dd>{substitution?.substitute.name ?? "없음"}</dd>
          </>
        )}
      </dl>
      {past ? (
        <p className="t4Regular muted">이미 시작한 수업이라 바꿀 수 없어요.</p>
      ) : (
        <>
          <SelectField
            label="대강 교사"
            value={draft.substituteId}
            options={draft.substituteId ? options : [NONE, ...options]}
            onValueChange={(substituteId) => change({ substituteId })}
          />
          <FormField
            label="사유"
            maxLength={200}
            value={draft.reason}
            onValueChange={(reason) => change({ reason })}
            description="쓰지 않아도 돼요. 관리자와 두 교사에게만 보여요."
          />
          {missing && <Notice tone="critical">대강할 교사를 골라 주세요.</Notice>}
          {saving.error ? <Notice tone="critical">{assignError(saving.error)}</Notice> : null}
          <div className={shared.actions}>
            {substitution && (
              <ActionButton
                type="button"
                variant="neutralWeak"
                size="large"
                onClick={() => setCancelling(true)}
              >
                대강 취소
              </ActionButton>
            )}
            <ActionButton
              type="submit"
              variant="brandSolid"
              size="large"
              loading={saving.isPending}
              disabled={substitution !== undefined && !dirty}
            >
              저장하기
            </ActionButton>
          </div>
        </>
      )}
      {cancelling && substitution && (
        <ConfirmDialog
          title="대강을 취소할까요?"
          confirm="대강 취소하기"
          cancel="그대로 두기"
          pending={deleting.isPending}
          onConfirm={() => deleting.mutate()}
          onCancel={() => {
            deleting.reset();
            setCancelling(false);
          }}
        >
          {deleting.error
            ? cancelError(deleting.error, teacher.name)
            : `${teacher.name} 선생님이 원래대로 수업해요.`}
        </ConfirmDialog>
      )}
    </form>
  );
}

const classesOf = (error: unknown) => {
  const { code, details } = error as { code?: string; details?: { classes?: string } };
  return code === "TEACHER_BUSY" ? details?.classes : undefined;
};

const assignError = (error: unknown) => {
  const classes = classesOf(error);
  return classes
    ? `같은 시간에 ${classes} 수업이 있는 교사예요. 다른 교사를 골라 주세요.`
    : messageOf(error);
};

const cancelError = (error: unknown, teacher: string) => {
  const classes = classesOf(error);
  return classes
    ? `${teacher} 선생님이 같은 시간에 ${classes} 수업을 맡고 있어서 취소할 수 없어요.`
    : messageOf(error);
};

/** 오늘부터 4주 동안의 대강. 누르면 그 수업을 연다. */
function Upcoming(props: {
  items: Substitution[] | undefined;
  onPick: (item: Substitution) => void;
}) {
  const { items } = props;
  return (
    <section className={shared.card} aria-label="앞으로의 대강">
      <h2 className="t6Bold">앞으로의 대강</h2>
      {items?.length === 0 && (
        <p className="t4Regular muted">오늘부터 4주 안에 배정한 대강이 없어요.</p>
      )}
      {items && items.length > 0 && (
        <table className={shared.table}>
          <thead>
            <tr>
              {["언제", "수업", "빠지는 교사", "대강 교사"].map((header) => (
                <th key={header} scope="col" className="t3Medium">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <th scope="row">
                  <button
                    type="button"
                    className={`t4Bold ${shared.pick}`}
                    onClick={() => props.onPick(item)}
                  >
                    {placeOf(item)}
                  </button>
                </th>
                <td className="t4Regular">
                  {item.classes.join(", ")} {item.lesson}
                </td>
                <td className="t4Regular">{item.teacher.name}</td>
                <td className="t4Regular">{item.substitute.name}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
