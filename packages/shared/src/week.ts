import { DAYS } from "./days";
import type { WeekSheet } from "./paper";

/** 공개된 시간표의 하루. 날짜는 2027-03-08, 시각은 09:00:00 형식이다. */
export interface Day {
  date: string;
  inTerm: boolean;
  /** 이 날 적용되는 시간표를 공개한 때. 공개한 시간표가 없으면 null이다. */
  publishedAt: string | null;
  periods: { startsAt: string; endsAt: string }[];
  lessons: Lesson[];
}

/** 이동수업이면 name에 묶음 이름이 있고 sections가 여러 개일 수 있다. */
export interface Lesson {
  id: string;
  lessonId: string;
  period: number;
  length: number;
  name: string | null;
  classes: string[];
  sections: Section[];
}

export interface Section {
  subjectId: string;
  subject: string;
  shortName: string;
  room: string | null;
  teachers: string[];
}

export interface Week {
  days: Day[];
}

/** 누구의 시간표인지. 칸에 적는 내용이 달라진다. */
export type View = "class" | "teacher" | "room";

/** 이 컴퓨터의 날짜를 2027-03-08 형식으로 적는다. */
export const dateOf = (date: Date) => date.toLocaleDateString("sv-SE");

const addDays = (date: string, days: number) => {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return dateOf(new Date(year, month - 1, day + days));
};

/** 처음 보여줄 주의 월요일. 토요일과 일요일에는 다음 주를 보여준다. */
export function currentMonday(now: Date): string {
  const weekday = now.getDay();
  return addDays(dateOf(now), weekday === 0 ? 1 : weekday === 6 ? 2 : 1 - weekday);
}

export const moveWeek = (monday: string, weeks: number) => addDays(monday, weeks * 7);

/** "3월 8일 ~ 12일", 달이 바뀌면 "3월 29일 ~ 4월 2일". */
export function weekLabel(monday: string): string {
  const [, month, day] = monday.split("-").map(Number);
  const [, lastMonth, lastDay] = addDays(monday, 4).split("-").map(Number);
  return `${month}월 ${day}일 ~ ${lastMonth === month ? "" : `${lastMonth}월 `}${lastDay}일`;
}

const unique = (items: (string | null)[]) => [...new Set(items.filter(Boolean))].join(", ");

export interface Text {
  title: string;
  lines: string[];
}

/** 칸에 적을 내용. 학급 시간표에서 이동수업은 묶음 이름과 과목들을 적는다. */
export function textOf(lesson: Lesson, view: View): Text {
  const subjects = unique(lesson.sections.map((section) => section.subject));
  if (view === "class" && lesson.name) return { title: lesson.name, lines: [subjects] };
  const classes = lesson.classes.join(", ");
  const rooms = unique(lesson.sections.map((section) => section.room));
  const teachers = unique(lesson.sections.flatMap((section) => section.teachers));
  const lines = {
    class: [teachers, rooms],
    teacher: [classes, rooms],
    room: [classes, teachers],
  }[view];
  return { title: subjects, lines: lines.filter(Boolean) };
}

/** 시간표가 없는 날의 이유. 시간표가 있으면 undefined이다. */
export function emptyReason(day: Day): string | undefined {
  if (!day.inTerm) return "학기가 아니에요";
  if (!day.publishedAt) return "아직 공개된 시간표가 없어요";
  return undefined;
}

/** 지금 진행 중인 교시. 쉬는 시간이거나 오늘이 아니면 undefined이다. */
export function periodNow(day: Day, now: Date): number | undefined {
  if (day.date !== dateOf(now)) return undefined;
  const time = now.toTimeString().slice(0, 8);
  const index = day.periods.findIndex(
    (period) => full(period.startsAt) <= time && time < full(period.endsAt),
  );
  return index < 0 ? undefined : index + 1;
}

/** 서버는 초가 0이면 09:00처럼 줄여 보낼 수 있다. */
const full = (time: string) => (time.length === 5 ? `${time}:00` : time);

/** 가장 늦게 끝나는 날의 교시 시각. */
export const longestPeriods = (week: Week) =>
  week.days.reduce<Day["periods"]>(
    (longest, day) => (day.periods.length > longest.length ? day.periods : longest),
    [],
  );

/** 인쇄할 종이 한 장. */
export function sheetOf(week: Week, view: View, title: string): WeekSheet {
  return {
    type: "week",
    title,
    rows: longestPeriods(week).map((times, index) => {
      const period = index + 1;
      return {
        period,
        startsAt: times.startsAt.slice(0, 5),
        days: DAYS.map((_, order) => {
          const lessons = week.days[order]?.lessons ?? [];
          const starting = lessons.filter((lesson) => lesson.period === period);
          if (starting.length > 0) {
            return {
              span: Math.max(...starting.map((lesson) => lesson.length)),
              lessons: starting.map((lesson) => textOf(lesson, view)),
            };
          }
          const continued = lessons.some(
            (lesson) => lesson.period < period && period < lesson.period + lesson.length,
          );
          return continued ? null : { span: 1, lessons: [] };
        }),
      };
    }),
  };
}

/** 받은 시각. 오늘이면 시각만, 아니면 날짜도 적는다. */
export function receivedAt(at: number, now: Date): string {
  const date = new Date(at);
  // 실행 환경에 따라 AM으로 적히기도 해서 직접 적는다.
  const hour = date.getHours();
  const time = `${hour < 12 ? "오전" : "오후"} ${hour % 12 || 12}:${String(date.getMinutes()).padStart(2, "0")}`;
  return dateOf(date) === dateOf(now)
    ? time
    : `${date.getMonth() + 1}월 ${date.getDate()}일 ${time}`;
}
