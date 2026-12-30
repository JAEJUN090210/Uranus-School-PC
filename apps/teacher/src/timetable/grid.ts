import { className, isMoving, type Schedule, type Section, teacherName } from "../masterData/data";
import type { Names } from "../masterData/issues";
import type { Block, PlacedLesson } from "./data";

/** 누구의 시간표로 보는지. */
export type View = "class" | "teacher" | "room";

export interface Cell {
  block: Block;
  lesson: PlacedLesson;
  title: string;
  detail: string;
  /** detail을 나눠 적을 때 쓰는 이름. */
  names: Record<"subjects" | "classes" | "teachers" | "rooms", string>;
}

/** 같은 시간에 겹치는 수업을 묶은 것. 겹치지 않으면 cells가 하나다. */
export interface Cluster {
  day: number;
  from: number;
  /** 마지막 교시. */
  to: number;
  cells: Cell[];
}

type Lookup = Omit<Names, "lessons">;

const inView = (section: Section, view: View, id: string) =>
  view === "teacher" ? section.teacherIds.includes(id) : section.roomId === id;

const unique = (names: (string | undefined)[]) =>
  [...new Set(names.filter((name) => name !== undefined))].join(", ");

/** 고른 학급, 교사, 교실의 수업. 이동수업은 그 교사나 교실의 분반만 보여준다. */
export function cellsOf(lessons: PlacedLesson[], view: View, id: string, names: Lookup): Cell[] {
  const nameOf = (items: { id: string; name: string }[], itemId: string | null) =>
    items.find((item) => item.id === itemId)?.name;
  return lessons.flatMap((lesson) => {
    const sections =
      view === "class"
        ? lesson.classIds.includes(id)
          ? lesson.sections
          : []
        : lesson.sections.filter((section) => inView(section, view, id));
    if (sections.length === 0) return [];
    const subjects = unique(sections.map((section) => nameOf(names.subjects, section.subjectId)));
    const rooms = unique(sections.map((section) => nameOf(names.rooms, section.roomId)));
    const teachers = unique(
      sections
        .flatMap((section) => section.teacherIds)
        .map((teacherId) => names.teachers.find((teacher) => teacher.id === teacherId))
        .map((teacher) => teacher && teacherName(teacher)),
    );
    const classes = unique(
      names.classes.filter((item) => lesson.classIds.includes(item.id)).map(className),
    );
    const bundle = view === "class" && isMoving(lesson) && lesson.name;
    const detail = {
      class: bundle ? [subjects] : [teachers, rooms],
      teacher: [classes, rooms],
      room: [classes, teachers],
    }[view];
    return lesson.blocks.map((block) => ({
      block,
      lesson,
      title: bundle || subjects,
      detail: detail.filter(Boolean).join(" · "),
      names: { subjects, classes, teachers, rooms },
    }));
  });
}

/** 놓인 수업을 요일별로 모으고, 시간이 겹치는 수업끼리 묶는다. */
export function clustersOf(cells: Cell[]): Cluster[] {
  const clusters: Cluster[] = [];
  const placed = cells
    .filter((cell) => cell.block.day !== null)
    .sort((a, b) => Number(a.block.period) - Number(b.block.period));
  for (const cell of placed) {
    const { day, period, length } = cell.block as { day: number; period: number; length: number };
    const to = period + length - 1;
    const last = clusters.findLast((cluster) => cluster.day === day);
    if (last && period <= last.to) {
      last.cells.push(cell);
      last.to = Math.max(last.to, to);
    } else {
      clusters.push({ day, from: period, to, cells: [cell] });
    }
  }
  return clusters;
}

/** 요일마다 수업하는 교시 수. 교사와 교실은 가장 긴 학년에 맞춘다. */
export function periodsByDay(
  schedule: Schedule,
  view: View,
  id: string,
  classes: Names["classes"],
): number[] {
  const grade = view === "class" ? classes.find((item) => item.id === id)?.grade : undefined;
  const grades = schedule.grades.filter((item) => grade === undefined || item.grade === grade);
  return [0, 1, 2, 3, 4].map((day) =>
    Math.max(0, ...grades.map((item) => item.periodsByDay[day] ?? 0)),
  );
}

/** 보기를 바꿀 때 고를 수 있는 대상. 수업이 없는 교사와 교실은 뺀다. */
export function targetsOf(
  lessons: PlacedLesson[],
  view: View,
  names: Lookup,
): { value: string; label: string }[] {
  if (view === "class") {
    return names.classes.map((item) => ({ value: item.id, label: className(item) }));
  }
  const sections = lessons.flatMap((lesson) => lesson.sections);
  return view === "teacher"
    ? names.teachers
        .filter((item) => sections.some((section) => section.teacherIds.includes(item.id)))
        .map((item) => ({ value: item.id, label: teacherName(item) }))
    : names.rooms
        .filter((item) => sections.some((section) => section.roomId === item.id))
        .map((item) => ({ value: item.id, label: item.name }));
}
