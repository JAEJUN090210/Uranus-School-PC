import { ActionButton } from "@seed-design/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { request } from "../api";
import { FormField } from "../components/FormField";
import { Notice } from "../components/Notice";
import { Picker, SelectField } from "../components/SelectField";
import { TimeField } from "../components/TimeField";
import { useToast } from "../components/Toast";
import { useGuard } from "../components/UnsavedGuard";
import { messageOf } from "../messages";
import { type Schedule, useClasses, useSchedule } from "./data";
import shared from "./RecordScreen.module.css";
import styles from "./ScheduleScreen.module.css";
import { fillPeriods, invalidPeriods } from "./schedule";
import { DAYS } from "./slots";

const MAX_PERIODS = 10;
const GRADES = [1, 2, 3, 4, 5, 6];

const DEFAULT_PATTERN = {
  startsAt: "08:50",
  lesson: "50",
  rest: "10",
  lunchAfter: "4",
  lunch: "60",
  count: "7",
};

/** 서버는 초까지 보낼 수 있다. */
const normalize = (schedule: Schedule): Schedule => ({
  periods: schedule.periods.map((period) => ({
    startsAt: period.startsAt.slice(0, 5),
    endsAt: period.endsAt.slice(0, 5),
  })),
  grades: [...schedule.grades].sort((a, b) => a.grade - b.grade),
});

export function ScheduleScreen({ termId }: { termId: string }) {
  const schedule = useSchedule(termId);
  if (schedule.error) return <Notice tone="critical">{messageOf(schedule.error)}</Notice>;
  if (!schedule.data) return null;
  return <Editor termId={termId} saved={normalize(schedule.data)} />;
}

function Editor({ termId, saved }: { termId: string; saved: Schedule }) {
  const [value, setValue] = useState(saved);
  const [pattern, setPattern] = useState(DEFAULT_PATTERN);
  const [patternError, setPatternError] = useState<string>();
  const [checked, setChecked] = useState(false);
  const classes = useClasses(termId).data ?? [];
  const { setDirty } = useGuard();
  const toast = useToast();
  const queries = useQueryClient();

  const dirty = JSON.stringify(value) !== JSON.stringify(saved);
  useEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);

  const saving = useMutation({
    mutationFn: () => request<Schedule>("PUT", `/admin/terms/${termId}/schedule`, value),
    onSuccess: async (result) => {
      setValue(normalize(result));
      setChecked(false);
      await queries.invalidateQueries();
      toast("저장했어요");
    },
  });

  const wrong = invalidPeriods(value.periods);
  const count = value.periods.length;

  const setPeriods = (periods: Schedule["periods"]) =>
    setValue((current) => ({
      periods,
      grades: current.grades.map((grade) => ({
        ...grade,
        periodsByDay: grade.periodsByDay.map((day) => Math.min(day, periods.length)),
      })),
    }));

  const fill = () => {
    const numbers = {
      lesson: Number(pattern.lesson),
      rest: Number(pattern.rest),
      lunch: Number(pattern.lunch),
      lunchAfter: Number(pattern.lunchAfter),
      count: Number(pattern.count),
    };
    const periods =
      pattern.startsAt && numbers.lesson > 0
        ? fillPeriods({ startsAt: pattern.startsAt, ...numbers })
        : undefined;
    if (!periods) {
      setPatternError("시작 시각과 수업 시간을 다시 확인해 주세요.");
      return;
    }
    setPatternError(undefined);
    // 학년별 교시 수를 아직 정하지 않았으면 등록된 학급의 학년을 모두 최대로 채워 둔다.
    const grades = [...new Set(classes.map((item) => item.grade))].sort();
    setValue((current) => ({
      periods,
      grades:
        current.grades.length > 0
          ? current.grades.map((grade) => ({
              ...grade,
              periodsByDay: grade.periodsByDay.map((day) =>
                day === current.periods.length ? periods.length : Math.min(day, periods.length),
              ),
            }))
          : grades.map((grade) => ({ grade, periodsByDay: DAYS.map(() => periods.length) })),
    }));
  };

  const addGrade = (grade: number) =>
    setValue((current) => ({
      ...current,
      grades: [
        ...current.grades,
        { grade, periodsByDay: current.grades.at(-1)?.periodsByDay ?? DAYS.map(() => count) },
      ].sort((a, b) => a.grade - b.grade),
    }));

  const unused = GRADES.filter((grade) => !value.grades.some((item) => item.grade === grade));
  const digits = (text: string) => text.replace(/\D/g, "").slice(0, 3);

  return (
    <div className={shared.layout}>
      <section className={shared.card} aria-label="일과">
        {saving.error ? <Notice tone="critical">{messageOf(saving.error)}</Notice> : null}
        <h2 className="t6Bold">교시별 시각</h2>
        {count === 0 && (
          <p className="t5Regular muted">
            아직 일과가 없어요. 오른쪽에서 규칙을 정하고 채워 주세요.
          </p>
        )}
        <div className={styles.periods}>
          {value.periods.map((period, index) => {
            const change = (part: Partial<typeof period>) =>
              setPeriods(
                value.periods.map((item, other) => (other === index ? { ...item, ...part } : item)),
              );
            const invalid = checked && wrong.includes(index);
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: 교시는 순서가 곧 이름이다.
              <div key={index} className={styles.period}>
                <span className="t5Bold">{index + 1}교시</span>
                <TimeField
                  label={`${index + 1}교시 시작`}
                  value={period.startsAt}
                  invalid={invalid}
                  onValueChange={(startsAt) => change({ startsAt })}
                />
                <span aria-hidden="true">~</span>
                <TimeField
                  label={`${index + 1}교시 끝`}
                  value={period.endsAt}
                  invalid={invalid}
                  onValueChange={(endsAt) => change({ endsAt })}
                />
              </div>
            );
          })}
        </div>
        {checked && wrong.length > 0 && (
          <Notice tone="critical">
            {`${wrong.map((index) => `${index + 1}교시`).join(", ")}의 시각이 비었거나 앞 교시와 겹쳐요.`}
          </Notice>
        )}
        {count > 0 && (
          <>
            <h2 className="t6Bold">학년별 수업 교시</h2>
            <div className={shared.scroll}>
              <table className={`${shared.table} ${styles.days}`}>
                <thead>
                  <tr>
                    {["학년", ...DAYS, "합계", ""].map((header) => (
                      <th key={header} scope="col" className="t3Medium">
                        {header || <span className={styles.hidden}>삭제</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {value.grades.map((grade) => (
                    <tr key={grade.grade}>
                      <th scope="row" className="t5Bold">
                        {grade.grade}학년
                      </th>
                      {DAYS.map((day, index) => (
                        <td key={day}>
                          <Picker
                            size="medium"
                            aria-label={`${grade.grade}학년 ${day}요일 교시 수`}
                            value={String(grade.periodsByDay[index] ?? 0)}
                            options={Array.from({ length: count + 1 }, (_, number) => ({
                              value: String(number),
                              label: number === 0 ? "없음" : `${number}`,
                            }))}
                            onValueChange={(next) =>
                              setValue((current) => ({
                                ...current,
                                grades: current.grades.map((item) =>
                                  item.grade === grade.grade
                                    ? {
                                        ...item,
                                        periodsByDay: item.periodsByDay.map((number, other) =>
                                          other === index ? Number(next) : number,
                                        ),
                                      }
                                    : item,
                                ),
                              }))
                            }
                          />
                        </td>
                      ))}
                      <td className="t4Regular">
                        {grade.periodsByDay.reduce((sum, number) => sum + number, 0)}시간
                      </td>
                      <td>
                        <ActionButton
                          type="button"
                          variant="ghost"
                          size="small"
                          aria-label={`${grade.grade}학년 빼기`}
                          onClick={() =>
                            setValue((current) => ({
                              ...current,
                              grades: current.grades.filter((item) => item.grade !== grade.grade),
                            }))
                          }
                        >
                          빼기
                        </ActionButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={styles.grades}>
              {unused.map((grade) => (
                <ActionButton
                  key={grade}
                  type="button"
                  variant="neutralWeak"
                  size="small"
                  onClick={() => addGrade(grade)}
                >
                  {grade}학년 추가
                </ActionButton>
              ))}
            </div>
            <div className={shared.actions}>
              <ActionButton
                type="button"
                variant="neutralSolid"
                size="medium"
                disabled={!dirty}
                loading={saving.isPending}
                onClick={() => {
                  setChecked(true);
                  if (wrong.length === 0) saving.mutate();
                }}
              >
                저장하기
              </ActionButton>
            </div>
          </>
        )}
      </section>
      <section className={shared.card} aria-label="시각 채우기">
        <h2 className="t6Bold">시각 한꺼번에 채우기</h2>
        <FormField
          label="1교시 시작"
          type="time"
          value={pattern.startsAt}
          onValueChange={(startsAt) => setPattern({ ...pattern, startsAt })}
          error={patternError}
        />
        <div className={shared.pair}>
          <FormField
            label="수업 시간(분)"
            inputMode="numeric"
            value={pattern.lesson}
            onValueChange={(text) => setPattern({ ...pattern, lesson: digits(text) })}
          />
          <FormField
            label="쉬는 시간(분)"
            inputMode="numeric"
            value={pattern.rest}
            onValueChange={(text) => setPattern({ ...pattern, rest: digits(text) })}
          />
          <SelectField
            label="점심시간"
            value={pattern.lunchAfter}
            options={[
              { value: "0", label: "없음" },
              ...Array.from({ length: MAX_PERIODS - 1 }, (_, index) => ({
                value: String(index + 1),
                label: `${index + 1}교시 뒤`,
              })),
            ]}
            onValueChange={(lunchAfter) => setPattern({ ...pattern, lunchAfter })}
          />
          <FormField
            label="점심시간(분)"
            inputMode="numeric"
            value={pattern.lunch}
            onValueChange={(text) => setPattern({ ...pattern, lunch: digits(text) })}
          />
        </div>
        <SelectField
          label="하루에 가장 많은 교시"
          value={pattern.count}
          options={Array.from({ length: MAX_PERIODS }, (_, index) => ({
            value: String(index + 1),
            label: `${index + 1}교시`,
          }))}
          onValueChange={(next) => setPattern({ ...pattern, count: next })}
        />
        <ActionButton type="button" variant="neutralWeak" size="medium" onClick={fill}>
          {count > 0 ? "다시 채우기" : "채우기"}
        </ActionButton>
        <p className="t3Regular muted">
          채운 뒤에 교시마다 고칠 수 있어요. 저장하기를 눌러야 저장돼요.
        </p>
      </section>
    </div>
  );
}
