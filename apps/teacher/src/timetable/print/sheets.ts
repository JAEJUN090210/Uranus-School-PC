import { className, type Schedule } from "../../masterData/data";
import type { Names } from "../../masterData/issues";
import type { PlacedLesson } from "../data";
import { type Cell, cellsOf, clustersOf, periodsByDay, targetsOf, type View } from "../grid";

/** all로 시작하는 것은 모든 학급이나 교사를 한 표에 모은 것이다. */
export type Kind = View | "allClasses" | "allTeachers";
export type Paper = "A4" | "A3";

type Lookup = Omit<Names, "lessons">;

/** 가로로 놓은 종이의 크기(mm). */
export const PAPERS: Record<Paper, { width: number; height: number }> = {
  A4: { width: 297, height: 210 },
  A3: { width: 420, height: 297 },
};

/** 한눈에 보는 표에서 한 장에 들어가는 줄 수. */
const ROWS = {
  allTeachers: { A4: 20, A3: 30 },
  allClasses: { A4: 22, A3: 34 },
};

export interface WeekSheet {
  type: "week";
  title: string;
  /** 교시마다 요일별 칸. 앞 교시에서 이어지는 칸은 null이다. */
  rows: { period: number; startsAt: string; days: (WeekCell | null)[] }[];
}

export interface WeekCell {
  /** 이어지는 교시 수. */
  span: number;
  /** 시간이 겹치는 수업이 있으면 여러 개다. */
  lessons: { title: string; lines: string[] }[];
}

export interface TeachersSheet {
  type: "allTeachers";
  title: string;
  /** 요일마다 보여줄 교시 수. */
  days: number[];
  rows: { teacher: string; cells: string[][]; hours: number }[];
  /** 여러 장이면 "1 / 3"처럼 적는다. */
  page: string;
}

export interface ClassesSheet {
  type: "allClasses";
  title: string;
  days: number[];
  /** 학년마다 묶은 학급. */
  grades: { grade: number; rows: { number: number; cells: ClassCell[] }[] }[];
  page: string;
}

export interface ClassCell {
  lines: string[];
  /** 이동수업의 묶음 이름처럼 긴 말은 줄을 바꿔 적는다. */
  wrap: boolean;
}

export type Sheet = WeekSheet | TeachersSheet | ClassesSheet;

const linesOf = ({ title, names }: Cell, view: View, withTeacher: boolean) => {
  const teachers = withTeacher ? names.teachers : "";
  // 이동수업은 묶음 이름 아래에 과목을 적는다. 분반마다 교사와 교실이 달라 함께 적지 않는다.
  if (view === "class" && title !== names.subjects) return [names.subjects];
  return {
    class: [teachers, names.rooms],
    teacher: [names.classes, names.rooms],
    room: [names.classes, teachers],
  }[view].filter(Boolean);
};

/** 학급, 교사, 교실 하나를 한 장에 담는다. */
export function weekSheets(
  lessons: PlacedLesson[],
  view: View,
  ids: string[],
  names: Lookup,
  schedule: Schedule,
  withTeacher: boolean,
): WeekSheet[] {
  return targetsOf(lessons, view, names)
    .filter((target) => ids.includes(target.value))
    .map(({ value: id, label }) => {
      const clusters = clustersOf(cellsOf(lessons, view, id, names));
      const count = Math.max(
        1,
        ...periodsByDay(schedule, view, id, names.classes),
        ...clusters.map((cluster) => cluster.to),
      );
      const schoolClass = names.classes.find((item) => item.id === id);
      return {
        type: "week",
        title: {
          class: `${schoolClass?.grade}학년 ${schoolClass?.number}반 시간표`,
          teacher: `${label} 선생님 시간표`,
          room: `${label} 시간표`,
        }[view],
        rows: Array.from({ length: count }, (_, index) => {
          const period = index + 1;
          return {
            period,
            startsAt: schedule.periods[index]?.startsAt.slice(0, 5) ?? "",
            days: [1, 2, 3, 4, 5].map((day) => {
              const cluster = clusters.find(
                (item) => item.day === day && item.from <= period && period <= item.to,
              );
              if (!cluster) return { span: 1, lessons: [] };
              if (cluster.from !== period) return null;
              return {
                span: cluster.to - cluster.from + 1,
                lessons: cluster.cells.map((cell) => ({
                  title: cell.title,
                  lines: linesOf(cell, view, withTeacher),
                })),
              };
            }),
          };
        }),
      };
    });
}

/** 요일마다 가장 늦은 교시. 수업이 없는 교시는 칸을 만들지 않는다. */
const lastPeriods = (lessons: PlacedLesson[], schedule: Schedule): number[] =>
  [1, 2, 3, 4, 5].map((day) =>
    Math.max(
      1,
      ...schedule.grades.map((grade) => grade.periodsByDay[day - 1] ?? 0),
      ...lessons
        .flatMap((lesson) => lesson.blocks)
        .filter((block) => block.day === day)
        .map((block) => (block.period ?? 1) + block.length - 1),
    ),
  );

/** 요일과 교시 순서로 늘어놓은 칸에 수업을 담는다. 이어지는 수업은 교시마다 적는다. */
function fill<T>(
  days: number[],
  cells: Cell[],
  empty: () => T,
  put: (slot: T, cell: Cell) => void,
) {
  const slots = days.map((periods) => Array.from({ length: periods }, empty));
  let hours = 0;
  for (const cell of cells) {
    const { day, period, length } = cell.block;
    if (day === null || period === null) continue;
    for (let offset = 0; offset < length; offset++) {
      const slot = slots[day - 1]?.[period - 1 + offset];
      if (slot) put(slot, cell);
      hours++;
    }
  }
  return { cells: slots.flat(), hours };
}

const pageOf = (index: number, count: number) => (count > 1 ? `${index + 1} / ${count}` : "");

/** 수업이 있는 모든 교사를 한 표에 모으고, 종이에 맞게 나눈다. */
export function teacherSheets(
  lessons: PlacedLesson[],
  names: Lookup,
  schedule: Schedule,
  paper: Paper,
): TeachersSheet[] {
  const days = lastPeriods(lessons, schedule);
  const rows = targetsOf(lessons, "teacher", names).map(({ value: id, label }) => ({
    teacher: label,
    ...fill<string[]>(
      days,
      cellsOf(lessons, "teacher", id, names),
      () => [],
      (slot, { lesson }) => {
        const section = lesson.sections.find((item) => item.teacherIds.includes(id));
        const subject = names.subjects.find((item) => item.id === section?.subjectId);
        const [first, ...others] = names.classes.filter((item) =>
          lesson.classIds.includes(item.id),
        );
        if (subject) slot.push(subject.shortName);
        if (first) slot.push(`${className(first)}${others.length > 0 ? "+" : ""}`);
      },
    ),
  }));
  const size = ROWS.allTeachers[paper];
  const count = Math.ceil(rows.length / size);
  return Array.from({ length: count }, (_, index) => ({
    type: "allTeachers",
    title: "전체 교사 시간표",
    days,
    rows: rows.slice(index * size, (index + 1) * size),
    page: pageOf(index, count),
  }));
}

/**
 * 좁은 칸에 두 글자로 적을 교사 이름. 앞 두 글자가 같은 교사가 있으면 첫 글자와 끝 글자를 적는다.
 * 그래도 같으면 이름을 모두 적는다.
 */
export function shortTeacher(name: string, all: string[]): string {
  const ways = [
    (text: string) => text.slice(0, 2),
    (text: string) => text.slice(0, 1) + text.slice(-1),
  ];
  const way = ways.find((shorten) => {
    const short = shorten(name);
    return all.filter((other) => shorten(other) === short).length <= 1;
  });
  return way ? way(name) : name;
}

/** 모든 학급을 한 표에 모은다. 되도록 한 학년이 두 장으로 갈라지지 않게 나눈다. */
export function classSheets(
  lessons: PlacedLesson[],
  names: Lookup,
  schedule: Schedule,
  paper: Paper,
  withTeacher: boolean,
  schoolYear: number,
): ClassesSheet[] {
  const days = lastPeriods(lessons, schedule);
  const teacherIds = new Set(
    lessons.flatMap((lesson) => lesson.sections.flatMap((section) => section.teacherIds)),
  );
  const teachers = names.teachers.filter((teacher) => teacherIds.has(teacher.id));
  const allNames = teachers.map((teacher) => teacher.name);

  const cellOf = (slot: ClassCell, { lesson, title, names: cellNames }: Cell) => {
    if (title !== cellNames.subjects) {
      slot.lines.push(title);
      slot.wrap = true;
      return;
    }
    const [section] = lesson.sections;
    const subject = names.subjects.find((item) => item.id === section?.subjectId);
    if (subject) slot.lines.push(subject.shortName);
    const teacher = teachers.find((item) => item.id === section?.teacherIds[0]);
    if (teacher && withTeacher) slot.lines.push(shortTeacher(teacher.name, allNames));
  };
  const rowOf = (schoolClass: Lookup["classes"][number]) => ({
    number: schoolClass.number,
    cells: fill<ClassCell>(
      days,
      cellsOf(lessons, "class", schoolClass.id, names),
      () => ({ lines: [], wrap: false }),
      cellOf,
    ).cells,
  });

  const size = ROWS.allClasses[paper];
  const pages: ClassesSheet["grades"][] = [[]];
  let used = 0;
  for (const grade of [...new Set(names.classes.map((item) => item.grade))].sort()) {
    const rows = names.classes.filter((item) => item.grade === grade).map(rowOf);
    if (used > 0 && used + rows.length > size) {
      pages.push([]);
      used = 0;
    }
    // 한 학년이 한 장보다 길면 나눌 수밖에 없다.
    for (let from = 0; from < rows.length; from += size) {
      if (from > 0) {
        pages.push([]);
        used = 0;
      }
      const part = rows.slice(from, from + size);
      pages.at(-1)?.push({ grade, rows: part });
      used += part.length;
    }
  }
  return pages
    .filter((grades) => grades.length > 0)
    .map((grades, index, { length }) => ({
      type: "allClasses",
      title: `전체 시간표(${schoolYear})`,
      days,
      grades,
      page: pageOf(index, length),
    }));
}
