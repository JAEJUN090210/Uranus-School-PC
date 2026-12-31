import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

import { App } from "./App";

const ME = {
  id: "1",
  loginId: "kim",
  name: "김민수",
  role: "TEACHER",
  school: { id: "s", name: "시험중학교", code: "NEWCODE2" },
};

const WEEK = {
  days: ["2027-03-08", "2027-03-09", "2027-03-10", "2027-03-11", "2027-03-12"].map((date) => ({
    date,
    inTerm: true,
    publishedAt: "2027-03-01T00:00:00Z",
    periods: [{ startsAt: "09:00", endsAt: "09:50" }],
    lessons: [],
  })),
};
const respond = ({ path }: { path: string }) => {
  if (/^\/teacher\/(substitutions|makeups|swaps|requests|notices|news)/.test(path)) return [];
  if (path === "/teacher/directory") {
    return { teacherId: "t1", classes: [], teachers: [{ id: "t1", name: "이서연" }], rooms: [] };
  }
  return path === "/auth/me" ? ME : WEEK;
};

/** 명령마다 정한 응답을 준다. 정하지 않은 명령을 부르면 실패한다. */
function backend(commands: Record<string, (args: never) => unknown>) {
  invoke.mockImplementation(async (command: string, args: never) => {
    const handler = commands[command];
    if (!handler) throw new Error(`예상하지 못한 명령: ${command}`);
    return handler(args);
  });
}

const fail = (error: unknown) => () => Promise.reject(error);
const rejected = (code: string) =>
  fail({ kind: "api", status: 401, code, message: "", details: {} });
const calls = (command: string) => invoke.mock.calls.filter(([name]) => name === command);
const field = (label: string) => screen.findByLabelText(label);

async function fillLogin() {
  const user = userEvent.setup();
  await user.type(await field("학교 코드"), "k7m2qx4p");
  await user.type(await field("아이디"), "kim");
  await user.type(await field("비밀번호"), "Password-1");
  await user.click(screen.getByRole("button", { name: "로그인" }));
  return user;
}

beforeEach(() => localStorage.clear());
afterEach(cleanup);

test("로그인하면 이름이 보이고 학교 코드를 기억한다", async () => {
  backend({
    restore: () => null,
    login: () => ({ mustChangePassword: false }),
    request: respond,
  });
  render(<App />);
  await fillLogin();

  expect(await screen.findByRole("heading", { name: "내 시간표" })).toBeTruthy();
  expect(calls("login")[0]?.[1]).toEqual({
    schoolCode: "K7M2QX4P",
    loginId: "kim",
    password: "Password-1",
  });
  expect(localStorage.getItem("schoolCode")).toBe("NEWCODE2");
});

test("비어 있는 칸을 알려주고 서버에 보내지 않는다", async () => {
  backend({ restore: () => null });
  render(<App />);
  await userEvent.click(await screen.findByRole("button", { name: "로그인" }));

  expect(await screen.findByText("아이디를 입력해 주세요.")).toBeTruthy();
  expect(calls("login")).toHaveLength(0);
});

test("로그인에 실패하면 이유를 알려주고 비밀번호만 지운다", async () => {
  backend({ restore: () => null, login: rejected("INVALID_CREDENTIALS") });
  render(<App />);
  await fillLogin();

  expect((await screen.findByRole("alert")).textContent).toContain("다시 확인해 주세요");
  expect((await field("비밀번호")).getAttribute("value")).toBe("");
  expect((await field("아이디")).getAttribute("value")).toBe("kim");
});

test("임시 비밀번호로 로그인하면 비밀번호부터 바꾼다", async () => {
  backend({
    restore: () => null,
    login: () => ({ mustChangePassword: true }),
    change_password: () => ({ mustChangePassword: false }),
    request: respond,
  });
  render(<App />);
  const user = await fillLogin();

  await user.type(await field("지금 비밀번호"), "Password-1");
  await user.type(await field("새 비밀번호"), "short");
  await user.type(await field("새 비밀번호 한 번 더"), "short");
  await user.click(screen.getByRole("button", { name: "비밀번호 바꾸기" }));
  expect(calls("change_password")).toHaveLength(0);

  for (const label of ["새 비밀번호", "새 비밀번호 한 번 더"]) {
    await user.clear(await field(label));
    await user.type(await field(label), "Better-pass-2");
  }
  await user.click(screen.getByRole("button", { name: "비밀번호 바꾸기" }));
  expect(await screen.findByRole("heading", { name: "내 시간표" })).toBeTruthy();
});

test("앱을 다시 켜면 로그인을 이어 간다", async () => {
  backend({
    restore: () => ({ mustChangePassword: false }),
    request: respond,
    logout: () => null,
  });
  render(<App />);
  await userEvent.click(await screen.findByRole("button", { name: "로그아웃" }));

  expect(await screen.findByRole("button", { name: "로그인" })).toBeTruthy();
  expect((await field("학교 코드")).getAttribute("value")).toBe("NEWCODE2");
});

test("연결이 끊겨 있으면 로그아웃하지 않고 다시 시도하게 한다", async () => {
  let online = false;
  backend({
    restore: () => (online ? { mustChangePassword: false } : Promise.reject({ kind: "network" })),
    request: respond,
  });
  render(<App />);
  const retry = await screen.findByRole("button", { name: "다시 연결하기" });
  online = true;
  await userEvent.click(retry);

  expect(await screen.findByRole("heading", { name: "내 시간표" })).toBeTruthy();
});

test("연결 없이 앱을 켜면 저장해 둔 시간표를 보여주고, 로그아웃하면 지운다", async () => {
  let online = true;
  backend({
    restore: () => (online ? { mustChangePassword: false } : Promise.reject({ kind: "network" })),
    request: respond,
    logout: () => null,
  });
  render(<App />);
  await screen.findByText("김민수 선생님");
  await waitFor(() => expect(Object.keys(localStorage).join()).toContain("viewing:1:"));
  cleanup();

  online = false;
  render(<App />);
  expect(await screen.findByText(/연결이 끊겨서 .*에 받은 시간표를 보여 드려요/)).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "다시 연결하기" }));
  expect(await screen.findByText(/연결이 끊겨서/), "아직 끊겨 있으면 그대로 둔다").toBeTruthy();

  online = true;
  await userEvent.click(screen.getByRole("button", { name: "다시 연결하기" }));
  await waitFor(() => expect(screen.queryByText(/연결이 끊겨서/)).toBeNull());

  await userEvent.click(await screen.findByRole("button", { name: "로그아웃" }));
  await screen.findByRole("button", { name: "로그인" });
  expect(Object.keys(localStorage).filter((key) => key.startsWith("viewing"))).toEqual([]);
});

test("쓰는 도중 로그인이 끝나면 이유를 알려준다", async () => {
  backend({
    restore: () => ({ mustChangePassword: false }),
    request: fail({ kind: "sessionExpired" }),
  });
  render(<App />);

  expect((await screen.findByRole("alert")).textContent).toContain("다시 로그인해 주세요");
});
