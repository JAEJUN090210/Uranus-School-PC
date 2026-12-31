import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

import { invoke } from "@tauri-apps/api/core";
import type { Lesson } from "@uranus/shared/week";
import type { Me } from "../api";
import { Admin } from "../screens/Admin";
import { SessionProvider } from "../session";
import type { Closure, Makeup } from "./data";

const ME: Me = {
  id: "1",
  loginId: "admin",
  name: "관리자",
  role: "SCHOOL_ADMIN",
  school: { id: "s", name: "시험고", code: "CODE2345" },
};
const MONDAY = "2027-03-08";
const PERIODS = ["09:00:00", "10:00:00", "11:00:00", "12:00:00", "13:00:00"].map((startsAt) => ({
  startsAt,
  endsAt: startsAt.replace(":00:", ":50:"),
}));
const lesson = (period: number): Lesson => ({
  id: `b${period}`,
  lessonId: `l${period}`,
  period,
  length: 1,
  name: null,
  classes: ["1-1"],
  sections: [],
});
const MAKEUP: Makeup = {
  id: "m1",
  date: "2027-03-09",
  period: 2,
  length: 2,
  schoolClass: "1-1",
  lesson: "국어",
  teacher: { id: "lee", name: "이서연" },
  room: null,
  reason: "학회 참석",
};
const CLOSURE: Closure = {
  id: "c1",
  date: "2027-03-12",
  firstPeriod: null,
  lastPeriod: null,
  wholeSchool: true,
  targets: [],
  reason: "개교기념일",
};

let calls: [string, string, unknown][];
let respond: Record<string, () => unknown>;
/** 누구의 시간표에 어느 교시가 차 있는지. */
const taken: Record<string, number[]> = { "grade=1": [2], teacherId: [4] };

beforeEach(() => {
  localStorage.clear();
  calls = [];
  respond = {};
  vi.useFakeTimers({ shouldAdvanceTime: true });
  // 월요일 1교시가 이미 시작했다.
  vi.setSystemTime(new Date(`${MONDAY}T09:10:00`));
  vi.mocked(invoke).mockReset();
  vi.mocked(invoke).mockImplementation(async (_command, args) => {
    const { method, path, body } = args as { method: string; path: string; body: never };
    if (method !== "GET") calls.push([method, path, body]);
    const custom = respond[`${method} ${path}`];
    if (custom) return custom();
    if (path === "/teacher/directory") {
      return {
        teacherId: null,
        classes: [
          { grade: 1, number: 1 },
          { grade: 1, number: 2 },
        ],
        teachers: [{ id: "lee", name: "이서연" }],
        rooms: [{ id: "lab", name: "과학실" }],
      };
    }
    if (path === "/admin/terms") {
      return [
        { id: "t", schoolYear: 2027, semester: 1, startsOn: "2027-03-02", endsOn: "2027-08-31" },
      ];
    }
    if (path === "/admin/terms/t/schedule") return { periods: PERIODS, grades: [] };
    if (path === "/admin/terms/t/timetable-check") return { errors: [], warnings: [] };
    if (path === "/admin/subjects") return [{ id: "k", name: "국어", shortName: "국" }];
    if (path.startsWith("/teacher/timetable")) {
      const key = Object.keys(taken).find((name) => path.includes(name)) ?? "";
      const lessons = (taken[key] ?? []).map(lesson);
      return { days: [{ date: MONDAY, inTerm: true, publishedAt: "", periods: PERIODS, lessons }] };
    }
    if (path.startsWith("/admin/makeups")) return method === "GET" ? [MAKEUP] : MAKEUP;
    if (path.startsWith("/admin/closures")) return method === "GET" ? [CLOSURE] : CLOSURE;
    return [];
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const open = async (menu: string) => {
  render(
    <SessionProvider me={ME} onExpired={() => {}}>
      <Admin onLogout={() => {}} />
    </SessionProvider>,
  );
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  await user.click(await screen.findByRole("button", { name: menu }));
  const listOf = async (label: string) => {
    const trigger = screen.getByRole("combobox", { name: label });
    await user.click(trigger);
    return within(
      document.getElementById(trigger.getAttribute("aria-controls") ?? "") as HTMLElement,
    );
  };
  const choose = async (label: string, option: string) =>
    user.click((await listOf(label)).getByRole("option", { name: option }));
  return { user, listOf, choose };
};
const region = (name: string) => within(screen.getByRole("region", { name }));

test("반과 교사가 모두 비어 있는 교시에만 보강을 넣는다", async () => {
  const { user, listOf, choose } = await open("보강");
  const form = region("보강 넣기");
  await user.click(form.getByRole("button", { name: "보강 넣기" }));
  expect(form.getByText("날짜, 학급, 교사, 과목, 교시를 골라 주세요.")).toBeTruthy();
  expect(calls).toEqual([]);

  await choose("학급", "1-1");
  await choose("교사", "이서연");
  await choose("과목", "국어");
  const periods = await listOf("시작 교시");
  await vi.waitFor(() =>
    expect(periods.getAllByRole("option").map((item) => item.textContent)).toEqual([
      "골라 주세요",
      "1교시 지난 시간",
      "2교시 반 수업",
      "3교시 11:00",
      "4교시 교사 수업",
      "5교시 13:00",
    ]),
  );
  expect(periods.getByRole("option", { name: /2교시/ }).getAttribute("aria-disabled")).toBe("true");
  await user.click(periods.getByRole("option", { name: "3교시 11:00" }));
  // 4교시에 교사의 수업이 있어서 이어서 할 수 없다.
  expect((await listOf("끝 교시")).getAllByRole("option")).toHaveLength(1);
  await user.keyboard("{Escape}");
  await user.type(form.getByLabelText("사유"), "학회");
  await user.click(form.getByRole("button", { name: "보강 넣기" }));
  expect(await screen.findByText("3월 9일 화 2~3교시 보강을 넣었어요")).toBeTruthy();
  expect(calls).toEqual([
    [
      "POST",
      "/admin/makeups",
      {
        date: MONDAY,
        period: 3,
        length: 1,
        grade: 1,
        number: 1,
        subjectId: "k",
        teacherId: "lee",
        roomId: null,
        reason: "학회",
      },
    ],
  ]);
});

test("넣어 둔 보강을 확인하고 취소한다", async () => {
  const { user } = await open("보강");
  await user.click(await screen.findByRole("button", { name: "3월 9일 화 2~3교시 보강 취소" }));
  const dialog = within(await screen.findByRole("alertdialog"));
  await user.click(dialog.getByRole("button", { name: "보강 취소하기" }));
  expect(await screen.findByText("보강을 취소했어요")).toBeTruthy();
  expect(calls).toEqual([["DELETE", "/admin/makeups/m1", undefined]]);
});

test("하루 전체나 일부 교시의 수업을 반을 골라 삭제한다", async () => {
  const { user, choose } = await open("수업 삭제");
  const form = region("수업 삭제하기");
  await user.click(form.getByRole("button", { name: "수업 삭제하기" }));
  expect(form.getByText("이유를 써 주세요.")).toBeTruthy();

  await user.click(form.getByRole("checkbox", { name: "하루 전체" }));
  await user.click(form.getByRole("checkbox", { name: "학교 전체" }));
  await user.click(form.getByRole("button", { name: "수업 삭제하기" }));
  expect(form.getByText("교시를 골라 주세요.")).toBeTruthy();
  expect(form.getByText("학년이나 반을 골라 주세요.")).toBeTruthy();
  await choose("시작 교시", "3교시 11:00");
  await choose("끝 교시", "4교시");
  await user.click(form.getByRole("checkbox", { name: "1-2" }));
  await user.type(form.getByLabelText("이유"), "체육대회");
  await user.click(form.getByRole("button", { name: "수업 삭제하기" }));
  expect(await screen.findByText("3월 12일 금 하루 전체 수업을 삭제했어요")).toBeTruthy();
  expect(calls[0]?.[2]).toEqual({
    date: MONDAY,
    firstPeriod: 3,
    lastPeriod: 4,
    wholeSchool: false,
    targets: [{ grade: 1, number: 2 }],
    reason: "체육대회",
    cancelChanges: false,
  });
});

test("그 시간의 보강이 취소되는 것을 확인받고 삭제한다", async () => {
  let asked = false;
  respond["POST /admin/closures"] = () => {
    if (asked) return CLOSURE;
    asked = true;
    return Promise.reject({
      kind: "api",
      status: 409,
      code: "CHANGES_WILL_BE_CANCELLED",
      message: "",
      details: { issues: [{ substitution: null, swap: null, makeup: MAKEUP }] },
    });
  };
  const { user } = await open("수업 삭제");
  const form = region("수업 삭제하기");
  await user.type(form.getByLabelText("이유"), "개교기념일");
  await user.click(form.getByRole("button", { name: "수업 삭제하기" }));
  const dialog = within(await screen.findByRole("alertdialog"));
  expect(dialog.getByText("보강 · 3월 9일 화 2~3교시 1-1 국어 (이서연)")).toBeTruthy();
  await user.click(dialog.getByRole("button", { name: "취소하고 삭제하기" }));
  expect(await screen.findByText(/수업을 삭제했어요/)).toBeTruthy();
  expect(calls.map(([, , body]) => (body as { cancelChanges: boolean }).cancelChanges)).toEqual([
    false,
    true,
  ]);
});

test("삭제한 수업을 되돌리고, 되돌릴 수 없으면 이유를 보여준다", async () => {
  respond["DELETE /admin/closures/c1"] = () =>
    Promise.reject({
      kind: "api",
      status: 409,
      code: "RETURN_CLASH",
      message: "2-1 수업과 겹칩니다.",
    });
  const { user } = await open("수업 삭제");
  await user.click(await screen.findByRole("button", { name: "3월 12일 금 하루 전체 되돌리기" }));
  const dialog = within(await screen.findByRole("alertdialog"));
  await user.click(dialog.getByRole("button", { name: "되돌리기" }));
  expect(await dialog.findByText("2-1 수업과 겹칩니다.")).toBeTruthy();
  respond = {};
  await user.click(dialog.getByRole("button", { name: "되돌리기" }));
  expect(await screen.findByText("수업을 되돌렸어요")).toBeTruthy();
});
