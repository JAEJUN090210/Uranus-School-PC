import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { notify, onNotificationOpened, onWindowHidden, setResident } from "./desktop";
import { dayLabel, placeOf, shortDate } from "./labels";
import { readSaved } from "./saved";

export interface Person {
  id: string;
  name: string;
}

/** 수업 하나. 학생에게는 teacher가 없다. */
export interface NewsLesson {
  date: string;
  period: number;
  length: number;
  classes: string[];
  name: string;
  teacher: Person | null;
}

export type NewsKind =
  | "TIMETABLE_PUBLISHED"
  | "SUBSTITUTION_ASSIGNED"
  | "SUBSTITUTION_CHANGED"
  | "SUBSTITUTION_CANCELLED"
  | "SUBSTITUTION_REQUESTED"
  | "SUBSTITUTION_ACCEPTED"
  | "SUBSTITUTION_REJECTED"
  | "SUBSTITUTION_RETURNED"
  | "SUBSTITUTION_FAILED"
  | "SWAP_REQUESTED"
  | "SWAP_ACCEPTED"
  | "SWAP_REJECTED"
  | "SWAP_RETURNED"
  | "SWAP_APPLIED"
  | "SWAP_FAILED"
  | "SWAP_UNDONE"
  | "MAKEUP_REQUESTED"
  | "MAKEUP_RETURNED"
  | "MAKEUP_FAILED"
  | "MAKEUP_ADDED"
  | "MAKEUP_CANCELLED"
  | "LESSONS_CLOSED"
  | "LESSONS_REOPENED"
  | "NOTICE_POSTED";

/** 서버가 알려주는 소식. 종류마다 필요한 것만 있고 나머지는 null이다. */
export interface News {
  id: string;
  kind: NewsKind;
  createdAt: string;
  detail: {
    lesson: NewsLesson | null;
    other: NewsLesson | null;
    substitute: Person | null;
    /** 바뀌기 전의 대강 교사. */
    former: Person | null;
    effectiveFrom: string | null;
    noticeId: string | null;
    title: string | null;
    /** 삭제하거나 되돌린 수업의 시간. */
    closure?: NewsClosure | null;
  };
}

/** 하루 전체면 교시가 null이고, 학교 전체면 classes가 비어 있다. classes의 "1"은 학년 전체이다. */
export interface NewsClosure {
  date: string;
  firstPeriod: number | null;
  lastPeriod: number | null;
  classes: string[];
}

/** 알림을 누르면 열 곳. */
export interface NewsTarget {
  notice?: string;
  /** 이 날이 속한 주의 시간표. */
  date?: string;
  /** 교체와 신청의 목록. */
  swap?: boolean;
}

const SWAP_TITLES: Partial<Record<NewsKind, string>> = {
  SWAP_REQUESTED: "수업 교체 요청이 왔어요",
  SWAP_ACCEPTED: "승인할 수업 교체가 있어요",
  SWAP_REJECTED: "교체 요청이 거절됐어요",
  SWAP_RETURNED: "교체 요청이 반려됐어요",
  SWAP_APPLIED: "수업이 교체됐어요",
  SWAP_FAILED: "시간표가 바뀌어서 교체하지 못했어요",
  SWAP_UNDONE: "수업 교체가 취소됐어요",
};

const REQUEST_TITLES: Partial<Record<NewsKind, string>> = {
  SUBSTITUTION_REQUESTED: "대강을 부탁받았어요",
  SUBSTITUTION_ACCEPTED: "승인할 대강 신청이 있어요",
  SUBSTITUTION_REJECTED: "대강 신청이 거절됐어요",
  SUBSTITUTION_RETURNED: "대강 신청이 반려됐어요",
  SUBSTITUTION_FAILED: "시간표가 바뀌어서 대강을 반영하지 못했어요",
  MAKEUP_REQUESTED: "승인할 보강 신청이 있어요",
  MAKEUP_RETURNED: "보강 신청이 반려됐어요",
  MAKEUP_FAILED: "시간표가 바뀌어서 보강을 반영하지 못했어요",
};

/** "3월 16일 화 3~4교시", 하루 전체면 "3월 16일 화". */
function closedTime({ date, firstPeriod, lastPeriod }: NewsClosure): string {
  if (firstPeriod === null) return dayLabel(date);
  return placeOf({
    date,
    period: firstPeriod,
    length: (lastPeriod ?? firstPeriod) - firstPeriod + 1,
  });
}

const classLabel = (name: string) => (name.includes("-") ? name : `${name}학년`);

/** 알림에 적을 문장. teacherId는 받는 교사이고, 학생이면 없다. */
export function textOfNews(
  { kind, detail }: News,
  teacherId?: string | null,
): { title: string; body: string } {
  const { lesson, other, substitute, former } = detail;
  if (kind === "TIMETABLE_PUBLISHED") {
    const from = detail.effectiveFrom ? shortDate(detail.effectiveFrom) : "";
    return { title: "새 시간표가 공개됐어요", body: `${from}부터 적용돼요.` };
  }
  if (kind === "NOTICE_POSTED") return { title: "새 공지가 있어요", body: detail.title ?? "" };
  if (detail.closure) {
    // 학생에게는 자기 반의 소식만 오므로 대상을 적지 않는다.
    const classes =
      teacherId === undefined ? "" : detail.closure.classes.map(classLabel).join(", ");
    const what = [closedTime(detail.closure), classes].filter(Boolean).join(" ");
    return kind === "LESSONS_REOPENED"
      ? { title: "없어진 수업을 다시 해요", body: `${what} 수업이에요.` }
      : { title: "없어진 수업이 있어요", body: `${what} 수업을 하지 않아요.` };
  }
  if (!lesson) return { title: "시간표가 바뀌었어요", body: "" };

  if (SWAP_TITLES[kind] && other) {
    const side = (item: NewsLesson) =>
      `${placeOf(item)} ${item.name}${item.teacher ? ` (${item.teacher.name})` : ""}`;
    return {
      title: SWAP_TITLES[kind],
      body: `${lesson.teacher ? `${lesson.classes.join(", ")} ` : ""}${side(lesson)} ↔ ${side(other)}`,
    };
  }

  const forStudent = !lesson.teacher;
  const what = `${placeOf(lesson)} ${forStudent ? "" : `${lesson.classes.join(", ")} `}${lesson.name}`;
  const request = REQUEST_TITLES[kind];
  if (request) {
    const people = [lesson.teacher?.name, substitute?.name].filter(Boolean).join(" → ");
    return { title: request, body: `${what} 수업이에요. (${people})` };
  }
  // 학생에게는 대강과 보강도 교체라고만 알린다.
  if (forStudent) {
    return {
      title: kind.endsWith("_CANCELLED") ? "수업 교체가 취소됐어요" : "수업이 교체됐어요",
      body: `${what} 수업이에요.`,
    };
  }
  if (kind === "MAKEUP_ADDED") return { title: "보강이 생겼어요", body: `${what} 수업이에요.` };
  if (kind === "MAKEUP_CANCELLED") {
    return { title: "보강이 취소됐어요", body: `${what} 수업을 하지 않아요.` };
  }
  if (kind === "SUBSTITUTION_CANCELLED") {
    return { title: "대강이 취소됐어요", body: `${what} 수업은 원래대로 해요.` };
  }
  if (substitute?.id === teacherId) {
    return {
      title: "대강을 맡게 됐어요",
      body: `${what} 수업을 ${lesson.teacher?.name} 선생님 대신 해요.`,
    };
  }
  if (former && former.id === teacherId) {
    return { title: "맡은 대강이 없어졌어요", body: `${what} 수업은 다른 선생님이 해요.` };
  }
  return {
    title: former ? "대강 선생님이 바뀌었어요" : "대강이 배정됐어요",
    body: `${what} 수업을 ${substitute?.name} 선생님이 대신 해요.`,
  };
}

export function targetOf({ kind, detail }: News): NewsTarget {
  if (kind === "NOTICE_POSTED") return { notice: detail.noticeId ?? "" };
  const date = detail.effectiveFrom ?? detail.lesson?.date ?? detail.closure?.date;
  if (REQUEST_TITLES[kind]) return { swap: true };
  if (!kind.startsWith("SWAP_")) return { date };
  // 시간표가 달라졌으면 그 주를, 답하거나 확인할 것이면 목록을 연다.
  return kind === "SWAP_APPLIED" || kind === "SWAP_UNDONE" ? { date, swap: true } : { swap: true };
}

export interface NewsSettings {
  timetable: boolean;
  notice: boolean;
}

const SETTINGS = "news-settings";

/** 이 컴퓨터에서 받을 알림. */
export const newsSettings = {
  load: (): NewsSettings => ({
    timetable: true,
    notice: true,
    ...readSaved<Partial<NewsSettings>>(SETTINGS),
  }),
  save: (settings: NewsSettings) => localStorage.setItem(SETTINGS, JSON.stringify(settings)),
};

const CHECK_EVERY = 60 * 1000;
const TOLD = "tray-told";

/**
 * 1분마다 새 소식을 확인해 알린다. 이미 본 소식은 이 컴퓨터에 적어 두고 다시 알리지 않는다.
 * 이것을 쓰는 동안에는 창을 닫아도 트레이에 남는다.
 */
export function useNews(options: {
  /** 누구의 소식인지. */
  name: string;
  fetch: () => Promise<News[]>;
  enabled: boolean;
  teacherId?: string | null;
  /** 다시 물어도 소용없는 오류인지. 그러면 더 확인하지 않는다. */
  isFinal?: (error: unknown) => boolean;
  onOpen: (target: NewsTarget) => void;
}) {
  const { name, enabled, teacherId } = options;
  const queries = useQueryClient();
  const open = useRef(options.onOpen);
  open.current = options.onOpen;
  const news = useQuery({
    queryKey: ["news", name],
    queryFn: options.fetch,
    enabled,
    refetchInterval: ({ state }) =>
      state.error && options.isFinal?.(state.error) ? false : CHECK_EVERY,
    refetchIntervalInBackground: true,
    networkMode: "always",
  }).data;

  const started = useRef<string>(undefined);
  useEffect(() => {
    if (!news) return;
    const key = `news-seen:${name}`;
    const seen = readSaved<string[]>(key);
    const starting = started.current !== name;
    started.current = name;
    const fresh = news.filter((item) => !seen?.includes(item.id));
    localStorage.setItem(key, JSON.stringify(news.map((item) => item.id)));
    // 처음 쓰는 컴퓨터에서는 지난 소식을 알리지 않는다.
    if (!seen || fresh.length === 0) return;

    // 열려 있는 화면도 바로 새로 고친다.
    queries.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] !== "news" });
    const settings = newsSettings.load();
    const wanted = fresh.filter((item) =>
      item.kind === "NOTICE_POSTED" ? settings.notice : settings.timetable,
    );
    announce(wanted, starting, teacherId);
  }, [news, name, teacherId, queries]);

  useEffect(() => {
    setResident(true);
    const stopHidden = onWindowHidden(() => {
      if (localStorage.getItem(TOLD)) return;
      localStorage.setItem(TOLD, "1");
      notify({
        title: "트레이에서 계속 알려 드려요",
        body: "끝내려면 작업 표시줄 오른쪽의 아이콘을 마우스 오른쪽 버튼으로 누르고 끝내기를 골라 주세요.",
      });
    });
    const stopOpened = onNotificationOpened((target) => {
      if (target) open.current(JSON.parse(target));
    });
    return () => {
      setResident(false);
      stopHidden();
      stopOpened();
    };
  }, []);
}

/** 켤 때 밀린 소식이 여러 개거나 한꺼번에 많이 오면 하나로 묶는다. */
function announce(news: News[], starting: boolean, teacherId: string | null | undefined) {
  if (news.length > (starting ? 1 : 3)) {
    const titles = [...new Set(news.map((item) => textOfNews(item, teacherId).title))];
    notify({ title: `새 소식 ${news.length}개`, body: titles.slice(0, 3).join("\n") });
    return;
  }
  for (const item of [...news].reverse()) {
    notify({ ...textOfNews(item, teacherId), target: JSON.stringify(targetOf(item)) });
  }
}
