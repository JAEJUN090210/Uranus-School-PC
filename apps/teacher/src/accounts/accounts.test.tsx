import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ onCloseRequested: async () => () => {}, destroy: vi.fn() }),
}));

import { button, open, reject, server } from "../masterData/testing";
import { type Account, loginIdError, statusOf } from "./data";

const teacher = (id: string, name: string, accountId: string | null = null) => ({
  id,
  name,
  label: null,
  active: true,
  accountId,
  subjectIds: [],
});
const account = (part: Partial<Account> = {}): Account => ({
  id: "a1",
  role: "TEACHER",
  loginId: "kim.ms",
  name: "김민수",
  active: true,
  mustChangePassword: false,
  locked: false,
  ...part,
});
const SETTINGS = {
  teacherNameVisibility: "MASKED",
  swapApproval: "PEER_AND_ADMIN",
  maxDailyLessons: 5,
  maxConsecutiveLessons: 3,
};

const start = async (menu: string, data = {}, overrides = {}) => {
  const store = server(
    {
      "/admin/teachers": [teacher("t1", "김민수", "a1"), teacher("t2", "이서연")],
      "/admin/accounts": [account()] as never[],
      ...data,
    },
    {
      "GET /admin/school": () => ({ id: "s", name: "시험고", code: "CODE2345" }),
      "GET /admin/settings": () => SETTINGS,
      ...overrides,
    },
  );
  const { user } = open();
  await user.click(await screen.findByRole("button", { name: menu }));
  return { user, store };
};
const row = (name: string) =>
  screen.findByRole("row", { name: new RegExp(`^${name}`) }).then((found) => within(found));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

test("계정이 없는 교사에게 발급하고 임시 비밀번호를 한 번만 보여준다", async () => {
  let sent: unknown;
  const { user, store } = await start(
    "교사 계정",
    {},
    {
      "POST /admin/accounts": (body: { teacherId: string; loginId: string }) => {
        sent = body;
        const created = account({ id: "a2", loginId: body.loginId, mustChangePassword: true });
        store["/admin/accounts"] = [account(), created] as never[];
        store["/admin/teachers"] = [teacher("t1", "김민수", "a1"), teacher("t2", "이서연", "a2")];
        return { account: { ...created, name: "이서연" }, temporaryPassword: "Abc!2345" };
      },
    },
  );
  expect((await row("이서연")).getByText("계정 없음")).toBeTruthy();
  expect((await row("김민수")).getByText("사용 중")).toBeTruthy();

  await user.click(button("이서연"));
  await user.type(await screen.findByLabelText("아이디"), "lee");
  await user.click(button("계정 발급하기"));
  expect(screen.getByText(/4~30자까지/)).toBeTruthy();
  expect(sent).toBeUndefined();

  await user.type(screen.getByLabelText("아이디"), ".sy");
  await user.click(button("계정 발급하기"));
  const dialog = within(await screen.findByRole("dialog"));
  expect(dialog.getByText("Abc!2345")).toBeTruthy();
  expect(sent).toEqual({ teacherId: "t2", loginId: "lee.sy" });

  await user.keyboard("{Escape}");
  expect(screen.getByText("Abc!2345"), "실수로 닫히지 않는다").toBeTruthy();
  await user.click(dialog.getByRole("button", { name: "복사하기" }));
  expect(await navigator.clipboard.readText()).toBe(
    "학교 코드: CODE2345\n아이디: lee.sy\n임시 비밀번호: Abc!2345",
  );
  await user.click(dialog.getByRole("button", { name: "닫기" }));
  await waitFor(() => expect(screen.queryByText("Abc!2345")).toBeNull());
  expect((await row("이서연")).getByText("첫 로그인 전")).toBeTruthy();
});

test("이미 쓰는 아이디면 이유를 알려준다", async () => {
  const { user } = await start(
    "교사 계정",
    {},
    { "POST /admin/accounts": reject("LOGIN_ID_TAKEN") },
  );
  await user.click(await screen.findByRole("button", { name: "이서연" }));
  await user.type(await screen.findByLabelText("아이디"), "kim.ms");
  await user.click(button("계정 발급하기"));
  expect(await screen.findByText(/이미 쓰고 있는 아이디예요/)).toBeTruthy();
});

test("비밀번호를 초기화하고 사용을 중지했다가 다시 쓴다", async () => {
  const { user, store } = await start(
    "교사 계정",
    { "/admin/teachers": [{ ...teacher("t1", "김민수", "a1"), label: "수학" }] },
    {
      "POST /admin/accounts/a1/password-reset": () => ({
        account: account({ mustChangePassword: true }),
        temporaryPassword: "New!6789",
      }),
      "PUT /admin/accounts/a1/active": ({ active }: { active: boolean }) => {
        store["/admin/accounts"] = [account({ active })] as never[];
        return account({ active });
      },
    },
  );
  await user.click(await screen.findByRole("button", { name: "김민수(수학)" }));
  await user.click(await screen.findByRole("button", { name: "비밀번호 초기화" }));
  await user.click(await screen.findByRole("button", { name: "초기화하기" }));
  expect(await screen.findByText("New!6789")).toBeTruthy();
  expect(screen.getByText("김민수(수학) 선생님께 전해 주세요")).toBeTruthy();
  await user.click(button("닫기"));

  await user.click(await screen.findByRole("button", { name: "사용 중지" }));
  await user.click(await screen.findByRole("button", { name: "중지하기" }));
  await user.click(await screen.findByRole("button", { name: "다시 사용하기" }));
  expect(await screen.findByRole("button", { name: "사용 중지" })).toBeTruthy();
});

test("엑셀로 발급한 비밀번호 파일을 저장할 때까지 창을 닫지 않는다", async () => {
  const saves = [false, "error", true];
  const names: unknown[] = [];
  const { user } = await start(
    "교사 계정",
    {},
    {
      exchange_file: () => true,
      save_received: ({ name }: { name: string }) => {
        names.push(name);
        const next = saves.shift();
        return next === "error" ? Promise.reject({ kind: "file" }) : next;
      },
    },
  );
  await user.click(await screen.findByRole("button", { name: "엑셀로 발급하기" }));
  expect(await screen.findByText("임시 비밀번호 파일을 저장해 주세요")).toBeTruthy();
  await user.keyboard("{Escape}");
  await user.click(button("다시 저장하기"));
  expect(await screen.findByText(/파일을 읽거나 저장할 수 없어요/)).toBeTruthy();
  await user.click(button("다시 저장하기"));
  expect(await screen.findByText("임시 비밀번호 파일을 저장했어요")).toBeTruthy();
  expect(screen.queryByText("임시 비밀번호 파일을 저장해 주세요")).toBeNull();
  expect(names).toHaveLength(3);
});

test("엑셀의 고칠 곳을 보여주고 같은 파일을 다시 올린다", async () => {
  const again: unknown[] = [];
  const { user } = await start(
    "교사 계정",
    {},
    {
      exchange_file: (args: { again: boolean }) => {
        again.push(args.again);
        return again.length === 1
          ? reject("EXCEL_INVALID", {
              issues: [{ sheet: "계정", row: 2, column: "아이디", message: "이미 쓰는 아이디" }],
            })()
          : false;
      },
    },
  );
  await user.click(await screen.findByRole("button", { name: "엑셀로 발급하기" }));
  expect(await screen.findByText("이미 쓰는 아이디")).toBeTruthy();
  await user.click(button("같은 파일 다시 올리기"));
  await waitFor(() => expect(again).toEqual([false, true]));
});

test("설정을 바꾸고 저장하기를 눌러야 저장한다", async () => {
  let saved: unknown;
  const { user } = await start(
    "학교 설정",
    {},
    { "PUT /admin/settings": (body: object) => (saved = body) },
  );
  expect(
    ((await screen.findByRole("button", { name: "저장하기" })) as HTMLButtonElement).disabled,
  ).toBe(true);
  await user.click(screen.getByRole("radio", { name: "숨기기" }));
  await user.click(screen.getByRole("radio", { name: "상대 교사만" }));
  expect(screen.getByText(/수락하면 바로 시간표에 반영되고/)).toBeTruthy();

  await user.click(button("시간표 편성"));
  await user.click(await screen.findByRole("button", { name: "계속 입력하기" }));
  expect(saved).toBeUndefined();
  await user.click(button("저장하기"));
  await waitFor(() =>
    expect(saved).toEqual({
      ...SETTINGS,
      teacherNameVisibility: "HIDDEN",
      swapApproval: "PEER_ONLY",
    }),
  );
});

test("학교 코드는 두 번 확인한 뒤에 바꾼다", async () => {
  let code = "CODE2345";
  const { user } = await start(
    "학교 설정",
    {},
    {
      "GET /admin/school": () => ({ id: "s", name: "시험고", code }),
      "POST /admin/school/code": () => {
        code = "NEW23456";
        return { id: "s", name: "시험고", code };
      },
    },
  );
  await user.click(await screen.findByRole("button", { name: "새 코드로 바꾸기" }));
  await user.click(await screen.findByRole("button", { name: "계속하기" }));
  expect(code, "한 번만 확인해서는 바뀌지 않는다").toBe("CODE2345");
  const dialog = within(await screen.findByRole("alertdialog", { name: "정말 바꿀까요?" }));
  await user.click(dialog.getByRole("button", { name: "새 코드로 바꾸기" }));
  expect(await screen.findByText("NEW23456")).toBeTruthy();
});

test("계정 상태와 아이디 형식을 확인한다", () => {
  expect(statusOf(undefined)).toBe("none");
  expect(statusOf(account({ active: false, locked: true }))).toBe("inactive");
  expect(statusOf(account({ locked: true, mustChangePassword: true }))).toBe("locked");
  expect(statusOf(account({ mustChangePassword: true }))).toBe("waiting");
  for (const good of ["abcd", "Lee.sy_1-2"]) expect(loginIdError(good)).toBeUndefined();
  for (const bad of ["abc", "이서연님", "a b c d", "a".repeat(31)]) {
    expect(loginIdError(bad)).toBeTruthy();
  }
});
