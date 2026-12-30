import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ onCloseRequested: async () => () => {}, destroy: vi.fn() }),
}));

import { invoke } from "@tauri-apps/api/core";
import type { Day, Lesson } from "@uranus/shared/week";
import type { Me } from "../api";
import { Admin } from "../screens/Admin";
import { SessionProvider } from "../session";
import { rowsOf, type Substitution } from "./data";

const ME: Me = {
  id: "1",
  loginId: "admin",
  name: "관리자",
  role: "SCHOOL_ADMIN",
  school: { id: "s", name: "시험고", code: "CODE2345" },
};
const TEACHERS = [
  { id: "lee", name: "이서연" },
  { id: "kim", name: "김민수" },
  { id: "park", name: "박지훈" },
];
const MONDAY = "2027-03-08";
const PERIODS = ["09:00", "10:00", "11:00"].map((startsAt) => ({
  startsAt,
  endsAt: startsAt.replace(":00", ":50"),
}));
const lesson = (id: string, period: number, part: Partial<Lesson> = {}): Lesson => ({
  id,
  lessonId: id,
  period,
  length: 1,
  name: null,
  classes: [id],
  sections: [
    { subjectId: "k", subject: "국어", shortName: "국", room: null, teachers: ["이서연"] },
  ],
  ...part,
});

/** 이서연의 월요일 수업 세 개와 보강. 보강을 저장하면 그 수업은 removed로 옮겨 간다. */
let substitutions: Substitution[];
let calls: [string, string, unknown][];
let respond: Record<string, () => unknown>;
const lessons = [lesson("1-1", 1), lesson("1-2", 2), lesson("1-3", 3)];

const monday = (): Day => {
  const gone = (item: Lesson) => substitutions.some((sub) => sub.blockId === item.id);
  return {
    date: MONDAY,
    inTerm: true,
    publishedAt: "2027-03-01T00:00:00Z",
    periods: PERIODS,
    lessons: lessons.filter((item) => !gone(item)),
    removed: lessons.filter(gone),
  };
};
const substitution = (blockId: string, substituteId: string, reason: string | null) => {
  const item = lessons.find(({ id }) => id === blockId) as Lesson;
  return {
    id: `sub-${blockId}`,
    blockId,
    date: MONDAY,
    period: item.period,
    length: 1,
    classes: item.classes,
    lesson: "국어",
    teacher: { id: "lee", name: "이서연" },
    substitute: TEACHERS.find(({ id }) => id === substituteId) as { id: string; name: string },
    reason,
  };
};

beforeEach(() => {
  localStorage.clear();
  substitutions = [];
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
      return { teacherId: null, classes: [], teachers: TEACHERS, rooms: [] };
    }
    if (path.startsWith("/teacher/timetable")) {
      const date = new URL(path, "http://s").searchParams.get("date");
      return { days: date === MONDAY ? [monday()] : [] };
    }
    if (path.startsWith("/admin/substitutions")) {
      if (method === "GET") return substitutions;
      if (method === "DELETE") {
        substitutions = substitutions.filter(({ id }) => !path.endsWith(id));
        return null;
      }
      const input = body as { blockId?: string; substituteId: string; reason: string };
      const blockId = input.blockId ?? path.slice(path.lastIndexOf("sub-") + 4);
      const saved = substitution(blockId, input.substituteId, input.reason || null);
      substitutions = [...substitutions.filter(({ id }) => id !== saved.id), saved];
      return saved;
    }
    return [];
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const open = async () => {
  render(
    <SessionProvider me={ME} onExpired={() => {}}>
      <Admin onLogout={() => {}} />
    </SessionProvider>,
  );
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  await user.click(await screen.findByRole("button", { name: "보강" }));
  const choose = async (label: string, option: string) => {
    const trigger = screen.getByRole("combobox", { name: label });
    await user.click(trigger);
    const list = document.getElementById(trigger.getAttribute("aria-controls") ?? "");
    await user.click(within(list as HTMLElement).getByRole("option", { name: option }));
  };
  return { user, choose };
};
const today = () => within(screen.getByRole("region", { name: "보강할 수업" }));
const form = () => within(screen.getByRole("region", { name: "보강 배정" }));
const rowText = (period: string) =>
  today().getByRole("button", { name: period }).closest("tr")?.textContent;

test("빠지는 교사의 수업마다 보강 교사를 정하고, 다음 수업에는 사유를 다시 쓰지 않는다", async () => {
  const { user, choose } = await open();
  await choose("수업할 수 없는 교사", "이서연");
  expect(await today().findByRole("button", { name: "1교시" })).toBeTruthy();
  expect(rowText("1교시")).toContain("지난 수업");
  await user.click(today().getByRole("button", { name: "2교시" }));
  await user.click(form().getByRole("button", { name: "저장하기" }));
  expect(form().getByText("보강할 교사를 골라 주세요.")).toBeTruthy();

  await choose("보강 교사", "김민수");
  await user.type(form().getByLabelText("사유"), "출장");
  await user.click(form().getByRole("button", { name: "저장하기" }));
  expect(await screen.findByText("김민수 선생님에게 맡겼어요")).toBeTruthy();
  expect(calls).toEqual([
    [
      "POST",
      "/admin/substitutions",
      { blockId: "1-2", date: MONDAY, teacherId: "lee", substituteId: "kim", reason: "출장" },
    ],
  ]);
  expect(rowText("2교시")).toContain("김민수");
  expect(await form().findByText("1-3 국어")).toBeTruthy();
  expect((form().getByLabelText("사유") as HTMLInputElement).value).toBe("출장");
});

test("보강을 바꾸고 취소한다", async () => {
  substitutions = [substitution("1-2", "kim", "출장")];
  const { user, choose } = await open();
  const upcoming = within(await screen.findByRole("region", { name: "앞으로의 보강" }));
  await user.click(await upcoming.findByRole("button", { name: "3월 8일 월 2교시" }));
  expect(await form().findByRole("heading", { name: "보강 바꾸기" })).toBeTruthy();
  await choose("보강 교사", "박지훈");
  await user.click(form().getByRole("button", { name: "저장하기" }));
  await vi.waitFor(() => expect(rowText("2교시")).toContain("박지훈"));
  expect(calls[0]).toEqual([
    "PUT",
    "/admin/substitutions/sub-1-2",
    { substituteId: "park", reason: "출장" },
  ]);

  await user.click(form().getByRole("button", { name: "보강 취소" }));
  const dialog = within(await screen.findByRole("alertdialog"));
  await user.click(dialog.getByRole("button", { name: "보강 취소하기" }));
  await vi.waitFor(() => expect(rowText("2교시")).toContain("정하지 않음"));
});

test("맡길 수 없는 이유를 알려주고, 지난 수업과 주말은 배정하지 않는다", async () => {
  respond["POST /admin/substitutions"] = () =>
    Promise.reject({
      kind: "api",
      status: 409,
      code: "TEACHER_BUSY",
      message: "",
      details: { classes: "2-1" },
    });
  const { user, choose } = await open();
  await choose("수업할 수 없는 교사", "이서연");
  await user.click(await today().findByRole("button", { name: "2교시" }));
  await choose("보강 교사", "김민수");
  await user.click(form().getByRole("button", { name: "저장하기" }));
  expect(await form().findByText(/같은 시간에 2-1 수업이 있는 교사예요/)).toBeTruthy();

  // 저장하지 않고 다른 수업을 고르면 먼저 묻는다.
  await user.click(today().getByRole("button", { name: "1교시" }));
  const dialog = within(await screen.findByRole("alertdialog"));
  await user.click(dialog.getAllByRole("button").at(-1) as HTMLElement);
  expect(await form().findByText("이미 시작한 수업이라 바꿀 수 없어요.")).toBeTruthy();

  fireEvent.change(today().getByLabelText("날짜"), { target: { value: "2027-03-13" } });
  expect(today().getByText("주말에는 수업이 없어요.")).toBeTruthy();
});

test("교체로 옮겨 온 수업은 원래 날짜로 찾고, 대신 하는 수업은 바꾸지 않는다", () => {
  const [section] = (lessons[0] as Lesson).sections;
  const moved = lesson("a", 1, { movedFrom: { date: "2027-03-12", period: 2 } });
  const covering = lesson("b", 2, {
    sections: [{ ...section, originalTeachers: ["박지훈"] } as Lesson["sections"][number]],
  });
  const away = lesson("c", 3, { movedTo: { date: "2027-03-10", period: 1 } });
  const rows = rowsOf({ ...monday(), lessons: [covering, moved], removed: [away] }, "이서연");
  expect(rows.map(({ lesson: { id }, date, covering }) => [id, date, covering])).toEqual([
    ["a", "2027-03-12", false],
    ["b", MONDAY, true],
  ]);
});
