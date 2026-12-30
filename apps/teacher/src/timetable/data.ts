import { useQuery } from "@tanstack/react-query";
import { request } from "../api";
import { type Section, useClasses, useRooms, useSubjects, useTeachers } from "../masterData/data";
import type { Issue, Names } from "../masterData/issues";

export type Importance = "LOW" | "MEDIUM" | "HIGH";

export interface Timetable {
  id: string;
  termId: string;
  name: string;
  status: "QUEUED" | "RUNNING" | "DONE" | "FAILED" | "CANCELLED";
  minutes: number;
  subjectSpread: Importance;
  teacherBalance: Importance;
  periodVariety: Importance;
  /** 자동 편성이 지키지 못한 필수 조건의 수. 아직 계산 전이면 null이다. */
  hardPenalty: number | null;
  createdAt: string;
  startedAt: string | null;
  /** 공개한 시간표의 적용 시작일. 초안이면 null이다. */
  effectiveFrom: string | null;
}

/** 한 번에 이어서 하는 수업. 아직 놓지 못했으면 day와 period가 null이다. */
export interface Block {
  id: string;
  length: number;
  day: number | null;
  period: number | null;
  /** 다시 편성할 때 그대로 둔다. */
  pinned: boolean;
  /** 기초 자료에서 시간을 정한 수업이다. */
  fixed: boolean;
}

export interface PlacedLesson {
  sourceLessonId: string;
  name: string | null;
  classIds: string[];
  sections: Section[];
  blocks: Block[];
}

/** violations가 있으면 공개할 수 없다. warnings는 살펴볼 내용이다. */
export interface Detail {
  timetable: Timetable;
  lessons: PlacedLesson[];
  violations: Issue[];
  warnings: Issue[];
}

export const isGenerating = (timetable: Pick<Timetable, "status">) =>
  timetable.status === "QUEUED" || timetable.status === "RUNNING";

/** 편성은 서버에서 계속되므로, 끝날 때까지 상태를 다시 묻는다. 앱을 가려 두어도 묻는다. */
const WHILE_GENERATING = 2000;

export const useTimetables = (termId: string | undefined) => {
  const path = `/admin/terms/${termId}/timetables`;
  return useQuery({
    queryKey: [path],
    queryFn: () => request<Timetable[]>("GET", path),
    enabled: termId !== undefined,
    refetchInterval: (query) => (query.state.data?.some(isGenerating) ? WHILE_GENERATING : false),
    refetchIntervalInBackground: true,
  });
};

export const useTimetable = (id: string) => {
  const path = `/admin/timetables/${id}`;
  return useQuery({ queryKey: [path], queryFn: () => request<Detail>("GET", path) });
};

/** id를 이름으로 바꿀 때 쓰는 자료. 모두 불러오기 전이면 undefined이다. */
export function useNames(termId: string): Omit<Names, "lessons"> | undefined {
  const classes = useClasses(termId).data;
  const teachers = useTeachers().data;
  const rooms = useRooms().data;
  const subjects = useSubjects().data;
  if (!classes || !teachers || !rooms || !subjects) return undefined;
  return { classes, teachers, rooms, subjects };
}

export const shortDate = (date: string) => {
  const [, month, day] = date.split("-").map(Number);
  return `${month}월 ${day}일`;
};
