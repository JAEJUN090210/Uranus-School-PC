import { ActionButton } from "@seed-design/react";
import { FormField } from "@uranus/shared/components/FormField";
import { useMemo } from "react";
import {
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
  classNames,
  fixedText,
  MAX_HOURS,
  SectionFields,
  sameTeacherTwice,
  splitText,
  TimeFields,
} from "./LessonFields";
import styles from "./LessonFields.module.css";
import { pickSection, sectionError } from "./Lessons";
import { keepValidSlots } from "./lessonRules";
import { type FormProps, RecordScreen } from "./RecordScreen";

interface Values {
  name: string;
  classIds: string[];
  hours: string;
  blocks: number[];
  fixedSlots: FixedSlot[];
  sections: Section[];
}

function MovingForm({ values, errors, change, termId }: FormProps<Values> & { termId: string }) {
  const classes = useClasses(termId).data ?? [];
  const schedule = useSchedule(termId).data;
  const setSection = (index: number, section: Section) =>
    change({ sections: values.sections.map((item, other) => (other === index ? section : item)) });
  return (
    <>
      <FormField
        label="묶음 이름"
        description="선택 A처럼 정해 주세요. 시간표에 보여요."
        value={values.name}
        onValueChange={(name) => change({ name })}
        error={errors.name}
        maxLength={50}
      />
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
      <TimeFields
        termId={termId}
        classIds={values.classIds}
        hours={values.hours}
        blocks={values.blocks}
        fixedSlots={values.fixedSlots}
        change={change}
        error={errors.hours}
      />
      {values.sections.map((section, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 분반은 순서가 곧 이름이다.
        <section key={index} className={styles.section} aria-label={`${index + 1}분반`}>
          <div className={styles.sectionTitle}>
            <h3 className="t5Bold">{index + 1}분반</h3>
            {values.sections.length > 1 && (
              <ActionButton
                type="button"
                variant="ghost"
                size="small"
                aria-label={`${index + 1}분반 빼기`}
                onClick={() =>
                  change({ sections: values.sections.filter((_, other) => other !== index) })
                }
              >
                빼기
              </ActionButton>
            )}
          </div>
          <SectionFields
            value={section}
            onValueChange={(next) => setSection(index, next)}
            defaultRoom="정하지 않음"
          />
        </section>
      ))}
      <ActionButton
        type="button"
        variant="neutralWeak"
        size="medium"
        onClick={() => change({ sections: [...values.sections, pickSection()] })}
      >
        분반 추가
      </ActionButton>
      {errors.sections && (
        <p className={`t4Regular ${styles.error}`} role="alert">
          {errors.sections}
        </p>
      )}
    </>
  );
}

/** 저장하지 못할 분반이 있으면 몇 번째인지 알려준다. */
export function sectionsError(sections: Section[]): string | undefined {
  const index = sections.findIndex((section) => sectionError(section));
  if (index >= 0) return `${index + 1}분반: ${sectionError(sections[index] as Section)}`;
  if (sameTeacherTwice(sections)) return "한 교사가 같은 시간에 두 분반을 맡을 수 없어요.";
  const rooms = sections.flatMap((section) => section.roomId ?? []);
  if (new Set(rooms).size !== rooms.length) return "두 분반이 같은 교실을 쓸 수 없어요.";
  return undefined;
}

export function MovingLessons({ termId }: { termId: string }) {
  const path = `/admin/terms/${termId}/lessons`;
  const lessons = useLessons(termId);
  const classes = useClasses(termId);
  const subjects = useSubjects();
  const teachers = useTeachers();
  const rooms = useRooms();

  const Form = useMemo(
    () => (props: FormProps<Values>) => <MovingForm {...props} termId={termId} />,
    [termId],
  );

  if (classes.data?.length === 0) {
    return <p className="t5Regular muted">학급을 먼저 추가하면 이동수업을 정할 수 있어요.</p>;
  }
  const subjectName = new Map(subjects.data?.map((subject) => [subject.id, subject.name]));
  const teacherNames = new Map(teachers.data?.map((teacher) => [teacher.id, teacherName(teacher)]));
  const ready = classes.data && subjects.data && teachers.data && rooms.data;
  const sectionText = (lesson: Lesson) =>
    lesson.sections.map((section) => subjectName.get(section.subjectId)).join(", ");

  return (
    <RecordScreen<Lesson, Values>
      kind="이동수업"
      items={ready && lessons.data?.filter(isMoving)}
      loadError={lessons.error ?? classes.error ?? subjects.error ?? teachers.error ?? rooms.error}
      columns={[
        { header: "묶음 이름", width: "20%", cell: (lesson) => lesson.name },
        {
          header: "학급",
          width: "24%",
          cell: (lesson) => classNames(classes.data, lesson.classIds),
        },
        { header: "주당 시수", width: "16%", cell: (lesson) => splitText(lesson.blocks) },
        { header: "분반", width: "28%", cell: sectionText },
        { header: "정한 시간", width: "12%", cell: (lesson) => fixedText(lesson.fixedSlots) },
      ]}
      nameOf={(lesson) => lesson.name ?? "이동수업"}
      searchText={(lesson) =>
        [
          lesson.name,
          classNames(classes.data, lesson.classIds),
          sectionText(lesson),
          ...lesson.sections.flatMap((section) =>
            section.teacherIds.map((id) => teacherNames.get(id)),
          ),
        ].join(" ")
      }
      toValues={(lesson) => ({
        name: lesson?.name ?? "",
        classIds: lesson?.classIds ?? [],
        hours: lesson ? String(hoursOf(lesson)) : "",
        blocks: lesson?.blocks ?? [],
        fixedSlots: lesson?.fixedSlots ?? [],
        sections: lesson?.sections.map(pickSection) ?? [pickSection(), pickSection()],
      })}
      validate={(values) => ({
        name: values.name.trim() ? undefined : "묶음 이름을 입력해 주세요.",
        classIds: values.classIds.length > 0 ? undefined : "학급을 골라 주세요.",
        hours: values.blocks.length > 0 ? undefined : `1~${MAX_HOURS}시간으로 입력해 주세요.`,
        sections:
          sectionsError(values.sections) ??
          (values.classIds.length === 1 && values.sections.length === 1
            ? "학급이 하나면 분반이 두 개 이상이어야 해요. 아니면 '수업'에서 추가해 주세요."
            : undefined),
      })}
      Form={Form}
      save={async (values, lesson) => ({
        item: await save<Lesson>(path, lesson?.id, {
          name: values.name.trim(),
          classIds: values.classIds,
          blocks: values.blocks,
          sections: values.sections,
          fixedSlots: values.fixedSlots,
        }),
      })}
      remove={(lesson) => remove(path, lesson.id)}
      empty="아직 이동수업이 없어요. 여러 학급이 같은 시간에 과목별로 나뉘어 듣는 수업을 추가해 주세요."
    />
  );
}
