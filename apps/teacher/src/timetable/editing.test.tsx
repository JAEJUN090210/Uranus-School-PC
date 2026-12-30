import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ onCloseRequested: async () => () => {}, destroy: vi.fn() }),
}));

import { button, open, reject, server, TERM } from "../masterData/testing";
import type { Detail, PlacedLesson, Timetable } from "./data";
import { type Option, type Placement, targetOf } from "./moving";
import { firstDate } from "./PublishDialog";
import { copyName } from "./TimetableScreen";

const lesson = (
  id: string,
  classId: string,
  subjectId: string,
  teacherId: string,
  day: number,
  part: object = {},
): PlacedLesson => ({
  sourceLessonId: `l${id}`,
  name: null,
  classIds: [classId],
  sections: [{ subjectId, roomId: null, teacherIds: [teacherId] }],
  blocks: [{ id, length: 1, day, period: 1, pinned: false, fixed: false, ...part }],
});
const NAMES = {
  classes: [
    { id: "c11", grade: 1, number: 1, homeRoomId: null },
    { id: "c21", grade: 2, number: 1, homeRoomId: null },
  ],
  subjects: [
    { id: "k", name: "국어", shortName: "국" },
    { id: "m", name: "수학", shortName: "수" },
  ],
  teachers: [
    { id: "kim", name: "김민수", label: null, active: true, accountId: null, subjectIds: [] },
    { id: "lee", name: "이서연", label: null, active: true, accountId: null, subjectIds: [] },
  ],
  rooms: [{ id: "lab", name: "과학실", type: "특별실" }],
};
const LIST = "/admin/terms/t1/timetables";
const TIMETABLE: Timetable = {
  id: "x",
  termId: "t1",
  name: "1차 초안",
  status: "DONE",
  minutes: 7,
  subjectSpread: "LOW",
  teacherBalance: "MEDIUM",
  periodVariety: "HIGH",
  hardPenalty: 0,
  createdAt: "2027-02-01T09:00:00+09:00",
  startedAt: null,
  effectiveFrom: null,
};
const option = (part: Partial<Option>): Option => ({
  slot: { day: 1, period: 1 },
  moves: [],
  problems: [],
  warnings: [],
  conflictingBlockIds: [],
  ...part,
});

/** 옮긴 자리를 기억하는 시간표 서버. */
function timetableServer(part: Partial<Detail> = {}, overrides = {}) {
  const sent: Placement[][] = [];
  const state: Detail = {
    timetable: TIMETABLE,
    lessons: [
      lesson("a", "c11", "k", "lee", 1),
      lesson("b", "c11", "m", "kim", 2),
      lesson("f", "c11", "m", "kim", 5, { fixed: true, pinned: true }),
    ],
    violations: [],
    warnings: [],
    ...part,
  };
  const swap = (day: number, partner: string) =>
    option({
      slot: { day, period: 1 },
      moves: [
        { blockId: "a", slot: { day, period: 1 } },
        { blockId: partner, slot: { day: 1, period: 1 } },
      ],
    });
  server(
    {
      "/admin/terms": [TERM as never],
      "/admin/terms/t1/classes": NAMES.classes,
      "/admin/subjects": NAMES.subjects,
      "/admin/teachers": NAMES.teachers,
      "/admin/rooms": NAMES.rooms,
    },
    {
      "GET /admin/terms/t1/schedule": () => ({
        periods: [{ startsAt: "09:00:00", endsAt: "09:50:00" }],
        grades: [1, 2].map((grade) => ({ grade, periodsByDay: [1, 1, 1, 1, 1] })),
      }),
      [`GET ${LIST}`]: () => [state.timetable],
      "GET /admin/timetables/x": () => ({ ...state }),
      "GET /admin/timetables/x/blocks/a/options": () => [
        swap(2, "b"),
        option({
          slot: { day: 3, period: 1 },
          moves: [{ blockId: "a", slot: { day: 3, period: 1 } }],
          problems: ["TEACHER_UNAVAILABLE"],
        }),
        option({
          slot: { day: 4, period: 1 },
          moves: [{ blockId: "a", slot: { day: 4, period: 1 } }],
        }),
      ],
      "PUT /admin/timetables/x/blocks": (body: { moves: Placement[] }) => {
        sent.push(body.moves);
        state.lessons = state.lessons.map((item) => ({
          ...item,
          blocks: item.blocks.map((block) => {
            const move = body.moves.find((other) => other.blockId === block.id);
            return move ? { ...block, ...move.slot, pinned: move.pinned } : block;
          }),
        }));
        return { ...state };
      },
      ...overrides,
    } as never,
  );
  return { sent, state };
}

const openTimetable = async () => {
  const { user } = open();
  await user.click(await screen.findByRole("button", { name: "시간표 편성" }));
  await user.click(await screen.findByRole("button", { name: "1차 초안" }));
  await screen.findByRole("region", { name: "1-1 시간표" });
  return user;
};
const cell = (name: RegExp) => screen.findByRole("button", { name });

beforeEach(() => localStorage.clear());
afterEach(cleanup);

test("수업을 골라 맞바꾸면 바로 저장하고, 되돌리면 두 수업이 제자리로 간다", async () => {
  const { sent } = timetableServer();
  const user = await openTimetable();
  expect((button("되돌리기") as HTMLButtonElement).disabled).toBe(true);

  await user.click(await cell(/^월요일 1교시 국어/));
  expect(await cell(/^수요일 1교시 빈 시간, 교사 불가 시간/)).toBeTruthy();
  expect(await cell(/^목요일 1교시 빈 시간, 옮기기/)).toBeTruthy();
  await user.click(await cell(/^화요일 1교시 수학.*맞바꾸기$/));

  expect(await cell(/^화요일 1교시 국어/)).toBeTruthy();
  expect(await cell(/^월요일 1교시 수학/)).toBeTruthy();
  expect(sent).toEqual([
    [
      { blockId: "a", slot: { day: 2, period: 1 }, pinned: false },
      { blockId: "b", slot: { day: 1, period: 1 }, pinned: false },
    ],
  ]);

  await user.click(button("되돌리기"));
  expect(await cell(/^월요일 1교시 국어/)).toBeTruthy();
  expect(sent[1]?.map((move) => move.slot?.day)).toEqual([1, 2]);
  await waitFor(() => expect((button("되돌리기") as HTMLButtonElement).disabled).toBe(true));
});

test("끌어서 놓고, Esc를 누르면 고른 수업을 놓아준다", async () => {
  const { sent } = timetableServer();
  const user = await openTimetable();
  const setDragImage = vi.fn();
  const dataTransfer = {
    setData: vi.fn(),
    setDragImage,
    effectAllowed: "",
    dropEffect: "move",
  };
  fireEvent.dragStart(await cell(/^월요일 1교시 국어/), { dataTransfer });
  expect(setDragImage.mock.calls[0]?.[0].textContent, "칸을 가리지 않게 이름만 끈다").toBe("국어");
  // 지금 놓으면 어떻게 되는지 미리 보여준다.
  // 고르기가 끝나 놓을 수 있는 자리가 표시된 뒤에 움직인다.
  fireEvent.dragOver(await cell(/^화요일 1교시 수학.*맞바꾸기$/), { dataTransfer });
  expect(await screen.findByText("화요일 1교시에 놓기")).toBeTruthy();
  expect(screen.getByText("이 자리로 옮겨져요").previousSibling?.textContent).toBe("수학");
  const target = await cell(/^목요일 1교시 빈 시간/);
  fireEvent.dragOver(target, { dataTransfer });
  expect(screen.getByText("목요일 1교시에 놓기")).toBeTruthy();
  expect(screen.queryByText("이 자리로 옮겨져요")).toBeNull();
  fireEvent.drop(target, { dataTransfer });
  expect(await cell(/^목요일 1교시 국어/)).toBeTruthy();
  expect(sent).toHaveLength(1);
  expect(screen.queryByText("목요일 1교시에 놓기")).toBeNull();

  await user.click(await cell(/^목요일 1교시 국어/));
  expect(await screen.findByRole("button", { name: "선택 취소" })).toBeTruthy();
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("button", { name: "선택 취소" })).toBeNull();
});

test("수업을 고정하고, 기초 자료에서 시간을 정한 수업은 옮기지 못한다", async () => {
  const { sent } = timetableServer();
  const user = await openTimetable();
  await user.click(await cell(/^월요일 1교시 국어/));
  await user.click(await screen.findByRole("button", { name: "여기에 고정" }));
  expect(await screen.findByRole("button", { name: "고정 풀기" })).toBeTruthy();
  expect(sent).toEqual([[{ blockId: "a", slot: { day: 1, period: 1 }, pinned: true }]]);

  await user.click(button("선택 취소"));
  await user.click(await cell(/^금요일 1교시 수학.*고정된 수업/));
  expect(await screen.findByText(/기초 자료에서 시간을 정한 수업이라/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "고정 풀기" })).toBeNull();
});

test("고정한 수업을 두고 다시 편성한다", async () => {
  let sent: unknown;
  timetableServer(
    {},
    {
      [`POST ${LIST}`]: (body: object) => {
        sent = body;
        return { ...TIMETABLE, ...body };
      },
    },
  );
  const user = await openTimetable();
  await user.click(button("다시 편성하기"));
  const dialog = within(await screen.findByRole("dialog"));
  expect(dialog.getByText(/고정한 수업 1개는 그대로 두고/)).toBeTruthy();
  await user.click(await dialog.findByRole("button", { name: "편성 시작하기" }));
  expect(await screen.findByRole("region", { name: "시간표 목록" })).toBeTruthy();
  expect(sent).toEqual({
    name: "2차 초안",
    minutes: 7,
    weights: { subjectSpread: "LOW", teacherBalance: "MEDIUM", periodVariety: "HIGH" },
    keepPinnedFrom: "x",
  });
});

test("적용 시작일을 정해 공개하면 고칠 수 없고 복사해서 고친다", async () => {
  const { state } = timetableServer(
    {},
    {
      "POST /admin/timetables/x/publication": (body: { effectiveFrom: string }) => {
        state.timetable = { ...TIMETABLE, ...body };
        return state.timetable;
      },
      "POST /admin/timetables/x/copy": (body: { name: string }) => ({
        ...TIMETABLE,
        id: "y",
        ...body,
      }),
      "GET /admin/timetables/y": () => ({
        ...state,
        timetable: { ...TIMETABLE, id: "y", name: "1차 초안 수정본" },
      }),
    },
  );
  const user = await openTimetable();
  await user.click(button("공개하기"));
  const dialog = within(await screen.findByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("적용 시작일"), { target: { value: "2027-08-01" } });
  expect(dialog.getByText("3월 2일부터 7월 20일 사이로 정해 주세요.")).toBeTruthy();
  fireEvent.change(dialog.getByLabelText("적용 시작일"), { target: { value: "2027-03-02" } });
  await user.click(dialog.getByRole("button", { name: "공개하기" }));

  expect(await screen.findByText("3월 2일부터 공개")).toBeTruthy();
  expect(await screen.findByRole("article", { name: /^월요일 1교시 국어/ })).toBeTruthy();
  for (const name of ["되돌리기", "삭제", "다시 편성하기"]) {
    expect(screen.queryByRole("button", { name })).toBeNull();
  }
  await user.click(button("복사해서 고치기"));
  expect(await screen.findByRole("heading", { name: "1차 초안 수정본" })).toBeTruthy();
});

test("공개하면 취소되는 보강과 교체를 보여주고, 다시 눌러야 공개한다", async () => {
  const sent: unknown[] = [];
  const side = (name: string, date: string) => ({
    teacher: { id: name, name },
    blockId: "b",
    date,
    period: 1,
    length: 1,
    classes: ["1-1"],
    lesson: "과학",
  });
  const issues = [
    {
      substitution: {
        ...side("이서연", "2027-03-08"),
        id: "s1",
        lesson: "국어",
        substitute: { id: "k", name: "김민수" },
        reason: null,
      },
      swap: null,
    },
    {
      substitution: null,
      swap: {
        id: "w1",
        requester: side("박지훈", "2027-03-09"),
        peer: side("최유진", "2027-03-10"),
      },
    },
  ];
  const { state } = timetableServer(
    {},
    {
      "POST /admin/timetables/x/publication": (body: {
        effectiveFrom: string;
        cancelChanges: boolean;
      }) => {
        sent.push(body);
        if (!body.cancelChanges) return reject("CHANGES_WILL_BE_CANCELLED", { issues })();
        state.timetable = { ...TIMETABLE, effectiveFrom: body.effectiveFrom };
        return state.timetable;
      },
    },
  );
  const user = await openTimetable();
  await user.click(button("공개하기"));
  const dialog = within(await screen.findByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("적용 시작일"), { target: { value: "2027-03-02" } });
  await user.click(dialog.getByRole("button", { name: "공개하기" }));
  expect(await dialog.findByText("보강과 교체 2건이 함께 취소돼요.")).toBeTruthy();
  expect(dialog.getByText(/3월 8일 월 1교시 1-1 국어 \(이서연 → 김민수\)/)).toBeTruthy();
  expect(dialog.getByText(/박지훈\) ↔ 3월 10일 수 1교시 과학 \(최유진\)/)).toBeTruthy();

  // 날짜를 바꾸면 취소될 내용이 달라지므로 다시 확인한다.
  fireEvent.change(dialog.getByLabelText("적용 시작일"), { target: { value: "2027-03-03" } });
  await user.click(dialog.getByRole("button", { name: "공개하기" }));
  await user.click(await dialog.findByRole("button", { name: "취소하고 공개하기" }));
  expect(await screen.findByText("3월 3일부터 공개")).toBeTruthy();
  expect(sent).toEqual([
    { effectiveFrom: "2027-03-02", cancelChanges: false },
    { effectiveFrom: "2027-03-03", cancelChanges: false },
    { effectiveFrom: "2027-03-03", cancelChanges: true },
  ]);
});

test("꼭 고칠 곳이 있으면 공개할 수 없다", async () => {
  timetableServer({
    violations: [
      {
        type: "UNPLACED",
        slot: null,
        lessonIds: ["la"],
        blockIds: ["a"],
        classId: null,
        teacherId: null,
        roomId: null,
        actual: null,
        limit: null,
      },
    ],
  });
  await openTimetable();
  expect(await screen.findByText("1-1 국어 수업을 놓지 못했어요.")).toBeTruthy();
  expect((button("공개하기") as HTMLButtonElement).disabled).toBe(true);
});

test("칸에 놓지 못하는 이유를 짧게 알려준다", () => {
  const lessons = [
    lesson("a", "c11", "k", "lee", 1),
    lesson("b", "c21", "k", "lee", 2),
    lesson("p", "c11", "m", "kim", 3, { pinned: true }),
    lesson("d", "c11", "m", "kim", 4, { length: 2 }),
  ];
  const note = (part: Partial<Option>) =>
    targetOf(
      option({ moves: [{ blockId: "a", slot: { day: 2, period: 1 } }], ...part }),
      lessons,
      NAMES,
    ).note;
  expect(note({ problems: ["TEACHER_OVERLAP"], conflictingBlockIds: ["b"] })).toBe(
    "이서연 2-1 수업",
  );
  expect(note({ problems: ["CLASS_OVERLAP"], conflictingBlockIds: ["p"] })).toBe("고정된 수업");
  expect(note({ problems: ["CLASS_OVERLAP"], conflictingBlockIds: ["d"] })).toBe(
    "수업 길이가 달라요",
  );
  expect(note({ problems: ["TEACHER_DAILY_LIMIT"] })).toBe("하루 수업이 많아요");
  expect(note({ warnings: ["SUBJECT_REPEATED_IN_DAY"] })).toBe("같은 날 두 번");
  expect(note({})).toBe("옮기기");
});

test("복사한 이름과 처음 적용할 날을 정한다", () => {
  expect(copyName("1차 초안", [])).toBe("1차 초안 수정본");
  expect(copyName("1차 초안 수정본", ["1차 초안 수정본"])).toBe("1차 초안 수정본 2");
  expect(copyName("가".repeat(50), []).length).toBeLessThanOrEqual(50);
  expect(firstDate(TERM, "2027-02-01")).toBe("2027-03-02");
  expect(firstDate(TERM, "2027-04-05")).toBe("2027-04-05");
});
