import { className, type Slot, teacherName } from "../masterData/data";
import type { Names } from "../masterData/issues";
import type { Block, PlacedLesson } from "./data";
import { NOTES } from "./notes";

/** 서버에 저장할 수업의 자리. slot이 null이면 시간표에서 빼 둔다. */
export interface Placement {
  blockId: string;
  slot: Slot | null;
  pinned: boolean;
}

/** 고른 수업을 slot으로 옮길 때 함께 할 이동과 그 뒤에 생기는 문제. */
export interface Option {
  slot: Slot;
  /** 맞바꿀 수 있으면 그 자리에 있던 수업의 이동도 들어 있다. */
  moves: { blockId: string; slot: Slot }[];
  problems: string[];
  warnings: string[];
  conflictingBlockIds: string[];
}

/** good은 문제없이, warn은 살펴볼 내용이 생기고, bad는 공개할 수 없게 된다. */
export interface Target {
  tone: "good" | "warn" | "bad";
  note: string;
  /** 놓은 뒤의 모습. 첫 번째는 고른 수업이고, 나머지는 맞바꿔 옮겨질 수업이다. */
  after: { blockId: string; title: string; slot: Slot; length: number }[];
}

type Lookup = Omit<Names, "lessons">;

export const blockOf = (lessons: PlacedLesson[], blockId: string) => {
  for (const lesson of lessons) {
    const block = lesson.blocks.find((item) => item.id === blockId);
    if (block) return { lesson, block };
  }
  return undefined;
};

export const slotOf = (block: Block): Slot | null =>
  block.day === null || block.period === null ? null : { day: block.day, period: block.period };

/** 되돌릴 수 있게 옮기기 전의 자리를 적어 둔다. */
export const placementsOf = (lessons: PlacedLesson[], blockIds: string[]): Placement[] =>
  blockIds.flatMap((blockId) => {
    const found = blockOf(lessons, blockId);
    return found ? [{ blockId, slot: slotOf(found.block), pinned: found.block.pinned }] : [];
  });

/** 고정한 수업을 옮기면 새 자리에 고정한다. */
export const placementsFor = (lessons: PlacedLesson[], option: Option): Placement[] =>
  option.moves.map(({ blockId, slot }) => ({
    blockId,
    slot,
    pinned: blockOf(lessons, blockId)?.block.pinned ?? false,
  }));

/** 칸에 놓으면 어떻게 되는지 짧게 적는다. */
export function targetOf(option: Option, lessons: PlacedLesson[], names: Lookup): Target {
  const after = option.moves.flatMap(({ blockId, slot }) => {
    const found = blockOf(lessons, blockId);
    if (!found) return [];
    return [{ blockId, slot, title: titleOf(found.lesson, names), length: found.block.length }];
  });
  if (option.problems.length > 0) {
    return { tone: "bad", note: reasonOf(option, lessons, names), after };
  }
  if (option.warnings.length > 0) return { tone: "warn", note: "같은 날 두 번", after };
  return { tone: "good", note: option.moves.length > 1 ? "맞바꾸기" : "옮기기", after };
}

/** 이동수업은 묶음 이름, 나머지는 과목 이름으로 부른다. */
const titleOf = (lesson: PlacedLesson, names: Lookup) =>
  lesson.name ??
  names.subjects.find((subject) => subject.id === lesson.sections[0]?.subjectId)?.name ??
  "";

function reasonOf(option: Option, lessons: PlacedLesson[], names: Lookup): string {
  const { problems } = option;
  const find = (blockIds: string[]) =>
    blockIds.flatMap((blockId) => blockOf(lessons, blockId) ?? []);
  const moved = find(option.moves.map((move) => move.blockId));
  const others = find(option.conflictingBlockIds);
  const ids = (list: typeof moved, pick: (section: PlacedLesson["sections"][number]) => string[]) =>
    new Set(list.flatMap(({ lesson }) => lesson.sections.flatMap(pick)));

  if (problems.includes("CLASS_OVERLAP")) {
    return others.some(({ block }) => block.fixed || block.pinned)
      ? "고정된 수업"
      : "수업 길이가 달라요";
  }
  if (problems.includes("TEACHER_OVERLAP")) {
    const busy = ids(moved, (section) => section.teacherIds);
    for (const { lesson } of others) {
      const teacher = names.teachers.find(
        (item) =>
          busy.has(item.id) &&
          lesson.sections.some((section) => section.teacherIds.includes(item.id)),
      );
      if (!teacher) continue;
      const first = names.classes.find((item) => item.id === lesson.classIds[0]);
      return `${teacherName(teacher)} ${first ? className(first) : ""} 수업`;
    }
  }
  if (problems.includes("ROOM_OVERLAP")) {
    const busy = ids(moved, (section) => (section.roomId ? [section.roomId] : []));
    const room = names.rooms.find(
      (item) =>
        busy.has(item.id) &&
        others.some(({ lesson }) => lesson.sections.some((section) => section.roomId === item.id)),
    );
    if (room) return `${room.name} 사용 중`;
  }
  return NOTES[problems[0] ?? ""] ?? "문제가 생겨요";
}
