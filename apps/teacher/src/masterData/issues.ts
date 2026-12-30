import {
  className,
  type Lesson,
  type Room,
  type SchoolClass,
  type Slot,
  type Subject,
  type Teacher,
  teacherName,
} from "./data";
import { DAYS } from "./slots";

/** 서버가 찾은 문제. 이름 대신 id만 들어 있다. */
export interface Issue {
  type: string;
  slot: (Omit<Slot, "period"> & { period: number | null }) | null;
  /** 문제가 생긴 수업의 자리. */
  blockIds?: string[];
  lessonIds: string[];
  classId: string | null;
  teacherId: string | null;
  roomId: string | null;
  actual: number | null;
  limit: number | null;
}

export interface Names {
  classes: SchoolClass[];
  teachers: Teacher[];
  rooms: Room[];
  subjects: Subject[];
  lessons: Pick<Lesson, "id" | "name" | "classIds" | "sections">[];
}

/** 문제를 사용자가 고칠 수 있는 문장으로 바꾼다. */
export function issueText(issue: Issue, names: Names): string {
  const schoolClass = names.classes.find((item) => item.id === issue.classId);
  const teacher = names.teachers.find((item) => item.id === issue.teacherId);
  const room = names.rooms.find((item) => item.id === issue.roomId)?.name;
  const who = teacher ? `${teacherName(teacher)} 선생님` : "";
  const where = schoolClass ? className(schoolClass) : "";
  const when = issue.slot
    ? `${DAYS[issue.slot.day - 1]}요일${issue.slot.period ? ` ${issue.slot.period}교시` : ""}`
    : "";
  const lessons = issue.lessonIds
    .map((id) => {
      const lesson = names.lessons.find((item) => item.id === id);
      if (!lesson) return "삭제된 수업";
      const classes = names.classes.filter((item) => lesson.classIds.includes(item.id));
      const subject = names.subjects.find((item) => item.id === lesson.sections[0]?.subjectId);
      return lesson.name ?? `${classes.map(className).join(", ")} ${subject?.name ?? ""}`;
    })
    .join(", ");
  const { actual, limit } = issue;

  switch (issue.type) {
    case "NO_LESSONS":
      return "아직 수업이 없어요. 수업을 먼저 추가해 주세요.";
    case "NO_SCHEDULE":
      return `${where}의 학년이 일과에 없어요. 일과에서 학년별 수업 교시를 정해 주세요.`;
    case "CLASS_OVERBOOKED":
      return `${where}의 수업이 ${actual}시간이라 주 ${limit}교시를 넘어요.`;
    case "CLASS_HAS_EMPTY_PERIODS":
      return `${where}의 수업이 ${actual}시간이라 주 ${limit}교시 중 ${(limit ?? 0) - (actual ?? 0)}교시가 비어요.`;
    case "TEACHER_OVERBOOKED":
      return `${who}의 수업이 ${actual}시간인데 넣을 수 있는 시간은 ${limit}시간이에요. 수업 제한이나 불가 시간을 확인해 주세요.`;
    case "ROOM_OVERBOOKED":
      return `${room}에서 하는 수업이 ${actual}시간이라 주 ${limit}교시를 넘어요.`;
    case "NO_POSSIBLE_START":
      return `${lessons} 수업을 넣을 수 있는 시간이 없어요. 교사의 불가 시간과 이어서 하는 시간을 확인해 주세요.`;
    case "INACTIVE_TEACHER":
      return `${who}은 시간표에서 제외했는데 수업을 맡고 있어요: ${lessons}`;
    case "CLASS_OVERLAP":
      return `${where}의 수업이 ${when}에 겹쳐요: ${lessons}`;
    case "TEACHER_OVERLAP":
      return `${who}의 수업이 ${when}에 겹쳐요: ${lessons}`;
    case "ROOM_OVERLAP":
      return `${room}을 ${when}에 함께 써요: ${lessons}`;
    case "OUTSIDE_SCHEDULE":
      return `${where}은 ${when}에 수업이 없는데 ${lessons} 수업을 정해 두었어요.`;
    case "TEACHER_UNAVAILABLE":
      return `${who}은 ${when}에 수업할 수 없는데 ${lessons} 수업을 정해 두었어요.`;
    case "TEACHER_DAILY_LIMIT":
      return `${who}의 ${when} 수업이 ${actual}시간이라 하루 최대 ${limit}시간을 넘어요.`;
    case "TEACHER_CONSECUTIVE_LIMIT":
      return `${who}의 ${when} 수업이 ${actual}시간 이어져서 최대 ${limit}시간을 넘어요.`;
    case "UNPLACED":
      return `${lessons} 수업을 놓지 못했어요.`;
    case "FIXED_MOVED":
      return `${lessons} 수업이 정해 둔 시간이 아닌 ${when}에 있어요.`;
    case "SUBJECT_REPEATED_IN_DAY":
      return `${lessons} 수업이 ${when}에 ${issue.blockIds?.length ?? 2}번 있어요.`;
    case "SUBJECT_ALWAYS_SAME_PERIOD":
      return `${lessons} 수업이 늘 같은 교시에 있어요.`;
    case "TEACHER_UNBALANCED":
      return `${who}의 수업이 가장 많은 날과 적은 날의 차이가 ${actual}시간이에요.`;
    default:
      return "알 수 없는 문제가 있어요. 앱을 새 버전으로 바꾼 뒤 다시 확인해 주세요.";
  }
}
