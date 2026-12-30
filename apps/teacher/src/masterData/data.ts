import { useQuery } from "@tanstack/react-query";
import { request } from "../api";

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

export interface Lesson {
  id: string;
  blocks: number[];
  sections: { teacherIds: string[] }[];
}

export interface Schedule {
  periods: { startsAt: string; endsAt: string }[];
  grades: { grade: number; periodsByDay: number[] }[];
}

export interface Settings {
  maxDailyLessons: number;
  maxConsecutiveLessons: number;
}

const useList = <T>(path: string, enabled = true) =>
  useQuery({ queryKey: [path], queryFn: () => request<T>("GET", path), enabled });

export const useTerms = () => useList<Term[]>("/admin/terms");
export const useSubjects = () => useList<Subject[]>("/admin/subjects");
export const useRooms = () => useList<Room[]>("/admin/rooms");
export const useTeachers = () => useList<Teacher[]>("/admin/teachers");
export const useSettings = () => useList<Settings>("/admin/settings");

/** 학기에 딸린 자료. 아직 학기가 없으면 불러오지 않는다. */
const useTermData = <T>(termId: string | undefined, kind: string) =>
  useList<T>(`/admin/terms/${termId}/${kind}`, termId !== undefined);

export const useSchedule = (termId?: string) => useTermData<Schedule>(termId, "schedule");
export const useLessons = (termId?: string) => useTermData<Lesson[]>(termId, "lessons");
export const useTeacherConditions = (termId?: string) =>
  useTermData<TeacherCondition[]>(termId, "teacher-conditions");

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
