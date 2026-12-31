import { ActionButton } from "@seed-design/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckField } from "@uranus/shared/components/CheckField";
import { ConfirmDialog } from "@uranus/shared/components/ConfirmDialog";
import { FormField } from "@uranus/shared/components/FormField";
import { Notice } from "@uranus/shared/components/Notice";
import { useToast } from "@uranus/shared/components/Toast";
import { type Target, targetLabel } from "@uranus/shared/notices";
import { useNow } from "@uranus/shared/useNow";
import { dateOf } from "@uranus/shared/week";
import { type FormEvent, useState } from "react";
import { request } from "../api";
import { TargetChips } from "../components/TargetChips";
import { useUnsaved } from "../components/UnsavedGuard";
import fields from "../masterData/LessonFields.module.css";
import master from "../masterData/MasterData.module.css";
import shared from "../masterData/RecordScreen.module.css";
import { messageOf } from "../messages";
import styles from "./Changes.module.css";
import {
  type Closure,
  dayLabel,
  isPast,
  isWeekend,
  periodLabel,
  useClosures,
  usePeriods,
} from "./data";
import { LostChanges, lostChangesOf } from "./LostChanges";
import { NO_RANGE, PeriodRange, type Range } from "./PeriodRange";

/** "1월 8일 금 하루 전체", "1월 6일 수 5~6교시" */
const timeOf = ({ date, firstPeriod, lastPeriod }: Closure) =>
  `${dayLabel(date)} ${
    firstPeriod === null || lastPeriod === null
      ? "하루 전체"
      : periodLabel({ period: firstPeriod, length: lastPeriod - firstPeriod + 1 })
  }`;

/** 휴일이거나 다른 활동을 하는 시간의 수업을 없앤다. */
export function Closures() {
  const closures = useClosures();
  const [reopening, setReopening] = useState<Closure>();
  return (
    <>
      <header className={master.header}>
        <div className={master.title}>
          <h1 className="screenTitle">수업 삭제</h1>
        </div>
      </header>
      <div className={master.content}>
        <div className={shared.layout}>
          <section className={shared.card} aria-label="앞으로 수업이 없는 시간">
            <h2 className="t6Bold">앞으로 수업이 없는 시간</h2>
            {closures.error ? <Notice tone="critical">{messageOf(closures.error)}</Notice> : null}
            {closures.data?.length === 0 && (
              <p className={`t5Regular ${shared.empty}`}>삭제한 수업이 없어요.</p>
            )}
            {closures.data && closures.data.length > 0 && (
              <table className={`${shared.table} ${styles.table}`}>
                <thead>
                  <tr>
                    {["언제", "대상", "이유"].map((header) => (
                      <th key={header} scope="col" className="t3Medium">
                        {header}
                      </th>
                    ))}
                    <th scope="col" aria-label="되돌리기" />
                  </tr>
                </thead>
                <tbody>
                  {closures.data.map((item) => (
                    <tr key={item.id}>
                      <th scope="row" className="t4Bold">
                        {timeOf(item)}
                      </th>
                      <td className="t4Regular">{targetLabel(item)}</td>
                      <td className="t4Regular">{item.reason}</td>
                      <td>
                        <ActionButton
                          variant="neutralWeak"
                          size="small"
                          aria-label={`${timeOf(item)} 되돌리기`}
                          onClick={() => setReopening(item)}
                        >
                          되돌리기
                        </ActionButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <section className={shared.card} aria-label="수업 삭제하기">
            <ClosureForm />
          </section>
        </div>
      </div>
      {reopening && <ReopenDialog closure={reopening} onClose={() => setReopening(undefined)} />}
    </>
  );
}

interface Draft {
  date: string;
  wholeDay: boolean;
  range: Range;
  wholeSchool: boolean;
  targets: Target[];
  reason: string;
}

const blank = (): Draft => ({
  date: dateOf(new Date()),
  wholeDay: true,
  range: NO_RANGE,
  wholeSchool: true,
  targets: [],
  reason: "",
});

function ClosureForm() {
  const now = useNow();
  const toast = useToast();
  const queries = useQueryClient();
  const [initial, setInitial] = useState(blank);
  const [draft, setDraft] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  useUnsaved(JSON.stringify(draft) !== JSON.stringify(initial));

  const { date, range } = draft;
  const valid = date !== "" && !isWeekend(date);
  const periods = usePeriods(date);
  const saving = useMutation({
    mutationFn: (cancelChanges: boolean) =>
      request<Closure>("POST", "/admin/closures", {
        date,
        firstPeriod: draft.wholeDay ? null : range.first,
        lastPeriod: draft.wholeDay ? null : range.last,
        wholeSchool: draft.wholeSchool,
        targets: draft.wholeSchool ? [] : draft.targets,
        reason: draft.reason,
        cancelChanges,
      }),
    onSuccess: async (saved) => {
      const next = blank();
      setInitial(next);
      setDraft(next);
      setSubmitted(false);
      await queries.invalidateQueries();
      toast(`${timeOf(saved)} 수업을 삭제했어요`);
    },
  });
  const change = (part: Partial<Draft>) => {
    saving.reset();
    // 날짜가 바뀌면 고를 수 있는 교시가 달라진다.
    setDraft((current) => ({
      ...current,
      ...("date" in part ? { range: NO_RANGE } : {}),
      ...part,
    }));
  };
  const errors = {
    date: valid ? undefined : date === "" ? "날짜를 골라 주세요." : "주말에는 수업이 없어요.",
    range: draft.wholeDay || range.first ? undefined : "교시를 골라 주세요.",
    targets:
      draft.wholeSchool || draft.targets.length > 0 ? undefined : "학년이나 반을 골라 주세요.",
    reason: draft.reason.trim() ? undefined : "이유를 써 주세요.",
  };
  const shown: Partial<typeof errors> = submitted
    ? errors
    : { date: date === "" ? undefined : errors.date };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).every((error) => !error) && !saving.isPending) saving.mutate(false);
  };
  const lost = lostChangesOf(saving.error);

  return (
    <form className={shared.form} onSubmit={submit} noValidate>
      <h2 className="t6Bold">수업 삭제하기</h2>
      <FormField
        label="날짜"
        type="date"
        value={date}
        onValueChange={(value) => change({ date: value })}
        error={shown.date}
      />
      <CheckField
        label="하루 전체"
        checked={draft.wholeDay}
        onCheckedChange={(wholeDay) => change({ wholeDay })}
      />
      {!draft.wholeDay && (
        <PeriodRange
          value={range}
          periods={valid ? periods : []}
          problemOf={(period) =>
            isPast(date, periods[period - 1]?.startsAt.slice(0, 5) ?? "", now)
              ? "지난 시간"
              : undefined
          }
          onValueChange={(next) => change({ range: next })}
        />
      )}
      <FieldError text={shown.range} />
      <fieldset className={fields.group}>
        <legend className="t5Medium">대상</legend>
        <CheckField
          label="학교 전체"
          checked={draft.wholeSchool}
          onCheckedChange={(wholeSchool) => change({ wholeSchool })}
        />
        {!draft.wholeSchool && (
          <TargetChips value={draft.targets} onValueChange={(targets) => change({ targets })} />
        )}
        <FieldError text={shown.targets} />
      </fieldset>
      <FormField
        label="이유"
        maxLength={200}
        value={draft.reason}
        onValueChange={(reason) => change({ reason })}
        description="교사와 관리자에게만 보여요."
        error={shown.reason}
      />
      {saving.error && lost.length === 0 ? (
        <Notice tone="critical">{messageOf(saving.error)}</Notice>
      ) : null}
      <div className={shared.actions}>
        <ActionButton type="submit" variant="brandSolid" size="large" loading={saving.isPending}>
          수업 삭제하기
        </ActionButton>
      </div>
      {lost.length > 0 && (
        <ConfirmDialog
          title="그 시간에 바뀐 수업이 있어요"
          confirm="취소하고 삭제하기"
          cancel="그대로 두기"
          width={400}
          onConfirm={() => saving.mutate(true)}
          onCancel={() => saving.reset()}
        >
          <LostChanges items={lost} />
        </ConfirmDialog>
      )}
    </form>
  );
}

function FieldError({ text }: { text: string | undefined }) {
  if (!text) return null;
  return (
    <p className={`t4Regular ${fields.error}`} role="alert">
      {text}
    </p>
  );
}

function ReopenDialog({ closure, onClose }: { closure: Closure; onClose: () => void }) {
  const toast = useToast();
  const queries = useQueryClient();
  const reopening = useMutation({
    mutationFn: () => request<null>("DELETE", `/admin/closures/${closure.id}`),
    onSuccess: async () => {
      await queries.invalidateQueries();
      toast("수업을 되돌렸어요");
      onClose();
    },
  });
  return (
    <ConfirmDialog
      title="수업을 되돌릴까요?"
      confirm="되돌리기"
      cancel="그대로 두기"
      tone="neutral"
      width={360}
      pending={reopening.isPending}
      onConfirm={() => reopening.mutate()}
      onCancel={onClose}
    >
      {reopening.error ? (
        messageOf(reopening.error)
      ) : (
        <>
          {timeOf(closure)}, {targetLabel(closure)}
          <br />
          함께 취소한 대강, 교체, 보강은 돌아오지 않아요.
        </>
      )}
    </ConfirmDialog>
  );
}
