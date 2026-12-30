import { ActionButton, ResponsivePair, SegmentedControl } from "@seed-design/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormField } from "@uranus/shared/components/FormField";
import { Notice } from "@uranus/shared/components/Notice";
import { SelectField } from "@uranus/shared/components/SelectField";
import { useToast } from "@uranus/shared/components/Toast";
import { type FormEvent, useState } from "react";
import { type ApiError, request } from "../api";
import { useCheck, useLessons } from "../masterData/data";
import { type Issue, issueText } from "../masterData/issues";
import shared from "../masterData/RecordScreen.module.css";
import { fieldErrorsOf, messageOf } from "../messages";
import { type Importance, isGenerating, type Timetable, useNames, useTimetables } from "./data";
import styles from "./GenerateFields.module.css";

const MINUTES = [1, 3, 5, 10, 20, 30];
const LEVELS: [Importance, string][] = [
  ["LOW", "낮음"],
  ["MEDIUM", "보통"],
  ["HIGH", "높음"],
];
const WEIGHTS = {
  subjectSpread: "같은 과목이 하루에 몰리지 않게",
  teacherBalance: "교사 수업을 요일마다 고르게",
  periodVariety: "같은 과목이 늘 같은 교시에 있지 않게",
};
type Weights = Record<keyof typeof WEIGHTS, Importance>;
type Settings = Weights & { minutes: number };
const DEFAULTS: Settings = {
  minutes: 5,
  subjectSpread: "HIGH",
  teacherBalance: "MEDIUM",
  periodVariety: "LOW",
};

/** "1차 초안"처럼 아직 쓰지 않은 이름. */
export function nextName(names: string[]): string {
  for (let number = names.length + 1; ; number++) {
    const name = `${number}차 초안`;
    if (!names.includes(name)) return name;
  }
}

/** 편성할 내용을 정하고 시작한다. from이 있으면 그 시간표에서 고정한 수업은 그대로 둔다. */
export function GenerateFields(props: {
  termId: string;
  from?: Timetable;
  onFix: () => void;
  onStarted?: () => void;
  /** 창에서 쓸 때 취소 버튼을 함께 보여준다. */
  onCancel?: () => void;
}) {
  const { termId, from } = props;
  const timetables = useTimetables(termId).data;
  const running = timetables?.some(isGenerating) ?? false;
  const [typed, setTyped] = useState<string>();
  const [minutes, setMinutes] = useState((from ?? DEFAULTS).minutes);
  const [weights, setWeights] = useState<Weights>(() => {
    const { subjectSpread, teacherBalance, periodVariety } = from ?? DEFAULTS;
    return { subjectSpread, teacherBalance, periodVariety };
  });
  const check = useCheck(termId);
  const toast = useToast();
  const queries = useQueryClient();
  const name = typed ?? nextName((timetables ?? []).map((timetable) => timetable.name));

  const starting = useMutation({
    mutationFn: () =>
      request<Timetable>("POST", `/admin/terms/${termId}/timetables`, {
        name: name.trim(),
        minutes,
        weights,
        ...(from ? { keepPinnedFrom: from.id } : {}),
      }),
    onSuccess: async () => {
      setTyped(undefined);
      await queries.invalidateQueries();
      toast("편성을 시작했어요");
      props.onStarted?.();
    },
    // 그사이 기초 자료가 바뀌었으면 고칠 곳을 새로 보여준다.
    onError: (error) => (error as unknown as ApiError).kind === "api" && check.refetch(),
  });

  const errors = check.data?.errors ?? [];
  const fields = fieldErrorsOf(starting.error);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!starting.isPending && name.trim()) starting.mutate();
  };

  const submitButton = (
    <ActionButton
      type="submit"
      variant={from ? "neutralSolid" : "brandSolid"}
      size="medium"
      loading={starting.isPending}
      disabled={running || !check.data || !timetables || !name.trim()}
    >
      편성 시작하기
    </ActionButton>
  );

  if (errors.length > 0) return <Blocked termId={termId} errors={errors} onFix={props.onFix} />;
  return (
    <form className={shared.form} onSubmit={submit} noValidate>
      {starting.error && !fields.name ? (
        <Notice tone="critical">{messageOf(starting.error)}</Notice>
      ) : null}
      <FormField
        label={from ? "새 시간표 이름" : "시간표 이름"}
        value={name}
        onValueChange={setTyped}
        maxLength={50}
        error={fields.name ?? (name.trim() ? undefined : "시간표 이름을 입력해 주세요.")}
      />
      <SelectField
        label="편성 시간"
        value={String(minutes)}
        options={[...new Set([...MINUTES, minutes])]
          .sort((a, b) => a - b)
          .map((value) => ({ value: String(value), label: `최대 ${value}분` }))}
        onValueChange={(value) => setMinutes(Number(value))}
      />
      <p className="t3Regular muted">
        오래 할수록 더 고르게 나눠요. 더 나아지지 않으면 일찍 끝나요.
      </p>
      <h3 className={`t5Bold ${styles.heading}`}>되도록 지킬 조건의 중요도</h3>
      {(Object.keys(WEIGHTS) as (keyof Weights)[]).map((key) => (
        <div key={key} className={styles.weight}>
          <span className="t4Regular" id={`weight-${key}`}>
            {WEIGHTS[key]}
          </span>
          <SegmentedControl.Root
            aria-labelledby={`weight-${key}`}
            value={weights[key]}
            onValueChange={(value) =>
              setWeights((current) => ({ ...current, [key]: value as Importance }))
            }
          >
            <SegmentedControl.Indicator />
            {LEVELS.map(([value, label]) => (
              <SegmentedControl.Item key={value} value={value}>
                <SegmentedControl.ItemHiddenInput />
                {label}
              </SegmentedControl.Item>
            ))}
          </SegmentedControl.Root>
        </div>
      ))}
      {running && <p className="t4Regular muted">지금 편성이 끝나면 새로 시작할 수 있어요.</p>}
      {props.onCancel ? (
        <ResponsivePair gap="x2">
          <ActionButton type="button" variant="neutralWeak" size="medium" onClick={props.onCancel}>
            취소
          </ActionButton>
          {submitButton}
        </ResponsivePair>
      ) : (
        <div className={shared.actions}>{submitButton}</div>
      )}
    </form>
  );
}

const SHOWN = 6;

/** 기초 자료를 고치기 전에는 시작할 수 없다. */
function Blocked(props: { termId: string; errors: Issue[]; onFix: () => void }) {
  const names = useNames(props.termId);
  const lessons = useLessons(props.termId).data;
  const { errors } = props;
  return (
    <>
      <Notice tone="critical">{`고칠 곳이 ${errors.length}개 있어서 아직 편성할 수 없어요.`}</Notice>
      {names && lessons && (
        <ul className={`t4Regular ${styles.errors}`}>
          {[...new Set(errors.map((issue) => issueText(issue, { ...names, lessons })))]
            .slice(0, SHOWN)
            .map((text) => (
              <li key={text}>{text}</li>
            ))}
          {errors.length > SHOWN && <li className="muted">이 밖에 {errors.length - SHOWN}개</li>}
        </ul>
      )}
      <ActionButton variant="neutralSolid" size="medium" onClick={props.onFix}>
        기초 자료에서 고치기
      </ActionButton>
    </>
  );
}
