import { useQuery } from "@tanstack/react-query";
import { type Me, request } from "../api";
import type { Issue } from "./issues";

export interface Term {
  id: string;
  schoolYear: number;
  semester: number;
  startsOn: string;
  endsOn: string;
}

export interface Subject {
  id: string;
  name: string;
  shortName: string;
}

export interface Room {
  id: string;
  name: string;
  type: string;
}

export interface Teacher {
  id: string;
  name: string;
  label: string | null;
  active: boolean;
  accountId: string | null;
  subjectIds: string[];
}

/** 요일은 1(월)~5(금)이다. */
export interface Slot {
  day: number;
  period: number;
}

export interface TeacherCondition {
  teacherId: string;
  maxDailyLessons: number | null;
  maxConsecutiveLessons: number | null;
  unavailable: Slot[];
}

export interface SchoolClass {
  id: string;
  grade: number;
  number: number;
  homeRoomId: string | null;
}

/** 교실이 null이면 학급 교실에서 수업한다. */
export interface Section {
  subjectId: string;
  roomId: string | null;
  teacherIds: string[];
}

/** block은 blocks에서의 순서(0부터)이다. */
export interface FixedSlot extends Slot {
  block: number;
}

/** blocks는 주당 시수를 나누는 방식이다. [2, 1]은 2시간 연속 한 번과 1시간 한 번이다. */
export interface Lesson {
  id: string;
  name: string | null;
  classIds: string[];
  blocks: number[];
  sections: Section[];
  fixedSlots: FixedSlot[];
}

export interface Schedule {
  periods: { startsAt: string; endsAt: string }[];
  grades: { grade: number; periodsByDay: number[] }[];
}

export interface Settings {
  teacherNameVisibility: "FULL" | "MASKED" | "HIDDEN";
  swapApproval: "PEER_AND_ADMIN" | "PEER_ONLY";
  maxDailyLessons: number;
  maxConsecutiveLessons: number;
}

const useList = <T>(path: string, enabled = true) =>
  useQuery({ queryKey: [path], queryFn: () => request<T>("GET", path), enabled });

export const useTerms = (enabled = true) => useList<Term[]>("/admin/terms", enabled);
export const useSubjects = (enabled = true) => useList<Subject[]>("/admin/subjects", enabled);
export const useRooms = () => useList<Room[]>("/admin/rooms");
export const useTeachers = () => useList<Teacher[]>("/admin/teachers");
export const useSchool = () => useList<Me["school"]>("/admin/school");
export const useSettings = () => useList<Settings>("/admin/settings");

/** 학기에 딸린 자료. 아직 학기가 없으면 불러오지 않는다. */
const useTermData = <T>(termId: string | undefined, kind: string) =>
  useList<T>(`/admin/terms/${termId}/${kind}`, termId !== undefined);

export const useSchedule = (termId?: string) => useTermData<Schedule>(termId, "schedule");
export const useLessons = (termId?: string) => useTermData<Lesson[]>(termId, "lessons");
export const useTeacherConditions = (termId?: string) =>
  useTermData<TeacherCondition[]>(termId, "teacher-conditions");

export const useClasses = (termId?: string) => useTermData<SchoolClass[]>(termId, "classes");

/** 자동 편성을 하기 전에 고칠 곳. */
export const useCheck = (termId?: string) =>
  useTermData<{ errors: Issue[]; warnings: Issue[] }>(termId, "timetable-check");

export const className = (schoolClass: Pick<SchoolClass, "grade" | "number">) =>
  `${schoolClass.grade}-${schoolClass.number}`;

export const isMoving = (lesson: Pick<Lesson, "classIds" | "sections">) =>
  lesson.classIds.length > 1 || lesson.sections.length > 1;

export const hoursOf = (lesson: Pick<Lesson, "blocks">) =>
  lesson.blocks.reduce((sum, block) => sum + block, 0);

export const teacherName = (teacher: Pick<Teacher, "name" | "label">) =>
  teacher.label ? `${teacher.name}(${teacher.label})` : teacher.name;

/** id가 없으면 새로 만들고, 있으면 고친다. */
export const save = <T>(path: string, id: string | undefined, body: unknown) =>
  id ? request<T>("PUT", `${path}/${id}`, body) : request<T>("POST", path, body);

export const remove = (path: string, id: string) => request<null>("DELETE", `${path}/${id}`);

export const termName = (term: Pick<Term, "schoolYear" | "semester">) =>
  `${term.schoolYear}학년도 ${term.semester}학기`;

/** 마지막에 본 학기, 오늘이 속한 학기, 가장 최근 학기 순으로 고른다. */
export function pickTerm(terms: Term[], lastId: string | null, today: string): Term | undefined {
  return (
    terms.find((term) => term.id === lastId) ??
    terms.find((term) => term.startsOn <= today && today <= term.endsOn) ??
    [...terms].sort((a, b) => b.startsOn.localeCompare(a.startsOn))[0]
  );
}
