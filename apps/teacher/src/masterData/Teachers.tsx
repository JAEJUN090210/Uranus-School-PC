import { Badge, Checkbox, Chip, Field, Switch, TextField } from "@seed-design/react";
import { useMemo } from "react";
import { request } from "../api";
import { FormField } from "../components/FormField";
import {
  remove,
  type Slot,
  save,
  type Teacher,
  type TeacherCondition,
  useLessons,
  useSchedule,
  useSettings,
  useSubjects,
  useTeacherConditions,
  useTeachers,
} from "./data";
import { type FormProps, RecordScreen } from "./RecordScreen";
import { DAYS, formatSlots } from "./slots";
import styles from "./Teachers.module.css";

const PATH = "/admin/teachers";
const DEFAULT_PERIODS = 7;

interface Values {
  name: string;
  label: string;
  active: boolean;
  subjectIds: string[];
  maxDailyLessons: string;
  maxConsecutiveLessons: string;
  /** "요일-교시" */
  unavailable: string[];
}

interface Row extends Teacher {
  condition: TeacherCondition | undefined;
  hours: number;
}

const displayName = (teacher: Pick<Teacher, "name" | "label">) =>
  teacher.label ? `${teacher.name}(${teacher.label})` : teacher.name;

const slotKey = (slot: Slot) => `${slot.day}-${slot.period}`;
const toSlot = (key: string): Slot => {
  const [day = 0, period = 0] = key.split("-").map(Number);
  return { day, period };
};

const limitError = (value: string) =>
  value === "" || (Number(value) >= 1 && Number(value) <= 10) ? undefined : "1~10시간이어야 해요.";

export function Teachers({ termId }: { termId: string | undefined }) {
  const teachers = useTeachers();
  const subjects = useSubjects();
  const conditions = useTeacherConditions(termId);
  const lessons = useLessons(termId);
  const schedule = useSchedule(termId);
  const settings = useSettings();

  const rows = useMemo(() => {
    // 조건을 불러오기 전에 고르면 빈 조건으로 덮어쓸 수 있으므로 모두 받은 뒤에 보여준다.
    if (!teachers.data || (termId && (!conditions.data || !lessons.data))) return undefined;
    const hours = new Map<string, number>();
    for (const lesson of lessons.data ?? []) {
      const length = lesson.blocks.reduce((sum, block) => sum + block, 0);
      for (const id of lesson.sections.flatMap((section) => section.teacherIds)) {
        hours.set(id, (hours.get(id) ?? 0) + length);
      }
    }
    return teachers.data.map<Row>((teacher) => ({
      ...teacher,
      condition: conditions.data?.find((condition) => condition.teacherId === teacher.id),
      hours: hours.get(teacher.id) ?? 0,
    }));
  }, [teachers.data, conditions.data, lessons.data, termId]);

  const subjectName = new Map(subjects.data?.map((subject) => [subject.id, subject.name]));
  const subjectText = (teacher: Teacher) =>
    teacher.subjectIds.map((id) => subjectName.get(id)).join(", ");

  const Form = useMemo(
    () => (props: FormProps<Values>) => <TeacherForm {...props} termId={termId} />,
    [termId],
  );

  const limits = (row: Row) => {
    const texts = [
      row.condition?.maxDailyLessons && `하루 ${row.condition.maxDailyLessons}`,
      row.condition?.maxConsecutiveLessons && `연속 ${row.condition.maxConsecutiveLessons}`,
    ].filter(Boolean);
    return texts.length > 0 ? texts.join(", ") : <span className="muted">기본값</span>;
  };

  return (
    <RecordScreen<Row, Values>
      kind="교사"
      items={rows}
      loadError={
        teachers.error ??
        subjects.error ??
        conditions.error ??
        lessons.error ??
        schedule.error ??
        settings.error
      }
      columns={[
        {
          header: "이름",
          width: "24%",
          cell: (row) => (
            <>
              {row.name} {row.label && <span className="t4Regular muted">{row.label}</span>}
            </>
          ),
        },
        { header: "담당 과목", width: "20%", cell: subjectText },
        { header: "주당 수업", width: "13%", cell: (row) => `${row.hours}시간` },
        { header: "수업 제한", width: "14%", cell: limits },
        {
          header: "불가 시간",
          width: "13%",
          cell: (row) =>
            formatSlots(row.condition?.unavailable ?? []) || <span className="muted">없음</span>,
        },
        {
          header: "상태",
          width: "16%",
          cell: (row) =>
            !row.active ? (
              <State tone="neutral">시간표 제외</State>
            ) : row.accountId ? (
              "계정 있음"
            ) : (
              <State tone="warning">계정 없음</State>
            ),
        },
      ]}
      nameOf={(row) => `${displayName(row)} 선생님`}
      searchText={(row) => `${displayName(row)} ${subjectText(row)}`}
      toValues={(row) => ({
        name: row?.name ?? "",
        label: row?.label ?? "",
        active: row?.active ?? true,
        subjectIds: row?.subjectIds ?? [],
        maxDailyLessons: String(row?.condition?.maxDailyLessons ?? ""),
        maxConsecutiveLessons: String(row?.condition?.maxConsecutiveLessons ?? ""),
        unavailable: (row?.condition?.unavailable ?? []).map(slotKey).sort(),
      })}
      validate={(values) => ({
        name: values.name.trim() ? undefined : "이름을 입력해 주세요.",
        maxDailyLessons: limitError(values.maxDailyLessons),
        maxConsecutiveLessons: limitError(values.maxConsecutiveLessons),
      })}
      Form={Form}
      save={async (values, row) => {
        const teacher = await save<Teacher>(PATH, row?.id, {
          name: values.name.trim(),
          label: values.label.trim() || null,
          active: values.active,
          subjectIds: values.subjectIds,
        });
        const hours = row?.hours ?? 0;
        if (!termId) return { item: { ...teacher, condition: undefined, hours } };
        try {
          const condition = await request<TeacherCondition>(
            "PUT",
            `/admin/terms/${termId}/teacher-conditions/${teacher.id}`,
            {
              maxDailyLessons: values.maxDailyLessons ? Number(values.maxDailyLessons) : null,
              maxConsecutiveLessons: values.maxConsecutiveLessons
                ? Number(values.maxConsecutiveLessons)
                : null,
              unavailable: values.unavailable.map(toSlot),
            },
          );
          return { item: { ...teacher, condition, hours } };
        } catch (error) {
          // 고칠 때는 다시 저장하면 되지만, 추가할 때 다시 누르면 교사가 두 번 등록된다.
          if (row) throw error;
          return {
            item: { ...teacher, condition: undefined, hours },
            warning: `${displayName(teacher)} 선생님은 추가했지만 수업 제한과 불가 시간은 저장하지 못했어요. 목록에서 골라 다시 저장해 주세요.`,
          };
        }
      }}
      remove={(row) => remove(PATH, row.id)}
      empty="아직 교사가 없어요. 오른쪽에서 첫 교사를 추가해 주세요."
    />
  );
}

function State({ tone, children }: { tone: "neutral" | "warning"; children: string }) {
  return (
    <Badge.Root variant="weak" size="large" tone={tone}>
      <Badge.Label>{children}</Badge.Label>
    </Badge.Root>
  );
}

function TeacherForm(props: FormProps<Values> & { termId: string | undefined }) {
  const { values, errors, change, termId } = props;
  const subjects = useSubjects().data ?? [];
  const settings = useSettings().data;
  const toggle = (list: string[], item: string) =>
    (list.includes(item) ? list.filter((other) => other !== item) : [...list, item]).sort();

  return (
    <>
      <div className={styles.pair}>
        <FormField
          label="이름"
          value={values.name}
          onValueChange={(name) => change({ name })}
          error={errors.name}
          maxLength={50}
        />
        <FormField
          label="구분"
          placeholder="같은 이름일 때"
          value={values.label}
          onValueChange={(label) => change({ label })}
          error={errors.label}
          maxLength={20}
        />
      </div>
      <fieldset className={styles.group}>
        <legend className="t5Medium">담당 과목</legend>
        {subjects.length === 0 && (
          <p className="t4Regular muted">과목을 먼저 추가하면 여기에서 고를 수 있어요.</p>
        )}
        <div className={styles.chips}>
          {subjects.map((subject) => (
            <Chip.Toggle
              key={subject.id}
              size="small"
              variant="outlineStrong"
              checked={values.subjectIds.includes(subject.id)}
              onCheckedChange={() => change({ subjectIds: toggle(values.subjectIds, subject.id) })}
            >
              <Checkbox.HiddenInput />
              <Chip.Label>{subject.name}</Chip.Label>
            </Chip.Toggle>
          ))}
        </div>
      </fieldset>
      {termId ? (
        <>
          <div className={styles.pair}>
            <LimitField
              label="하루 최대 수업"
              value={values.maxDailyLessons}
              fallback={settings?.maxDailyLessons}
              error={errors.maxDailyLessons}
              onValueChange={(maxDailyLessons) => change({ maxDailyLessons })}
            />
            <LimitField
              label="최대 연속 수업"
              value={values.maxConsecutiveLessons}
              fallback={settings?.maxConsecutiveLessons}
              error={errors.maxConsecutiveLessons}
              onValueChange={(maxConsecutiveLessons) => change({ maxConsecutiveLessons })}
            />
          </div>
          <Unavailable
            termId={termId}
            value={values.unavailable}
            onToggle={(key) => change({ unavailable: toggle(values.unavailable, key) })}
          />
        </>
      ) : (
        <p className="t4Regular muted">
          학기를 추가하면 수업 제한과 수업할 수 없는 시간을 정할 수 있어요.
        </p>
      )}
      <Switch.Root
        className={styles.switch}
        size="24"
        tone="neutral"
        checked={values.active}
        onCheckedChange={(active) => change({ active })}
      >
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
        <Switch.HiddenInput />
        <Switch.Label>시간표에 넣기</Switch.Label>
      </Switch.Root>
    </>
  );
}

function LimitField(props: {
  label: string;
  value: string;
  fallback: number | undefined;
  error: string | undefined;
  onValueChange: (value: string) => void;
}) {
  return (
    <Field.Root invalid={!!props.error}>
      <Field.Header>
        <Field.Label>{props.label}</Field.Label>
      </Field.Header>
      <TextField.Root
        size="large"
        invalid={!!props.error}
        value={props.value}
        onValueChange={(value) => props.onValueChange(value.replace(/\D/g, ""))}
      >
        <TextField.Input
          inputMode="numeric"
          maxLength={2}
          placeholder={props.fallback ? `기본값 ${props.fallback}` : undefined}
        />
        <TextField.SuffixText>시간</TextField.SuffixText>
      </TextField.Root>
      {props.error && (
        <Field.Footer>
          <Field.ErrorMessage>{props.error}</Field.ErrorMessage>
        </Field.Footer>
      )}
    </Field.Root>
  );
}

function Unavailable(props: { termId: string; value: string[]; onToggle: (key: string) => void }) {
  const schedule = useSchedule(props.termId).data;
  const count = Math.max(
    schedule?.periods.length || DEFAULT_PERIODS,
    ...props.value.map((key) => toSlot(key).period),
  );
  // 어느 학년도 수업하지 않는 교시는 고를 필요가 없다. 이미 고른 칸은 지울 수 있게 남긴다.
  const used = (day: number, period: number) =>
    !schedule?.grades.length ||
    schedule.grades.some((grade) => (grade.periodsByDay[day - 1] ?? 0) >= period) ||
    props.value.includes(`${day}-${period}`);
  return (
    <fieldset className={styles.group}>
      <legend className="t5Medium">수업할 수 없는 시간</legend>
      <div className={styles.grid}>
        {DAYS.map((day, index) => (
          <span key={day} className="t3Bold" style={{ gridColumn: index + 2, gridRow: 1 }}>
            {day}
          </span>
        ))}
        {Array.from({ length: count }, (_, index) => index + 1).map((period) => (
          <span
            key={period}
            className="t3Regular muted"
            style={{ gridColumn: 1, gridRow: period + 1 }}
          >
            {period}
          </span>
        ))}
        {DAYS.flatMap((name, index) =>
          Array.from({ length: count }, (_, row) => row + 1)
            .filter((period) => used(index + 1, period))
            .map((period) => {
              const key = `${index + 1}-${period}`;
              const off = props.value.includes(key);
              return (
                <button
                  key={key}
                  type="button"
                  className={`t3Bold ${styles.slot}`}
                  style={{ gridColumn: index + 2, gridRow: period + 1 }}
                  aria-pressed={off}
                  aria-label={`${name}요일 ${period}교시 불가`}
                  onClick={() => props.onToggle(key)}
                >
                  {off && "불가"}
                </button>
              );
            }),
        )}
      </div>
      <p className="t3Regular muted">칸을 누르면 그 시간에는 수업을 넣지 않아요.</p>
    </fieldset>
  );
}
