import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

import { invoke } from "@tauri-apps/api/core";
import {
  autostart,
  notify,
  onNotificationOpened,
  onWindowHidden,
  setResident,
} from "@uranus/shared/desktop";
import { type News, type NewsLesson, targetOf, textOfNews } from "@uranus/shared/news";
import type { Me } from "../api";
import { Teacher } from "../screens/Teacher";
import { SessionProvider } from "../session";

const ME: Me = {
  id: "1",
  loginId: "lee",
  name: "이서연",
  role: "TEACHER",
  school: { id: "s", name: "시험고", code: "CODE2345" },
};
const LEE = { id: "lee", name: "이서연" };
const KIM = { id: "kim", name: "김민수" };
const PARK = { id: "park", name: "박지훈" };
const lesson = (part: Partial<NewsLesson> = {}): NewsLesson => ({
  date: "2027-03-16",
  period: 3,
  length: 1,
  classes: ["1-2"],
  name: "국어",
  teacher: LEE,
  ...part,
});
const news = (id: string, kind: News["kind"], detail: Partial<News["detail"]> = {}): News => ({
  id,
  kind,
  createdAt: "2027-03-08T00:00:00Z",
  detail: {
    lesson: null,
    other: null,
    substitute: null,
    former: null,
    effectiveFrom: null,
    noticeId: null,
    title: null,
    ...detail,
  },
});
const other = lesson({ date: "2027-03-17", period: 1, name: "수학", teacher: KIM });
const REQUEST = news("r", "SWAP_REQUESTED", { lesson: lesson(), other });
const ASSIGNED = news("a", "SUBSTITUTION_ASSIGNED", { lesson: lesson(), substitute: KIM });
const PUBLISHED = news("p", "TIMETABLE_PUBLISHED", { effectiveFrom: "2027-03-15" });

let list: News[];
beforeEach(() => {
  localStorage.clear();
  list = [];
  vi.clearAllMocks();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date("2027-03-08T09:10:00"));
  vi.mocked(invoke).mockImplementation(async (_command, args) => {
    const { path } = args as { path: string };
    if (path === "/teacher/news") return list;
    if (path === "/teacher/directory") {
      return { teacherId: "lee", classes: [], teachers: [], rooms: [] };
    }
    return path.startsWith("/teacher/timetable") ? { days: [] } : [];
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const show = async () => {
  render(
    <SessionProvider me={ME} onExpired={() => {}}>
      <Teacher onLogout={() => {}} />
    </SessionProvider>,
  );
  await waitFor(() => expect(localStorage.getItem("news-seen:1")).not.toBeNull());
};
const minute = () => act(() => vi.advanceTimersByTimeAsync(60 * 1000));
const titles = () => vi.mocked(notify).mock.calls.map(([message]) => message.title);

test("1분마다 확인해 처음 보는 소식만 알리고, 처음 쓰는 컴퓨터에서는 지난 소식을 알리지 않는다", async () => {
  list = [PUBLISHED];
  await show();
  expect(notify).not.toHaveBeenCalled();
  expect(setResident).toHaveBeenLastCalledWith(true);
  list = [REQUEST, PUBLISHED];
  await minute();
  await waitFor(() => expect(titles()).toEqual(["수업 교체 요청이 왔어요"]));
  await minute();
  expect(notify).toHaveBeenCalledOnce();
});

test("꺼져 있던 동안의 소식은 하나로 묶고, 하나뿐이면 그대로 알린다", async () => {
  localStorage.setItem("news-seen:1", "[]");
  list = [REQUEST, ASSIGNED, PUBLISHED];
  await show();
  await waitFor(() => expect(titles()).toEqual(["새 소식 3개"]));
  cleanup();
  expect(setResident).toHaveBeenLastCalledWith(false);
  vi.mocked(notify).mockClear();
  localStorage.setItem("news-seen:1", JSON.stringify(["r", "a"]));
  await show();
  await waitFor(() => expect(titles()).toEqual(["새 시간표가 공개됐어요"]));
});

test("알림을 누르면 관련 화면으로 가고, 앞날의 변경이면 그 주를 연다", async () => {
  await show();
  const press = (item: News) =>
    act(() => vi.mocked(onNotificationOpened).mock.lastCall?.[0](JSON.stringify(targetOf(item))));
  press(REQUEST);
  expect(await screen.findByRole("heading", { name: "수업 교체" })).toBeTruthy();
  press(ASSIGNED);
  expect(await screen.findByRole("heading", { name: "내 시간표" })).toBeTruthy();
  expect(screen.getByRole("heading", { name: "3월 15일 ~ 19일" })).toBeTruthy();
});

test("알림을 끄면 알리지 않고, 창을 처음 닫을 때만 트레이에 남는다고 알려준다", async () => {
  vi.mocked(autostart).mockResolvedValue(true);
  await show();
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  await user.click(screen.getByRole("button", { name: "알림 설정" }));
  const dialog = within(await screen.findByRole("dialog"));
  const starts = await dialog.findByRole("checkbox", { name: "컴퓨터를 켤 때 함께 시작하기" });
  await waitFor(() => expect((starts as HTMLInputElement).checked).toBe(true));
  await user.click(starts);
  await user.click(dialog.getByRole("checkbox", { name: "시간표 변경과 수업 교체 알림 받기" }));
  await user.click(dialog.getByRole("button", { name: "저장하기" }));
  expect(await screen.findByText("알림 설정을 저장했어요")).toBeTruthy();
  expect(autostart).toHaveBeenLastCalledWith(false);
  list = [REQUEST];
  await minute();
  await waitFor(() => expect(localStorage.getItem("news-seen:1")).toBe('["r"]'));
  expect(notify).not.toHaveBeenCalled();

  const hide = () => act(() => vi.mocked(onWindowHidden).mock.lastCall?.[0]());
  hide();
  hide();
  expect(titles()).toEqual(["트레이에서 계속 알려 드려요"]);
});

test("컴퓨터를 켤 때 함께 시작할지 한 번만 묻는다", async () => {
  vi.mocked(autostart).mockResolvedValue(false);
  await show();
  const dialog = within(await screen.findByRole("alertdialog"));
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  await user.click(dialog.getByRole("button", { name: "함께 시작하기" }));
  expect(autostart).toHaveBeenLastCalledWith(true);
  cleanup();
  await show();
  await minute();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("받는 사람에 맞게 알림을 적는다", () => {
  expect(textOfNews(ASSIGNED, "lee")).toEqual({
    title: "대강이 배정됐어요",
    body: "3월 16일 화 3교시 1-2 국어 수업을 김민수 선생님이 대신 해요.",
  });
  expect(textOfNews(ASSIGNED, "kim")).toEqual({
    title: "대강을 맡게 됐어요",
    body: "3월 16일 화 3교시 1-2 국어 수업을 이서연 선생님 대신 해요.",
  });
  const changed = news("c", "SUBSTITUTION_CHANGED", {
    lesson: lesson(),
    substitute: PARK,
    former: KIM,
  });
  expect(textOfNews(changed, "kim").title).toBe("맡은 대강이 없어졌어요");
  expect(textOfNews(changed, "park").title).toBe("대강을 맡게 됐어요");
  expect(textOfNews(changed, "lee").title).toBe("대강 선생님이 바뀌었어요");
  expect(textOfNews(REQUEST, "kim").body).toBe(
    "1-2 3월 16일 화 3교시 국어 (이서연) ↔ 3월 17일 수 1교시 수학 (김민수)",
  );
  expect(textOfNews(PUBLISHED).body).toBe("3월 15일부터 적용돼요.");

  const anonymous = { lesson: lesson({ teacher: null }), other: lesson({ teacher: null }) };
  expect(
    textOfNews(news("s", "SUBSTITUTION_ASSIGNED", anonymous)),
    "학생에게는 교체라고만",
  ).toEqual({
    title: "수업이 교체됐어요",
    body: "3월 16일 화 3교시 국어 수업이에요.",
  });
  expect(textOfNews(news("s", "SUBSTITUTION_CANCELLED", anonymous)).title).toBe(
    "수업 교체가 취소됐어요",
  );
  expect(textOfNews(news("s", "SWAP_APPLIED", anonymous)).body).toBe(
    "3월 16일 화 3교시 국어 ↔ 3월 16일 화 3교시 국어",
  );
});

test("보강과 삭제한 수업을 알리고, 신청은 목록을 연다", () => {
  const makeup = news("m", "MAKEUP_ADDED", { lesson: lesson() });
  expect(textOfNews(makeup, "lee")).toEqual({
    title: "보강이 생겼어요",
    body: "3월 16일 화 3교시 1-2 국어 수업이에요.",
  });
  const toStudent = news("m", "MAKEUP_ADDED", { lesson: lesson({ teacher: null }) });
  expect(textOfNews(toStudent).title).toBe("수업이 교체됐어요");

  const closure = { date: "2027-03-16", firstPeriod: 3, lastPeriod: 4, classes: ["1", "2-1"] };
  const closed = news("c", "LESSONS_CLOSED", { closure });
  expect(textOfNews(closed, "lee")).toEqual({
    title: "없어진 수업이 있어요",
    body: "3월 16일 화 3~4교시 1학년, 2-1 수업을 하지 않아요.",
  });
  expect(textOfNews(closed).body, "학생에게는 대상을 적지 않는다").toBe(
    "3월 16일 화 3~4교시 수업을 하지 않아요.",
  );
  const holiday = { ...closure, firstPeriod: null, lastPeriod: null, classes: [] };
  expect(textOfNews(news("h", "LESSONS_REOPENED", { closure: holiday }), "lee").body).toBe(
    "3월 16일 화 수업이에요.",
  );
  expect(targetOf(closed)).toEqual({ date: "2027-03-16" });

  const request = news("r", "SUBSTITUTION_REQUESTED", { lesson: lesson(), substitute: KIM });
  expect(textOfNews(request, "kim")).toEqual({
    title: "대강을 부탁받았어요",
    body: "3월 16일 화 3교시 1-2 국어 수업이에요. (이서연 → 김민수)",
  });
  expect(targetOf(request)).toEqual({ swap: true });
});
