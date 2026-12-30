import { Checkbox, Chip, Field, SearchInput, Switch } from "@seed-design/react";
import { FormField } from "@uranus/shared/components/FormField";
import { Picker, SelectField } from "@uranus/shared/components/SelectField";
import { useState } from "react";
import {
  className,
  type FixedSlot,
  type SchoolClass,
  type Section,
  teacherName,
  useClasses,
  useRooms,
  useSchedule,
  useSubjects,
  useTeachers,
} from "./data";
import styles from "./LessonFields.module.css";
import { possibleStarts, splitLabel, splits } from "./lessonRules";
import shared from "./RecordScreen.module.css";
import { DAYS } from "./slots";

export const MAX_HOURS = 20;
const HOME_ROOM = "home";
const NOT_FIXED = "none";

const toggle = (list: string[], id: string) =>
  list.includes(id) ? list.filter((other) => other !== id) : [...list, id];

function FieldError({ children }: { children: string | undefined }) {
  if (!children) return null;
  return (
    <p className={`t4Regular ${styles.error}`} role="alert">
      {children}
    </p>
  );
}

/** 학년별로 묶어 여러 학급을 고른다. */
export function ClassChips(props: {
  termId: string;
  value: string[];
  onValueChange: (ids: string[]) => void;
  error?: string;
}) {
  const classes = useClasses(props.termId).data ?? [];
  const grades = [...new Set(classes.map((item) => item.grade))];
  return (
    <fieldset className={styles.group}>
      <legend className="t5Medium">학급</legend>
      {grades.map((grade) => {
        const members = classes.filter((item) => item.grade === grade);
        const all = members.every((item) => props.value.includes(item.id));
        const others = props.value.filter((id) => !members.some((item) => item.id === id));
        return (
          <div key={grade} className={styles.chips}>
            <Chip.Toggle
              size="small"
              variant="solid"
              checked={all}
              onCheckedChange={() =>
                props.onValueChange(all ? others : [...others, ...members.map((item) => item.id)])
              }
            >
              <Checkbox.HiddenInput />
              <Chip.Label>{grade}학년 전체</Chip.Label>
            </Chip.Toggle>
            {members.map((item) => (
              <Chip.Toggle
                key={item.id}
                size="small"
                variant="outlineStrong"
                checked={props.value.includes(item.id)}
                onCheckedChange={() => props.onValueChange(toggle(props.value, item.id))}
              >
                <Checkbox.HiddenInput />
                <Chip.Label>{className(item)}</Chip.Label>
              </Chip.Toggle>
            ))}
          </div>
        );
      })}
      <FieldError>{props.error}</FieldError>
    </fieldset>
  );
}

/** 과목, 교사, 교실. 이동수업에서는 분반 하나가 된다. */
export function SectionFields(props: {
  value: Section;
  onValueChange: (section: Section) => void;
  /** 교실을 고르지 않았을 때의 이름. */
  defaultRoom: string;
  error?: string;
}) {
  const { value, onValueChange } = props;
  const subjects = useSubjects().data ?? [];
  const rooms = useRooms().data ?? [];
  return (
    <>
      <SelectField
        label="과목"
        value={value.subjectId}
        options={[
          ...(value.subjectId ? [] : [{ value: "", label: "골라 주세요" }]),
          ...subjects.map((subject) => ({ value: subject.id, label: subject.name })),
        ]}
        onValueChange={(subjectId) => onValueChange({ ...value, subjectId })}
      />
      <TeacherPicker
        subjectId={value.subjectId}
        value={value.teacherIds}
        onValueChange={(teacherIds) => onValueChange({ ...value, teacherIds })}
      />
      <SelectField
        label="교실"
        value={value.roomId ?? HOME_ROOM}
        options={[
          { value: HOME_ROOM, label: props.defaultRoom },
          ...rooms.map((room) => ({ value: room.id, label: room.name })),
        ]}
        onValueChange={(room) =>
          onValueChange({ ...value, roomId: room === HOME_ROOM ? null : room })
        }
      />
      <FieldError>{props.error}</FieldError>
    </>
  );
}

const compact = (text: string) => text.replace(/\s+/g, "").toLowerCase();

/** 그 과목을 맡은 교사를 먼저 보여준다. 다른 교사는 이름으로 찾아 고른다. */
function TeacherPicker(props: {
  subjectId: string;
  value: string[];
  onValueChange: (ids: string[]) => void;
}) {
  const [search, setSearch] = useState("");
  const teachers = useTeachers().data ?? [];
  const keyword = compact(search);
  const shown = teachers.filter(
    (teacher) =>
      props.value.includes(teacher.id) ||
      (teacher.active &&
        (keyword
          ? compact(teacherName(teacher)).includes(keyword)
          : teacher.subjectIds.includes(props.subjectId))),
  );
  return (
    <fieldset className={styles.group}>
      <legend className="t5Medium">교사</legend>
      <SearchInput.Root value={search} onValueChange={setSearch}>
        <SearchInput.Input
          aria-label="교사 이름으로 찾기"
          placeholder="이름으로 찾기"
          // 찾다가 Enter를 눌러 저장되지 않게 한다.
          onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
        />
      </SearchInput.Root>
      <div className={styles.chips}>
        {shown.map((teacher) => (
          <Chip.Toggle
            key={teacher.id}
            size="small"
            variant="outlineStrong"
            checked={props.value.includes(teacher.id)}
            onCheckedChange={() => props.onValueChange(toggle(props.value, teacher.id))}
          >
            <Checkbox.HiddenInput />
            <Chip.Label>{teacherName(teacher)}</Chip.Label>
          </Chip.Toggle>
        ))}
      </div>
      {shown.length === 0 && (
        <p className="t3Regular muted">
          {keyword
            ? "찾는 교사가 없어요."
            : props.subjectId
              ? "이 과목을 맡은 교사가 없어요. 이름으로 찾아 주세요."
              : "과목을 고르면 맡은 교사가 나와요."}
        </p>
      )}
    </fieldset>
  );
}

/** 주당 시수, 이어서 하는 시간, 고정 시간. */
export function TimeFields(props: {
  termId: string;
  classIds: string[];
  hours: string;
  blocks: number[];
  fixedSlots: FixedSlot[];
  change: (part: { hours?: string; blocks?: number[]; fixedSlots?: FixedSlot[] }) => void;
  error?: string;
}) {
  const { blocks, fixedSlots, change } = props;
  const [fixing, setFixing] = useState(fixedSlots.length > 0);
  const schedule = useSchedule(props.termId).data;
  const classes = (useClasses(props.termId).data ?? []).filter((item) =>
    props.classIds.includes(item.id),
  );
  const hours = Number(props.hours);
  const options = hours >= 1 && hours <= MAX_HOURS ? splits(hours) : [];
  const current = blocks.join("+");
  // 엑셀로 넣은 특별한 나누기도 그대로 보여준다.
  if (current && !options.some((option) => option.join("+") === current)) options.push(blocks);

  return (
    <>
      <div className={shared.pair}>
        <FormField
          label="주당 시수"
          inputMode="numeric"
          maxLength={2}
          value={props.hours}
          onValueChange={(text) => {
            const next = text.replace(/\D/g, "");
            const count = Number(next) <= MAX_HOURS ? Number(next) : 0;
            change({ hours: next, blocks: Array(count).fill(1), fixedSlots: [] });
          }}
          error={props.error}
        />
        {options.length > 0 && (
          <SelectField
            label="이어서 하기"
            value={current}
            options={options.map((option) => ({
              value: option.join("+"),
              label: splitLabel(option),
            }))}
            onValueChange={(next) =>
              change({ blocks: next.split("+").map(Number), fixedSlots: [] })
            }
          />
        )}
      </div>
      {blocks.length > 0 && (
        <Switch.Root
          className={styles.switch}
          size="24"
          tone="neutral"
          checked={fixing}
          onCheckedChange={(next) => {
            setFixing(next);
            if (!next) change({ fixedSlots: [] });
          }}
        >
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
          <Switch.HiddenInput />
          <Switch.Label>요일과 교시 정해 두기</Switch.Label>
        </Switch.Root>
      )}
      {fixing &&
        blocks.map((length, block) => {
          const slot = fixedSlots.find((item) => item.block === block);
          const starts = possibleStarts(length, classes, schedule);
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: 나눈 수업은 순서가 곧 이름이다.
            <Field.Root key={block}>
              <Field.Header>
                <Field.Label>
                  {block + 1}번째 수업{length > 1 ? ` (${length}시간 연속)` : ""}
                </Field.Label>
              </Field.Header>
              <Picker
                aria-label={`${block + 1}번째 수업 시간`}
                value={slot ? `${slot.day}-${slot.period}` : NOT_FIXED}
                options={[
                  { value: NOT_FIXED, label: "정하지 않음" },
                  ...starts.map((start) => ({
                    value: `${start.day}-${start.period}`,
                    label: `${DAYS[start.day - 1]}요일 ${start.period}교시`,
                  })),
                ]}
                onValueChange={(next) => {
                  const others = fixedSlots.filter((item) => item.block !== block);
                  const [day = 0, period = 0] = next.split("-").map(Number);
                  change({
                    fixedSlots:
                      next === NOT_FIXED
                        ? others
                        : [...others, { block, day, period }].sort((a, b) => a.block - b.block),
                  });
                }}
              />
            </Field.Root>
          );
        })}
      {fixing && classes.length > 0 && !schedule?.grades.length && (
        <p className="t3Regular muted">일과를 먼저 정해야 교시를 고를 수 있어요.</p>
      )}
    </>
  );
}

/** "2시간 연속"처럼 표에 적는다. */
export const splitText = (blocks: number[]) => (
  <>
    {blocks.reduce((sum, block) => sum + block, 0)}시간{" "}
    {blocks.some((block) => block > 1) && (
      <span className="muted">{blocks.length === 1 ? "연속" : splitLabel(blocks)}</span>
    )}
  </>
);

export const fixedText = (slots: FixedSlot[]) =>
  slots.length > 0 ? (
    slots.map((slot) => `${DAYS[slot.day - 1]}${slot.period}`).join(", ")
  ) : (
    <span className="muted">없음</span>
  );

export const sameTeacherTwice = (sections: Section[]) => {
  const ids = sections.flatMap((section) => section.teacherIds);
  return new Set(ids).size !== ids.length;
};

export const classNames = (classes: SchoolClass[] | undefined, ids: string[]) =>
  (classes ?? [])
    .filter((item) => ids.includes(item.id))
    .map(className)
    .join(", ");
