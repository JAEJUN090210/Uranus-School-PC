import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ onCloseRequested: async () => () => {}, destroy: vi.fn() }),
}));

import type { SchoolClass } from "./data";
import { type Issue, issueText, type Names } from "./issues";
import { keepValidSlots, possibleStarts, splitLabel, splits } from "./lessonRules";
import { sectionsError } from "./MovingLessons";
import { fillPeriods, invalidPeriods } from "./schedule";
import { button, list, open, reject, row, server, TERM } from "./testing";

const SCHEDULE = {
  periods: Array.from({ length: 7 }, () => ({ startsAt: "09:00", endsAt: "09:50" })),
  grades: [
    { grade: 1, periodsByDay: [7, 7, 6, 7, 7] },
    { grade: 2, periodsByDay: [6, 6, 6, 6, 6] },
  ],
};
const klass = (grade: number, number: number): SchoolClass => ({
  id: `c${grade}${number}`,
  grade,
  number,
  homeRoomId: null,
});
const LESSONS = "/admin/terms/t1/lessons";
const CLASSES = "/admin/terms/t1/classes";
const lesson = (id: string, classIds: string[], subjectId: string, blocks: number[]) => ({
  id,
  name: null,
  classIds,
  blocks,
  sections: [{ id: `s${id}`, subjectId, roomId: null, teacherIds: ["kim"] }],
  fixedSlots: [],
});
const DATA = {
  "/admin/terms": [TERM as never],
  "/admin/subjects": [
    { id: "k", name: "국어", shortName: "국" },
    { id: "m", name: "수학", shortName: "수" },
  ],
  "/admin/teachers": [
    { id: "kim", name: "김민수", label: null, active: true, accountId: null, subjectIds: ["m"] },
    { id: "lee", name: "이서연", label: null, active: true, accountId: null, subjectIds: ["k"] },
  ],
  [CLASSES]: [klass(1, 1), klass(1, 2), klass(2, 1)] as never[],
  [LESSONS]: [lesson("a", ["c11"], "m", [2, 1]), lesson("b", ["c21"], "k", [1])] as never[],
};
const withSchedule = { "GET /admin/terms/t1/schedule": () => SCHEDULE };
type User = Awaited<ReturnType<ReturnType<typeof open>["ready"]>>;
/** 닫힌 목록도 DOM에 남아 있으므로 그 선택 칸의 목록에서만 고른다. */
const choose = async (user: User, trigger: HTMLElement, option: string) => {
  await user.click(trigger);
  const options = document.getElementById(trigger.getAttribute("aria-controls") ?? "");
  await user.click(within(options as HTMLElement).getByRole("option", { name: option }));
};
const pick = async (user: User, label: string, option: string) => {
  await choose(user, screen.getByRole("combobox", { name: label }), option);
};

beforeEach(() => localStorage.clear());
afterEach(cleanup);

test("일과를 규칙대로 채우고 저장한다", async () => {
  let saved: unknown;
  server(DATA, {
    "PUT /admin/terms/t1/schedule": (body) => {
      saved = body;
      return body;
    },
  });
  const user = await open("일과").ready();
  await user.click(await screen.findByRole("button", { name: /채우기/ }));
  await user.click(button("저장하기"));
  await waitFor(() => expect(saved).toBeTruthy());
  const { periods, grades } = saved as typeof SCHEDULE;
  expect(periods[4]).toEqual({ startsAt: "13:40", endsAt: "14:30" });
  expect(grades.map((grade) => grade.grade)).toEqual([1, 2]);
});

test("한 학년의 반을 한꺼번에 만들고, 있는 반과 교실은 다시 만들지 않는다", async () => {
  const store = server({
    ...DATA,
    "/admin/rooms": [{ id: "r", name: "1-3 교실", type: "특별실" }],
  });
  const user = await open("학급").ready();
  await user.type(await screen.findByLabelText("반 수"), "4");
  await user.click(button("추가하기"));
  await row("학급", "1-4");
  expect(store[CLASSES]).toHaveLength(5);
  expect(store["/admin/rooms"]?.map((room) => room.name)).toEqual(["1-3 교실", "1-4 교실"]);
  expect(store[CLASSES]?.find((item) => item.number === 3)?.homeRoomId).toBe("r");
});

test("여러 학급에 같은 수업을 추가하고 일부만 실패하면 어느 학급인지 알려준다", async () => {
  let calls = 0;
  const store = server(DATA, {
    ...withSchedule,
    [`POST ${LESSONS}`]: (body) => {
      calls++;
      if ((body.classIds as string[])[0] === "c12") return reject("INVALID_REQUEST")();
      const created = { ...body, id: `n${calls}` };
      store[LESSONS] = [...(store[LESSONS] ?? []), created];
      return created;
    },
  });
  const user = await open("수업").ready();
  await list("수업");
  expect(screen.getByText("3시간", { selector: "strong" })).toBeTruthy();

  await user.click(screen.getByRole("checkbox", { name: "1학년 전체" }));
  await pick(user, "과목", "국어");
  await user.click(screen.getByRole("checkbox", { name: "이서연" }));
  await user.type(screen.getByLabelText("주당 시수"), "3");
  await pick(user, "이어서 하기", "2+1");
  await user.click(button("추가하기"));

  expect(await screen.findByText(/1-2에는 국어 수업을 추가하지 못했어요/)).toBeTruthy();
  expect(calls).toBe(2);
  expect(store[LESSONS]?.at(-1)).toMatchObject({
    classIds: ["c11"],
    blocks: [2, 1],
    sections: [{ subjectId: "k", teacherIds: ["lee"], roomId: null }],
  });
  await row("수업", "국어");
});

test("이동수업은 분반을 나눠 저장하고 수업 목록에는 나오지 않는다", async () => {
  const store = server(DATA, withSchedule);
  const user = await open("이동수업").ready();
  await user.type(await screen.findByLabelText("묶음 이름"), "선택 A");
  await user.click(screen.getByRole("checkbox", { name: "1학년 전체" }));
  await user.type(screen.getByLabelText("주당 시수"), "2");
  for (const [name, subject, teacher] of [
    ["1분반", "수학", "김민수"],
    ["2분반", "국어", "이서연"],
  ] as const) {
    const section = within(screen.getByRole("region", { name }));
    await choose(user, section.getByRole("combobox", { name: "과목" }), subject);
    await user.click(section.getByRole("checkbox", { name: teacher }));
  }
  await user.click(button("추가하기"));
  await row("이동수업", "선택 A");
  expect(store[LESSONS]?.at(-1)).toMatchObject({ classIds: ["c11", "c12"], blocks: [1, 1] });

  await user.click(screen.getByRole("tab", { name: /^수업/ }));
  expect(within(await list("수업")).queryByText("선택 A")).toBeNull();
  expect(screen.getByText(/이동수업 2시간 포함/)).toBeTruthy();
});

test("엑셀의 고칠 곳을 보여주고 같은 파일을 다시 올린다", async () => {
  const again: unknown[] = [];
  const count = { created: 1, updated: 0, unchanged: 0 };
  server(DATA, {
    upload_file: (args) => {
      again.push(args.again);
      return again.length === 1
        ? reject("EXCEL_INVALID", {
            issues: [{ sheet: "수업", row: 2, column: "교사", message: "등록되지 않은 교사" }],
          })()
        : { subjects: count, rooms: count, teachers: count, classes: count, lessons: count };
    },
  });
  const user = await open().ready();
  await user.click(await screen.findByRole("button", { name: "엑셀로 올리기" }));
  expect(await screen.findByText("등록되지 않은 교사")).toBeTruthy();
  expect(screen.getByRole("rowheader", { name: /수업 2행/ })).toBeTruthy();
  await user.click(button("같은 파일 다시 올리기"));
  expect(await screen.findByText("엑셀을 올렸어요")).toBeTruthy();
  expect(again).toEqual([false, true]);
});

test("편성 전에 고칠 곳을 문장으로 보여준다", async () => {
  const issue = { type: "CLASS_OVERBOOKED", lessonIds: [], classId: "c11", actual: 36, limit: 34 };
  server(DATA, {
    "GET /admin/terms/t1/timetable-check": () => ({ errors: [issue], warnings: [] }),
  });
  const user = await open().ready();
  await user.click(await screen.findByRole("tab", { name: "편성 전 확인 1" }));
  expect(await screen.findByText("1-1의 수업이 36시간이라 주 34교시를 넘어요.")).toBeTruthy();
});

test("시수를 나누는 방법과 고정할 수 있는 시간을 구한다", () => {
  expect(splits(3)).toEqual([[1, 1, 1], [2, 1], [3]]);
  expect(splits(20).every((blocks) => blocks.reduce((a, b) => a + b) === 20)).toBe(true);
  expect(splits(20).length).toBeLessThan(20);
  expect([[1, 1], [2], [2, 1]].map(splitLabel)).toEqual(["1시간씩", "2시간 연속", "2+1"]);

  const both = [klass(1, 1), klass(2, 1)];
  const wednesday = (classes: SchoolClass[]) =>
    possibleStarts(2, classes, SCHEDULE).filter((start) => start.day === 1).length;
  expect(wednesday([klass(1, 1)])).toBe(6);
  expect(wednesday(both), "수업이 짧은 학년에 맞춘다").toBe(5);
  expect(possibleStarts(1, [], SCHEDULE)).toEqual([]);
  const slots = [
    { block: 0, day: 1, period: 7 },
    { block: 1, day: 1, period: 6 },
  ];
  expect(keepValidSlots(slots, [1, 1], both, SCHEDULE)).toEqual([slots[1]]);
});

test("일과의 시각을 채우고 잘못된 교시를 찾는다", () => {
  const pattern = { startsAt: "09:00", lesson: 50, rest: 10, lunchAfter: 1, lunch: 60, count: 3 };
  expect(fillPeriods(pattern)?.map((period) => period.startsAt)).toEqual([
    "09:00",
    "10:50",
    "11:50",
  ]);
  expect(fillPeriods({ ...pattern, startsAt: "23:00" })).toBeUndefined();
  expect(
    invalidPeriods([
      { startsAt: "09:00", endsAt: "09:50" },
      { startsAt: "09:40", endsAt: "10:30" },
      { startsAt: "", endsAt: "11:30" },
    ]),
  ).toEqual([1, 2]);
});

test("분반마다 과목과 교사가 있고 교사와 교실이 겹치지 않아야 한다", () => {
  const section = (subjectId: string, teacher: string, roomId: string | null = null) => ({
    subjectId,
    roomId,
    teacherIds: teacher ? [teacher] : [],
  });
  expect(sectionsError([section("m", "kim"), section("k", "")])).toBe("2분반: 교사를 골라 주세요.");
  expect(sectionsError([section("m", "kim"), section("k", "kim")])).toContain("한 교사가");
  expect(sectionsError([section("m", "kim", "r"), section("k", "lee", "r")])).toContain(
    "같은 교실",
  );
  expect(sectionsError([section("m", "kim"), section("k", "lee")])).toBeUndefined();
});

test("모든 문제를 이름이 들어간 문장으로 바꾼다", () => {
  const names = {
    classes: [klass(1, 1)],
    teachers: [{ id: "kim", name: "김민수", label: null }],
    rooms: [{ id: "r", name: "과학실" }],
    subjects: [{ id: "m", name: "수학" }],
    lessons: [lesson("a", ["c11"], "m", [1])],
  } as unknown as Names;
  const base: Issue = {
    type: "",
    slot: { day: 1, period: 2 },
    lessonIds: ["a"],
    classId: "c11",
    teacherId: "kim",
    roomId: "r",
    actual: 5,
    limit: 7,
  };
  const types = [
    "NO_LESSONS",
    "NO_SCHEDULE",
    "CLASS_OVERBOOKED",
    "CLASS_HAS_EMPTY_PERIODS",
    "TEACHER_OVERBOOKED",
    "ROOM_OVERBOOKED",
    "NO_POSSIBLE_START",
    "INACTIVE_TEACHER",
    "CLASS_OVERLAP",
    "TEACHER_OVERLAP",
    "ROOM_OVERLAP",
    "OUTSIDE_SCHEDULE",
    "TEACHER_UNAVAILABLE",
    "TEACHER_DAILY_LIMIT",
    "TEACHER_CONSECUTIVE_LIMIT",
  ];
  const texts = types.map((type) => issueText({ ...base, type }, names));
  expect(new Set(texts).size).toBe(types.length);
  for (const text of texts) expect(text).not.toMatch(/undefined|null|알 수 없는/);
  expect(texts[3]).toBe("1-1의 수업이 5시간이라 주 7교시 중 2교시가 비어요.");
  expect(texts[9]).toBe("김민수 선생님의 수업이 월요일 2교시에 겹쳐요: 1-1 수학");
});
