import { useQuery } from "@tanstack/react-query";
import type { Person } from "@uranus/shared/news";
import type { Target } from "@uranus/shared/notices";
import { addDays, type Day, dateOf, type Lesson, moveWeek, textOf } from "@uranus/shared/week";
import { request } from "../api";
import { type Schedule, useSchedule, useTerms } from "../masterData/data";
import { useSession } from "../session";

export { dayLabel, periodLabel, placeOf } from "@uranus/shared/labels";
export type { Person };

/** 정한 날짜의 수업을 다른 교사가 대신한다. date는 실제로 수업하는 날이다. */
export interface Substitution {
  id: string;
  blockId: string;
  date: string;
  period: number;
  length: number;
  classes: string[];
  lesson: string;
  teacher: Person;
  substitute: Person;
  reason: string | null;
}

/** 정한 날짜의 빈 시간에 한 번 더 하는 수업. */
export interface Makeup {
  id: string;
  date: string;
  period: number;
  length: number;
  schoolClass: string;
  lesson: string;
  teacher: Person;
  room: string | null;
  reason: string | null;
}

/** 정한 시간의 수업을 하지 않는다. 하루 전체면 교시가 null이다. */
export interface Closure {
  id: string;
  date: string;
  firstPeriod: number | null;
  lastPeriod: number | null;
  wholeSchool: boolean;
  targets: Target[];
  reason: string;
}

/** 교체하기 전의 수업 하나. */
export interface Side {
  teacher: Person;
  blockId: string;
  date: string;
  period: number;
  length: number;
  classes: string[];
  lesson: string;
}

const useList = <T>(path: string) => {
  const { reconnect } = useSession();
  return useQuery({
    queryKey: [path],
    queryFn: () => request<T[]>("GET", path),
    // 연결이 끊긴 채로 켰을 때는 저장해 둔 시간표만 보여준다.
    enabled: reconnect === undefined,
  });
};

/** 학교의 대강. 기간을 정하지 않으면 오늘부터 4주이다. */
export const useSubstitutions = (date?: string) =>
  useList<Substitution>(`/admin/substitutions${date ? `?from=${date}&to=${date}` : ""}`);

/** 반년 뒤까지의 보강과 수업 삭제. 미리 넣어 둔 것도 보여준다. */
const HALF_YEAR = 26;
const upcoming = (kind: string) => {
  const today = dateOf(new Date());
  return `/admin/${kind}?from=${today}&to=${moveWeek(today, HALF_YEAR)}`;
};
export const useMakeups = () => useList<Makeup>(upcoming("makeups"));
export const useClosures = () => useList<Closure>(upcoming("closures"));

/** 그 날이 들어 있는 학기의 교시. 관리자만 불러올 수 있다. */
export function usePeriods(date: string, enabled = true): Schedule["periods"] {
  const term = useTerms(enabled).data?.find((item) => item.startsOn <= date && date <= item.endsOn);
  return useSchedule(term?.id).data?.periods ?? [];
}

export const isWeekend = (date: string) => [0, 6].includes(new Date(`${date}T00:00`).getDay());

/** 로그인한 교사가 빠지거나 대신하는 그 주의 대강. */
export const useMySubstitutions = (monday: string) =>
  useList<Substitution>(`/teacher/substitutions?from=${monday}&to=${addDays(monday, 4)}`);

/** 로그인한 교사가 그 주에 하는 보강. */
export const useMyMakeups = (monday: string) =>
  useList<Makeup>(`/teacher/makeups?from=${monday}&to=${addDays(monday, 4)}`);

/** 대강을 배정할 수 있는 그 날의 수업. */
export interface Row {
  lesson: Lesson;
  /** 서버가 수업을 찾을 때 쓰는, 주간 시간표대로라면 하는 날. */
  date: string;
  name: string;
  classes: string;
  startsAt: string;
  /** 여기에서 다른 교사에게 맡길 수 없는 이유. */
  locked: string | undefined;
}

/** 한 교사가 그 날 맡은 수업. 이미 다른 교사에게 맡긴 수업도 함께 보여주고, 삭제한 수업은 뺀다. */
export function rowsOf(day: Day, teacher: string): Row[] {
  return [
    ...day.lessons,
    // 교체로 옮겨 간 수업은 옮겨 간 날에 나온다.
    ...(day.removed ?? []).filter((lesson) => !lesson.movedTo && !lesson.closure),
  ]
    .sort((a, b) => a.period - b.period)
    .map((lesson) => {
      const original = lesson.sections.flatMap((item) => item.originalTeachers ?? []);
      return {
        lesson,
        date: lesson.movedFrom?.date ?? day.date,
        name: textOf(lesson, "teacher").title,
        classes: lesson.classes.join(", "),
        startsAt: day.periods[lesson.period - 1]?.startsAt.slice(0, 5) ?? "",
        locked: lesson.makeup
          ? "보강"
          : original.length > 0 && !original.includes(teacher)
            ? "다른 교사 대신 하는 수업"
            : undefined,
      };
    });
}

export const isPast = (date: string, startsAt: string, now: Date) =>
  new Date(`${date}T${startsAt || "00:00"}`) <= now;
