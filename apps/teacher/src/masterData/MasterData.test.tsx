import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const invoke = vi.hoisted(() => vi.fn());
const window = vi.hoisted(() => ({
  onClose: undefined as ((event: { preventDefault: () => void }) => void) | undefined,
  destroy: vi.fn(),
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({
    onCloseRequested: async (handler: typeof window.onClose) => {
      window.onClose = handler;
      return () => {};
    },
    destroy: window.destroy,
  }),
}));

import type { Me } from "../api";
import { Admin } from "../screens/Admin";
import { SessionProvider } from "../session";
import { pickTerm, type Term } from "./data";
import { formatSlots } from "./slots";
import { nextTerm } from "./Terms";

const ME: Me = {
  id: "1",
  loginId: "admin",
  name: "관리자",
  role: "SCHOOL_ADMIN",
  school: { id: "s", name: "시험고", code: "CODE2345" },
};
const TERM: Term = {
  id: "t1",
  schoolYear: 2027,
  semester: 1,
  startsOn: "2027-03-02",
  endsOn: "2027-07-20",
};

type Item = Record<string, unknown> & { id: string };
type Handler = (body: Record<string, unknown>) => unknown;

/** 메모리에 저장하는 서버. overrides로 특정 요청의 응답을 바꾼다. */
function server(initial: Record<string, Item[]>, overrides: Record<string, Handler> = {}) {
  const store: Record<string, Item[]> = {
    "/admin/terms": [],
    "/admin/subjects": [],
    "/admin/rooms": [],
    "/admin/teachers": [],
    ...initial,
  };
  let nextId = 100;
  invoke.mockImplementation(async (_command, args) => {
    const { method, path, body } = args as { method: string; path: string; body: Item };
    const override = overrides[`${method} ${path}`];
    if (override) return override(body);
    if (path === "/admin/settings") return { maxDailyLessons: 5, maxConsecutiveLessons: 3 };
    if (path.endsWith("/schedule")) return { periods: [], grades: [] };
    const condition = path.match(/^(.*\/teacher-conditions)\/(.+)$/);
    if (condition) {
      const list = store[condition[1] as string] ?? [];
      const saved = { ...body, id: condition[2] as string, teacherId: condition[2] };
      store[condition[1] as string] = [...list.filter((item) => item.id !== saved.id), saved];
      return saved;
    }
    if (method === "GET") return store[path] ?? [];
    if (method === "POST") {
      const created = { accountId: null, ...body, id: String(nextId++) };
      store[path] = [...(store[path] ?? []), created];
      return created;
    }
    const collection = path.slice(0, path.lastIndexOf("/"));
    const id = path.slice(path.lastIndexOf("/") + 1);
    const list = store[collection] ?? [];
    if (method === "DELETE") {
      store[collection] = list.filter((item) => item.id !== id);
      return null;
    }
    const changed = { ...list.find((item) => item.id === id), ...body, id };
    store[collection] = list.map((item) => (item.id === id ? changed : item));
    return changed;
  });
  return store;
}

const reject =
  (code: string, details: object = {}) =>
  () =>
    Promise.reject({ kind: "api", status: 409, code, message: "", details });

function open(tab?: string) {
  render(
    <SessionProvider me={ME} onExpired={() => {}}>
      <Admin onLogout={() => {}} />
    </SessionProvider>,
  );
  const user = userEvent.setup();
  return {
    user,
    ready: async () => {
      if (tab) await user.click(await screen.findByRole("tab", { name: new RegExp(`^${tab}`) }));
      return user;
    },
  };
}

const list = (kind: string) => screen.findByRole("region", { name: `${kind} 목록` });
const row = async (kind: string, name: string) =>
  within(await list(kind)).findByRole("button", { name: new RegExp(`^${name}`) });
const button = (name: string) => screen.getByRole("button", { name });

beforeEach(() => localStorage.clear());
afterEach(cleanup);

test("학기가 없으면 학기부터 추가하게 하고, 추가한 학기를 보여준다", async () => {
  const store = server({});
  const user = await open().ready();

  await user.type(await screen.findByLabelText("시작일"), "2027-03-02");
  await user.type(screen.getByLabelText("종료일"), "2027-03-01");
  await user.click(button("추가하기"));
  expect(await screen.findByText("시작일보다 뒤여야 해요.")).toBeTruthy();

  await user.clear(screen.getByLabelText("종료일"));
  await user.type(screen.getByLabelText("종료일"), "2027-07-20");
  await user.click(button("추가하기"));

  await waitFor(() => expect(store["/admin/terms"]).toHaveLength(1));
  expect(await screen.findByRole("combobox", { name: "학기 바꾸기" })).toBeTruthy();
  expect(await list("학기"), "추가한 학기를 볼 수 있게 그대로 머문다").toBeTruthy();
});

test("과목을 이어서 추가하고 약칭을 비우면 이름을 쓴다", async () => {
  const store = server({ "/admin/terms": [TERM as never] });
  const user = await open("과목").ready();

  for (const name of ["국어", "수학"]) {
    await user.type(await screen.findByLabelText("과목 이름"), name);
    await user.click(button("추가하기"));
    await row("과목", name);
    expect((screen.getByLabelText("과목 이름") as HTMLInputElement).value).toBe("");
  }
  expect(store["/admin/subjects"]?.map((subject) => subject.shortName)).toEqual(["국어", "수학"]);
});

test("서버가 거절하면 입력한 내용을 남기고 이유를 알려준다", async () => {
  server({ "/admin/terms": [TERM as never] }, { "POST /admin/rooms": reject("DUPLICATE") });
  const user = await open("교실").ready();
  await user.type(await screen.findByLabelText("교실 이름"), "과학실");
  await user.click(button("추가하기"));

  expect((await screen.findByRole("alert")).textContent).toContain("이미 등록되어 있어요");
  expect((screen.getByLabelText("교실 이름") as HTMLInputElement).value).toBe("과학실");
});

test("저장하지 않고 다른 자료를 고르거나 창을 닫으려 하면 물어본다", async () => {
  server({
    "/admin/terms": [TERM as never],
    "/admin/rooms": [
      { id: "a", name: "과학실", type: "특별실" },
      { id: "b", name: "음악실", type: "특별실" },
    ],
  });
  const user = await open("교실").ready();
  await user.click(await row("교실", "과학실"));
  await user.type(screen.getByLabelText("교실 이름"), "2");

  await user.click(await row("교실", "음악실"));
  await user.click(await screen.findByRole("button", { name: "계속 입력하기" }));
  expect((screen.getByLabelText("교실 이름") as HTMLInputElement).value).toBe("과학실2");

  const preventDefault = vi.fn();
  window.onClose?.({ preventDefault });
  expect(preventDefault).toHaveBeenCalled();
  await user.click(await screen.findByRole("button", { name: "계속 입력하기" }));

  await user.click(await row("교실", "음악실"));
  await user.click(await screen.findByRole("button", { name: "저장하지 않고 나가기" }));
  await waitFor(() =>
    expect((screen.getByLabelText("교실 이름") as HTMLInputElement).value).toBe("음악실"),
  );
  // 바꾼 내용이 없으면 묻지 않고 닫는다.
  const close = vi.fn();
  window.onClose?.({ preventDefault: close });
  expect(close).not.toHaveBeenCalled();
});

test("쓰고 있는 자료는 삭제하지 않고 어디에서 쓰는지 보여준다", async () => {
  const usages = ["2027-1학기 1-1 수학"];
  const store = server(
    {
      "/admin/terms": [TERM as never],
      "/admin/subjects": [
        { id: "m", name: "수학", shortName: "수" },
        { id: "k", name: "국어", shortName: "국" },
      ],
    },
    { "DELETE /admin/subjects/m": reject("IN_USE", { usages }) },
  );
  const user = await open("과목").ready();
  await user.click(await row("과목", "수학"));
  await user.click(button("삭제"));
  await user.click(await screen.findByRole("button", { name: "삭제하기" }));
  expect(await screen.findByText("2027-1학기 1-1 수학")).toBeTruthy();
  await user.click(button("닫기"));

  await user.click(await row("과목", "국어"));
  await user.click(button("삭제"));
  await user.click(await screen.findByRole("button", { name: "삭제하기" }));
  await waitFor(() => expect(store["/admin/subjects"]).toHaveLength(1));
});

const TEACHERS = {
  "/admin/terms": [TERM as never],
  "/admin/subjects": [
    { id: "k", name: "국어", shortName: "국" },
    { id: "m", name: "수학", shortName: "수" },
  ],
  "/admin/teachers": [
    { id: "kim", name: "김민수", label: "수학", active: true, accountId: null, subjectIds: ["m"] },
  ],
  "/admin/terms/t1/teacher-conditions": [
    {
      id: "kim",
      teacherId: "kim",
      maxDailyLessons: 4,
      maxConsecutiveLessons: null,
      unavailable: [{ day: 5, period: 6 }],
    },
  ],
  "/admin/terms/t1/lessons": [
    { id: "l", blocks: [2, 1], sections: [{ teacherIds: ["kim"] }, { teacherIds: ["lee"] }] },
  ],
};

test("교사의 수업 시간과 조건을 보여주고 불가 시간을 고친다", async () => {
  const store = server(TEACHERS);
  const user = await open("교사").ready();
  const table = await list("교사");
  await row("교사", "김민수");
  for (const text of ["3시간", "하루 4", "금6", "계정 없음"]) {
    expect(within(table).getByText(text)).toBeTruthy();
  }

  await user.click(await row("교사", "김민수"));
  await user.click(screen.getByRole("checkbox", { name: "국어" }));
  await user.click(button("금요일 5교시 불가"));
  await user.click(button("저장하기"));

  expect(await within(table).findByText("금5-6")).toBeTruthy();
  expect(within(table).getByText("국어, 수학")).toBeTruthy();
  expect(store["/admin/terms/t1/teacher-conditions"]?.[0]).toMatchObject({
    maxDailyLessons: 4,
    maxConsecutiveLessons: null,
  });
});

test("새 교사의 조건만 저장하지 못하면 다시 추가하지 않도록 알려준다", async () => {
  const store = server(TEACHERS, {
    "PUT /admin/terms/t1/teacher-conditions/100": () => Promise.reject({ kind: "network" }),
  });
  const user = await open("교사").ready();
  await row("교사", "김민수");
  await user.type(screen.getByLabelText("이름"), "이영희");
  await user.click(button("월요일 1교시 불가"));
  await user.click(button("추가하기"));

  expect(
    await screen.findByText(/추가했지만 수업 제한과 불가 시간은 저장하지 못했어요/),
  ).toBeTruthy();
  expect(store["/admin/teachers"]).toHaveLength(2);
  expect((screen.getByLabelText("이름") as HTMLInputElement).value).toBe("");
});

test("마지막에 본 학기, 오늘이 속한 학기, 최근 학기 순으로 고른다", () => {
  const second: Term = {
    ...TERM,
    id: "t2",
    semester: 2,
    startsOn: "2027-08-16",
    endsOn: "2028-01-05",
  };
  const terms = [second, TERM];
  expect(pickTerm(terms, "t1", "2027-09-01")?.id).toBe("t1");
  expect(pickTerm(terms, "deleted", "2027-04-01")?.id).toBe("t1");
  expect(pickTerm(terms, null, "2029-01-01")?.id).toBe("t2");
  expect(pickTerm([], null, "2027-04-01")).toBeUndefined();

  const date = new Date("2026-12-30");
  expect(nextTerm([], date)).toEqual({ schoolYear: "2027", semester: "1" });
  expect(nextTerm([], new Date("2027-08-01"))).toEqual({ schoolYear: "2027", semester: "2" });
  expect(nextTerm([TERM], date)).toEqual({ schoolYear: "2027", semester: "2" });
  expect(nextTerm(terms, date)).toEqual({ schoolYear: "2028", semester: "1" });
});

test("이어진 교시를 묶어 적는다", () => {
  const slot = (day: number, period: number) => ({ day, period });
  expect(formatSlots([slot(5, 7), slot(1, 1), slot(5, 5), slot(5, 6)])).toBe("월1, 금5-7");
  expect(formatSlots([])).toBe("");
});
