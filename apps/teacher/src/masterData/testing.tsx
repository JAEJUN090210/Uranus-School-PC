/** 기초 자료 화면을 시험할 때 함께 쓰는 도구. 시험 파일이 @tauri-apps/api를 가짜로 바꿔야 한다. */

import { invoke } from "@tauri-apps/api/core";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import type { Me } from "../api";
import { Admin } from "../screens/Admin";
import { SessionProvider } from "../session";
import type { Term } from "./data";

const ME: Me = {
  id: "1",
  loginId: "admin",
  name: "관리자",
  role: "SCHOOL_ADMIN",
  school: { id: "s", name: "시험고", code: "CODE2345" },
};
export const TERM: Term = {
  id: "t1",
  schoolYear: 2027,
  semester: 1,
  startsOn: "2027-03-02",
  endsOn: "2027-07-20",
};

type Item = Record<string, unknown> & { id: string };
type Handler = (body: Record<string, unknown>) => unknown;

/** 메모리에 저장하는 서버. overrides로 특정 요청의 응답을 바꾼다. */
export function server(initial: Record<string, Item[]>, overrides: Record<string, Handler> = {}) {
  const store: Record<string, Item[]> = {
    "/admin/terms": [],
    "/admin/subjects": [],
    "/admin/rooms": [],
    "/admin/teachers": [],
    ...initial,
  };
  let nextId = 100;
  vi.mocked(invoke).mockImplementation(async (command, args) => {
    if (command !== "request") return overrides[command]?.(args as Item);
    const { method, path, body } = args as { method: string; path: string; body: Item };
    const override = overrides[`${method} ${path}`];
    if (override) return override(body);
    if (path === "/admin/settings") return { maxDailyLessons: 5, maxConsecutiveLessons: 3 };
    if (path.endsWith("/timetable-check")) return { errors: [], warnings: [] };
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

export const reject =
  (code: string, details: object = {}) =>
  () =>
    Promise.reject({ kind: "api", status: 409, code, message: "", details });

export function open(tab?: string) {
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

export const list = (kind: string) => screen.findByRole("region", { name: `${kind} 목록` });
export const row = async (kind: string, name: string) =>
  within(await list(kind)).findByRole("button", { name: new RegExp(`^${name}`) });
export const button = (name: string) => screen.getByRole("button", { name });
