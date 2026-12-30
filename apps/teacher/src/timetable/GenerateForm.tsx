import { ActionButton, SegmentedControl } from "@seed-design/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { type ApiError, request } from "../api";
import { FormField } from "../components/FormField";
import { Notice } from "../components/Notice";
import { SelectField } from "../components/SelectField";
import { useToast } from "../components/Toast";
import { useCheck, useLessons } from "../masterData/data";
import { type Issue, issueText } from "../masterData/issues";
import shared from "../masterData/RecordScreen.module.css";
import { fieldErrorsOf, messageOf } from "../messages";
import { type Importance, type Timetable, useNames } from "./data";
import styles from "./GenerateForm.module.css";

const MINUTES = ["1", "3", "5", "10", "20", "30"];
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
const DEFAULT_WEIGHTS: Weights = {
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

export function GenerateForm(props: {
  termId: string;
  timetables: Timetable[] | undefined;
  running: boolean;
  onFix: () => void;
}) {
  const { termId, timetables, running } = props;
  const [typed, setTyped] = useState<string>();
  const [minutes, setMinutes] = useState("5");
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS);
  const check = useCheck(termId);
  const toast = useToast();
  const queries = useQueryClient();
  const name = typed ?? nextName((timetables ?? []).map((timetable) => timetable.name));

  const starting = useMutation({
    mutationFn: () =>
      request<Timetable>("POST", `/admin/terms/${termId}/timetables`, {
        name: name.trim(),
        minutes: Number(minutes),
        weights,
      }),
    onSuccess: async () => {
      setTyped(undefined);
      await queries.invalidateQueries();
      toast("편성을 시작했어요");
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

  return (
    <section className={shared.card} aria-label="자동 편성">
      <h2 className="t6Bold">새로 편성하기</h2>
      {errors.length > 0 ? (
        <Blocked termId={termId} errors={errors} onFix={props.onFix} />
      ) : (
        <form className={shared.form} onSubmit={submit} noValidate>
          {starting.error && !fields.name ? (
            <Notice tone="critical">{messageOf(starting.error)}</Notice>
          ) : null}
          <FormField
            label="시간표 이름"
            value={name}
            onValueChange={setTyped}
            maxLength={50}
            error={fields.name ?? (name.trim() ? undefined : "시간표 이름을 입력해 주세요.")}
          />
          <SelectField
            label="편성 시간"
            value={minutes}
            options={MINUTES.map((value) => ({ value, label: `최대 ${value}분` }))}
            onValueChange={setMinutes}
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
          <div className={shared.actions}>
            <ActionButton
              type="submit"
              variant="brandSolid"
              size="medium"
              loading={starting.isPending}
              disabled={running || !check.data || !timetables || !name.trim()}
            >
              편성 시작하기
            </ActionButton>
          </div>
        </form>
      )}
    </section>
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
