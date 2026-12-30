import { Picker } from "@uranus/shared/components/SelectField";
import { useMemo, useState } from "react";
import { request } from "../api";
import { useGuard } from "../components/UnsavedGuard";
import { messageOf } from "../messages";
import {
  className,
  type FixedSlot,
  hoursOf,
  isMoving,
  type Lesson,
  remove,
  type Section,
  save,
  teacherName,
  useClasses,
  useLessons,
  useRooms,
  useSchedule,
  useSubjects,
  useTeachers,
} from "./data";
import {
  ClassChips,
  fixedText,
  MAX_HOURS,
  SectionFields,
  splitText,
  TimeFields,
} from "./LessonFields";
import styles from "./LessonFields.module.css";
import { keepValidSlots } from "./lessonRules";
import { type FormProps, RecordScreen } from "./RecordScreen";

interface Values {
  classIds: string[];
  section: Section;
  hours: string;
  blocks: number[];
  fixedSlots: FixedSlot[];
}

function LessonForm({
  values,
  errors,
  change,
  isNew,
  termId,
}: FormProps<Values> & { termId: string }) {
  const classes = useClasses(termId).data ?? [];
  const schedule = useSchedule(termId).data;
  return (
    <>
      {isNew && (
        <ClassChips
          termId={termId}
          value={values.classIds}
          error={errors.classIds}
          onValueChange={(classIds) =>
            change({
              classIds,
              fixedSlots: keepValidSlots(
                values.fixedSlots,
                values.blocks,
                classes.filter((item) => classIds.includes(item.id)),
                schedule,
              ),
            })
          }
        />
      )}
      <SectionFields
        value={values.section}
        onValueChange={(section) => change({ section })}
        defaultRoom="학급 교실"
        error={errors.section}
      />
      <TimeFields
        termId={termId}
        classIds={values.classIds}
        hours={values.hours}
        blocks={values.blocks}
        fixedSlots={values.fixedSlots}
        change={change}
        error={errors.hours}
      />
    </>
  );
}

export function Lessons({ termId }: { termId: string }) {
  const path = `/admin/terms/${termId}/lessons`;
  const lessons = useLessons(termId);
  const classes = useClasses(termId);
  const subjects = useSubjects();
  const teachers = useTeachers();
  const rooms = useRooms();
  const schedule = useSchedule(termId);
  const [pickedClass, setPickedClass] = useState<string>();
  const { leave } = useGuard();

  const Form = useMemo(
    () => (props: FormProps<Values>) => <LessonForm {...props} termId={termId} />,
    [termId],
  );

  if (classes.data?.length === 0) {
    return <p className="t5Regular muted">학급을 먼저 추가하면 수업을 정할 수 있어요.</p>;
  }
  const schoolClass = classes.data?.find((item) => item.id === pickedClass) ?? classes.data?.[0];
  const subjectName = new Map(subjects.data?.map((subject) => [subject.id, subject.name]));
  const teacherNames = new Map(teachers.data?.map((teacher) => [teacher.id, teacherName(teacher)]));
  const roomName = new Map(rooms.data?.map((room) => [room.id, room.name]));
  const ready = lessons.data && subjects.data && teachers.data && rooms.data && schoolClass;

  const own = lessons.data?.filter((lesson) => lesson.classIds.includes(schoolClass?.id ?? ""));
  const total = (list: Lesson[] = []) => list.reduce((sum, lesson) => sum + hoursOf(lesson), 0);
  const single = own?.filter((lesson) => !isMoving(lesson));
  const moving = total(own) - total(single);
  const week = schedule.data?.grades
    .find((grade) => grade.grade === schoolClass?.grade)
    ?.periodsByDay.reduce((sum, periods) => sum + periods, 0);

  const nameOf = (lesson: Lesson) =>
    `${schoolClass ? className(schoolClass) : ""} ${subjectName.get(lesson.sections[0]?.subjectId ?? "") ?? ""}`;
  const teacherText = (lesson: Lesson) =>
    lesson.sections[0]?.teacherIds.map((id) => teacherNames.get(id)).join(", ");

  /** 여러 학급에 같은 수업을 만든다. 일부만 실패하면 어느 학급이 남았는지 알려준다. */
  const addToClasses = async (values: Values, body: object) => {
    let last: Lesson | undefined;
    let reason: unknown;
    const failed: string[] = [];
    for (const target of classes.data?.filter((item) => values.classIds.includes(item.id)) ?? []) {
      try {
        last = await request<Lesson>("POST", path, { ...body, classIds: [target.id] });
      } catch (error) {
        reason = error;
        failed.push(className(target));
      }
    }
    if (!last) throw reason;
    const subject = subjectName.get(values.section.subjectId);
    if (failed.length > 0) {
      return {
        item: last,
        warning: `${failed.join(", ")}에는 ${subject} 수업을 추가하지 못했어요. ${messageOf(reason)}`,
      };
    }
    const count = values.classIds.length;
    return {
      item: last,
      message:
        count > 1
          ? `${count}개 학급에 ${subject} 수업을 추가했어요`
          : `${subject} 수업을 추가했어요`,
    };
  };

  return (
    <RecordScreen<Lesson, Values>
      key={schoolClass?.id}
      kind="수업"
      items={ready ? single : undefined}
      loadError={lessons.error ?? classes.error ?? subjects.error ?? teachers.error ?? rooms.error}
      heading={
        schoolClass && (
          <div className={styles.heading}>
            <Picker
              aria-label="학급 바꾸기"
              size="medium"
              value={schoolClass.id}
              options={(classes.data ?? []).map((item) => ({
                value: item.id,
                label: className(item),
              }))}
              onValueChange={(id) => leave(() => setPickedClass(id))}
            />
            <span className="t5Regular">
              주당 <strong className="t5Bold">{total(own)}시간</strong>
              {week !== undefined && ` / ${week}시간`}
              {moving > 0 && <span className="muted"> · 이동수업 {moving}시간 포함</span>}
            </span>
          </div>
        )
      }
      columns={[
        {
          header: "과목",
          width: "22%",
          cell: (lesson) => subjectName.get(lesson.sections[0]?.subjectId ?? ""),
        },
        { header: "교사", width: "26%", cell: teacherText },
        { header: "주당 시수", width: "18%", cell: (lesson) => splitText(lesson.blocks) },
        {
          header: "교실",
          width: "20%",
          cell: (lesson) =>
            roomName.get(lesson.sections[0]?.roomId ?? "") ?? (
              <span className="muted">학급 교실</span>
            ),
        },
        { header: "정한 시간", width: "14%", cell: (lesson) => fixedText(lesson.fixedSlots) },
      ]}
      nameOf={nameOf}
      searchText={(lesson) => `${nameOf(lesson)} ${teacherText(lesson)}`}
      toValues={(lesson) => ({
        classIds: lesson?.classIds ?? (schoolClass ? [schoolClass.id] : []),
        section: pickSection(lesson?.sections[0]),
        hours: lesson ? String(hoursOf(lesson)) : "",
        blocks: lesson?.blocks ?? [],
        fixedSlots: lesson?.fixedSlots ?? [],
      })}
      validate={(values) => ({
        classIds: values.classIds.length > 0 ? undefined : "학급을 골라 주세요.",
        section: sectionError(values.section),
        hours: values.blocks.length > 0 ? undefined : `1~${MAX_HOURS}시간으로 입력해 주세요.`,
      })}
      Form={Form}
      save={async (values, lesson) => {
        const body = {
          name: lesson?.name ?? null,
          classIds: values.classIds,
          blocks: values.blocks,
          sections: [values.section],
          fixedSlots: values.fixedSlots,
        };
        return lesson
          ? { item: await save<Lesson>(path, lesson.id, body) }
          : addToClasses(values, body);
      }}
      remove={(lesson) => remove(path, lesson.id)}
      empty="아직 이 학급의 수업이 없어요. 오른쪽에서 학급을 여러 개 골라 한 번에 추가할 수 있어요."
    />
  );
}

/** 저장할 내용만 남긴다. 서버가 붙인 id가 섞이면 바꾼 것이 없어도 바뀐 것으로 보인다. */
export const pickSection = (section?: Section): Section => ({
  subjectId: section?.subjectId ?? "",
  roomId: section?.roomId ?? null,
  teacherIds: section?.teacherIds ?? [],
});

export const sectionError = (section: Section) =>
  !section.subjectId
    ? "과목을 골라 주세요."
    : section.teacherIds.length === 0
      ? "교사를 골라 주세요."
      : undefined;
