import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ onCloseRequested: async () => () => {}, destroy: vi.fn() }),
}));

import { button, open, server, TERM } from "../masterData/testing";
import type { Block, PlacedLesson, Timetable } from "./data";
import { nextName } from "./GenerateFields";
import { cellsOf, clustersOf, periodsByDay, targetsOf } from "./grid";
import { progressText, timeLeft } from "./progress";

const block = (id: string, day: number | null, period: number | null, length = 1): Block => ({
  id,
  length,
  day,
  period,
  pinned: false,
  fixed: false,
});
const LESSONS: PlacedLesson[] = [
  {
    sourceLessonId: "l1",
    name: null,
    classIds: ["c11"],
    sections: [{ subjectId: "m", roomId: "r1", teacherIds: ["kim"] }],
    blocks: [block("b1", 1, 1, 2), block("b2", null, null)],
  },
  {
    sourceLessonId: "l2",
    name: null,
    classIds: ["c21"],
    sections: [{ subjectId: "m", roomId: null, teacherIds: ["kim"] }],
    blocks: [block("b3", 1, 2)],
  },
  {
    sourceLessonId: "l3",
    name: "선택 A",
    classIds: ["c11", "c21"],
    sections: [
      { subjectId: "m", roomId: "r1", teacherIds: ["kim"] },
      { subjectId: "k", roomId: null, teacherIds: ["lee"] },
    ],
    blocks: [block("b4", 3, 3)],
  },
];
const DATA = {
  "/admin/terms": [TERM as never],
  "/admin/subjects": [
    { id: "k", name: "국어", shortName: "국" },
    { id: "m", name: "수학", shortName: "수" },
  ],
  "/admin/rooms": [{ id: "r1", name: "1-1 교실", type: "일반 교실" }],
  "/admin/teachers": [
    { id: "kim", name: "김민수", label: null, active: true, accountId: null, subjectIds: ["m"] },
    { id: "lee", name: "이서연", label: null, active: true, accountId: null, subjectIds: ["k"] },
    { id: "none", name: "최유진", label: null, active: true, accountId: null, subjectIds: [] },
  ],
  "/admin/terms/t1/classes": [
    { id: "c11", grade: 1, number: 1, homeRoomId: "r1" },
    { id: "c21", grade: 2, number: 1, homeRoomId: null },
  ],
};
const NAMES = {
  classes: DATA["/admin/terms/t1/classes"],
  teachers: DATA["/admin/teachers"],
  rooms: DATA["/admin/rooms"],
  subjects: DATA["/admin/subjects"],
};
const SCHEDULE = {
  periods: Array.from({ length: 7 }, () => ({ startsAt: "09:00:00", endsAt: "09:50:00" })),
  grades: [
    { grade: 1, periodsByDay: [7, 7, 6, 7, 7] },
    { grade: 2, periodsByDay: [6, 6, 6, 6, 6] },
  ],
};
const LIST = "/admin/terms/t1/timetables";
const timetable = (part: Partial<Timetable> = {}): Timetable => ({
  id: "x",
  termId: "t1",
  name: "1차 초안",
  status: "DONE",
  minutes: 5,
  subjectSpread: "HIGH",
  teacherBalance: "MEDIUM",
  periodVariety: "LOW",
  hardPenalty: 0,
  createdAt: "2027-02-01T09:00:00+09:00",
  startedAt: null,
  effectiveFrom: null,
  ...part,
});
const issue = (part: object) => ({
  slot: null,
  blockIds: [],
  lessonIds: [],
  classId: null,
  teacherId: null,
  roomId: null,
  actual: null,
  limit: null,
  ...part,
});

const openMenu = async () => {
  const { user } = open();
  await user.click(await screen.findByRole("button", { name: "시간표 편성" }));
  return user;
};

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test("이름, 시간, 중요도를 정해 편성을 시작하고 다른 메뉴에서도 끝났다고 알려준다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  let sent: Record<string, unknown> = {};
  let current: Timetable[] = [];
  server(DATA, {
    [`GET ${LIST}`]: () => current,
    [`POST ${LIST}`]: (body) => {
      sent = body;
      current = [timetable({ status: "RUNNING", hardPenalty: 3, startedAt: "2027-02-01" })];
      return current[0];
    },
  });
  const user = await openMenu();
  expect(await screen.findByText(/아직 시간표가 없어요/)).toBeTruthy();
  const variety = within(
    screen.getByRole("radiogroup", { name: "같은 과목이 늘 같은 교시에 있지 않게" }),
  );
  await user.click(variety.getByRole("radio", { name: "높음" }));
  await user.click(button("편성 시작하기"));

  expect(await screen.findByText("꼭 지킬 조건 중 3건을 아직 못 지켰어요.")).toBeTruthy();
  expect(sent).toEqual({
    name: "1차 초안",
    minutes: 5,
    weights: { subjectSpread: "HIGH", teacherBalance: "MEDIUM", periodVariety: "HIGH" },
  });
  expect((button("편성 시작하기") as HTMLButtonElement).disabled).toBe(true);

  await user.click(button("기초 자료"));
  current = [timetable()];
  await act(() => vi.advanceTimersByTimeAsync(2500));
  expect(await screen.findByText("1차 초안 편성이 끝났어요")).toBeTruthy();
});

test("기초 자료에 고칠 곳이 있으면 시작하지 못하고 고칠 곳으로 갈 수 있다", async () => {
  const errors = [issue({ type: "CLASS_OVERBOOKED", classId: "c11", actual: 36, limit: 34 })];
  server(DATA, { "GET /admin/terms/t1/timetable-check": () => ({ errors, warnings: [] }) });
  const user = await openMenu();
  expect(await screen.findByText("1-1의 수업이 36시간이라 주 34교시를 넘어요.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "편성 시작하기" })).toBeNull();
  await user.click(button("기초 자료에서 고치기"));
  const tab = await screen.findByRole("tab", { name: /^편성 전 확인/ });
  expect(tab.getAttribute("aria-selected")).toBe("true");
});

test("편성을 멈춘다", async () => {
  let current = [timetable({ status: "QUEUED", hardPenalty: null })];
  server(DATA, {
    [`GET ${LIST}`]: () => current,
    "POST /admin/timetables/x/stop": () => {
      current = [timetable({ status: "CANCELLED", hardPenalty: null })];
      return current[0];
    },
  });
  const user = await openMenu();
  await user.click(await screen.findByRole("button", { name: "취소하기" }));
  expect(await screen.findByText("취소함")).toBeTruthy();
  expect(await screen.findByText("1차 초안 편성을 취소했어요")).toBeTruthy();
});

test("학급별, 교사별로 보고 문제를 누르면 그 시간표를 연다", async () => {
  server(
    { ...DATA, [LIST]: [timetable({ hardPenalty: 1 }) as never] },
    {
      "GET /admin/terms/t1/schedule": () => SCHEDULE,
      "GET /admin/timetables/x": () => ({
        timetable: timetable({ hardPenalty: 1 }),
        lessons: LESSONS,
        violations: [
          issue({
            type: "TEACHER_OVERLAP",
            slot: { day: 1, period: 2 },
            blockIds: ["b1", "b3"],
            lessonIds: ["l1", "l2"],
            teacherId: "kim",
          }),
        ],
        warnings: [],
      }),
    },
  );
  const user = await openMenu();
  expect(await screen.findByText("1건 못 지킴")).toBeTruthy();
  await user.click(button("1차 초안"));

  const own = await screen.findByRole("region", { name: "1-1 시간표" });
  expect(
    within(own).getByRole("button", {
      name: "월요일 1교시 수학, 김민수 · 1-1 교실, 겹쳐요",
    }),
  ).toBeTruthy();
  expect(within(own).getByRole("button", { name: "수요일 3교시 선택 A, 수학, 국어" })).toBeTruthy();
  expect(within(own).getByText("아직 놓지 못한 수업")).toBeTruthy();

  await user.click(button("시간표 편성"));
  await user.click(await screen.findByRole("button", { name: "1차 초안" }));
  await screen.findByRole("region", { name: "1-1 시간표" });
  await user.click(button("다음"));
  expect(await screen.findByRole("region", { name: "2-1 시간표" })).toBeTruthy();

  await user.click(button("김민수 선생님의 수업이 월요일 2교시에 겹쳐요: 1-1 수학, 2-1 수학"));
  const teacher = await screen.findByRole("region", { name: "김민수 시간표" });
  expect(within(teacher).getAllByRole("button", { name: /요일/ })).toHaveLength(3);
});

test("이름을 바꾸고 삭제한다", async () => {
  const store = server(
    { ...DATA, [LIST]: [timetable() as never] },
    {
      "GET /admin/timetables/x": () => ({
        timetable: timetable(),
        lessons: [],
        violations: [],
        warnings: [],
      }),
      "PUT /admin/timetables/x": (body) => {
        store[LIST] = [timetable(body) as never];
        return store[LIST][0];
      },
      "DELETE /admin/timetables/x": () => {
        store[LIST] = [];
        return null;
      },
    },
  );
  const user = await openMenu();
  await user.click(await screen.findByRole("button", { name: "1차 초안" }));
  await user.click(await screen.findByRole("button", { name: "이름 바꾸기" }));
  const input = await screen.findByLabelText("시간표 이름");
  await user.clear(input);
  await user.type(input, "최종안");
  await user.click(button("저장하기"));
  expect(await screen.findByRole("heading", { name: "최종안" })).toBeTruthy();

  await user.click(button("삭제"));
  await user.click(await screen.findByRole("button", { name: "삭제하기" }));
  await waitFor(() => expect(screen.getByText(/아직 시간표가 없어요/)).toBeTruthy());
});

test("보는 대상에 맞는 수업만 골라 겹치는 시간끼리 묶는다", () => {
  const teacher = cellsOf(LESSONS, "teacher", "kim", NAMES);
  expect(teacher.map((cell) => `${cell.title} ${cell.detail}`)).toEqual([
    "수학 1-1 · 1-1 교실",
    "수학 1-1 · 1-1 교실",
    "수학 2-1",
    "수학 1-1, 2-1 · 1-1 교실",
  ]);
  const clusters = clustersOf(teacher);
  expect(clusters.map(({ day, from, to, cells }) => [day, from, to, cells.length])).toEqual([
    [1, 1, 2, 2],
    [3, 3, 3, 1],
  ]);
  expect(cellsOf(LESSONS, "room", "r1", NAMES).at(-1)?.detail).toBe("1-1, 2-1 · 김민수");
  expect(targetsOf(LESSONS, "teacher", NAMES).map((item) => item.label)).toEqual([
    "김민수",
    "이서연",
  ]);
  expect(periodsByDay(SCHEDULE, "class", "c21", NAMES.classes)).toEqual([6, 6, 6, 6, 6]);
  expect(periodsByDay(SCHEDULE, "teacher", "kim", NAMES.classes)).toEqual([7, 7, 6, 7, 7]);
});

test("편성 상태와 남은 시간을 알려준다", () => {
  expect(progressText(timetable({ status: "QUEUED" }))).toContain("기다리고");
  expect(progressText(timetable({ status: "RUNNING", hardPenalty: null }))).toContain("찾고");
  expect(progressText(timetable({ status: "RUNNING" }))).toContain("모두 지켰어요");
  const startedAt = "2027-02-01T09:00:00Z";
  const running = timetable({ status: "RUNNING", startedAt });
  const after = (seconds: number) => timeLeft(running, Date.parse(startedAt) + seconds * 1000);
  expect(after(-10), "컴퓨터 시계가 조금 늦어도 넘지 않는다").toEqual({
    ratio: 0,
    text: "최대 5분 남았어요",
  });
  expect(after(150)).toEqual({ ratio: 0.5, text: "최대 3분 남았어요" });
  expect(after(999)).toEqual({ ratio: 1, text: "곧 끝나요" });
});

test("쓰지 않은 초안 이름을 정한다", () => {
  expect(nextName([])).toBe("1차 초안");
  expect(nextName(["2차 초안"])).toBe("3차 초안");
});
