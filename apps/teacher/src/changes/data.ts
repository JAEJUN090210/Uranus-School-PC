import { useQuery } from "@tanstack/react-query";
import { DAYS } from "@uranus/shared/days";
import { type Day, type Lesson, moveWeek, textOf } from "@uranus/shared/week";
import { request } from "../api";
import { useSession } from "../session";
import { shortDate } from "../timetable/data";

export interface Person {
  id: string;
  name: string;
}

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

const useList = (path: string) => {
  const { reconnect } = useSession();
  return useQuery({
    queryKey: [path],
    queryFn: () => request<Substitution[]>("GET", path),
    // 연결이 끊긴 채로 켰을 때는 저장해 둔 시간표만 보여준다.
    enabled: reconnect === undefined,
  });
};

/** 학교의 보강. 기간을 정하지 않으면 오늘부터 4주이다. */
export const useSubstitutions = (date?: string) =>
  useList(`/admin/substitutions${date ? `?from=${date}&to=${date}` : ""}`);

/** 로그인한 교사가 빠지거나 대신하는 그 주의 보강. */
export const useMySubstitutions = (monday: string) =>
  useList(`/teacher/substitutions?from=${monday}&to=${moveWeek(monday, 1)}`);

/** "3월 8일 월" */
export const dayLabel = (date: string) =>
  `${shortDate(date)} ${DAYS[new Date(`${date}T00:00`).getDay() - 1] ?? ""}`.trim();

/** "1교시", 이어서 하면 "1~2교시". */
export const periodLabel = ({ period, length }: { period: number; length: number }) =>
  length > 1 ? `${period}~${period + length - 1}교시` : `${period}교시`;

export const placeOf = (item: Pick<Side, "date" | "period" | "length">) =>
  `${dayLabel(item.date)} ${periodLabel(item)}`;

/** 보강을 배정할 수 있는 그 날의 수업. */
export interface Row {
  lesson: Lesson;
  /** 서버가 수업을 찾을 때 쓰는, 주간 시간표대로라면 하는 날. */
  date: string;
  name: string;
  classes: string;
  startsAt: string;
  /** 다른 교사 대신 하는 수업이라 여기에서 바꿀 수 없다. */
  covering: boolean;
}

/** 한 교사가 그 날 맡은 수업. 이미 다른 교사에게 맡긴 수업도 함께 보여준다. */
export function rowsOf(day: Day, teacher: string): Row[] {
  return [
    ...day.lessons,
    // 교체로 옮겨 간 수업은 옮겨 간 날에 나온다.
    ...(day.removed ?? []).filter((lesson) => !lesson.movedTo),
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
        covering: original.length > 0 && !original.includes(teacher),
      };
    });
}

export const isPast = (date: string, startsAt: string, now: Date) =>
  new Date(`${date}T${startsAt || "00:00"}`) <= now;
