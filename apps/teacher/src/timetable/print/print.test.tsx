import { cleanup, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ onCloseRequested: async () => () => {}, destroy: vi.fn() }),
}));

import { button, open, server, TERM } from "../../masterData/testing";
import type { PlacedLesson, Timetable } from "../data";
import { classSheets, shortTeacher, teacherSheets, weekSheets } from "./sheets";

const NAMES = {
  classes: [
    { id: "c11", grade: 1, number: 1, homeRoomId: "r11" },
    { id: "c12", grade: 1, number: 2, homeRoomId: null },
  ],
  subjects: [
    { id: "k", name: "국어", shortName: "국" },
    { id: "m", name: "수학", shortName: "수" },
  ],
  teachers: [
    { id: "kim", name: "김민수", label: null, active: true, accountId: null, subjectIds: [] },
    { id: "lee", name: "이서연", label: null, active: true, accountId: null, subjectIds: [] },
  ],
  rooms: [{ id: "r11", name: "1-1 교실", type: "일반 교실" }],
};
const block = (id: string, day: number | null, period: number | null, length = 1) => ({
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
    sections: [{ subjectId: "k", roomId: "r11", teacherIds: ["lee"] }],
    blocks: [block("b1", 1, 1, 2), block("b2", null, null)],
  },
  {
    sourceLessonId: "l2",
    name: "선택 A",
    classIds: ["c11", "c12"],
    sections: [
      { subjectId: "k", roomId: null, teacherIds: ["lee"] },
      { subjectId: "m", roomId: null, teacherIds: ["kim"] },
    ],
    blocks: [block("b3", 2, 3)],
  },
];
const SCHEDULE = {
  periods: ["09:00:00", "10:00:00", "11:00:00"].map((startsAt) => ({ startsAt, endsAt: startsAt })),
  grades: [{ grade: 1, periodsByDay: [3, 3, 2, 3, 3] }],
};
const TIMETABLE: Timetable = {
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
};

const openPrint = async (part: Partial<Timetable> = {}) => {
  const timetable = { ...TIMETABLE, ...part };
  server(
    {
      "/admin/terms": [TERM as never],
      "/admin/terms/t1/classes": NAMES.classes,
      "/admin/subjects": NAMES.subjects,
      "/admin/teachers": NAMES.teachers,
      "/admin/rooms": NAMES.rooms,
      "/admin/terms/t1/timetables": [timetable as never],
    },
    {
      "GET /admin/terms/t1/schedule": () => SCHEDULE,
      "GET /admin/timetables/x": () => ({
        timetable,
        lessons: LESSONS,
        violations: [],
        warnings: [],
      }),
    },
  );
  const { user } = open();
  await user.click(await screen.findByRole("button", { name: "시간표 편성" }));
  await user.click(await screen.findByRole("button", { name: "1차 초안" }));
  await user.click(await screen.findByRole("button", { name: "인쇄" }));
  return { user, preview: within(await screen.findByRole("region", { name: "미리 보기" })) };
};

beforeEach(() => localStorage.clear());
afterEach(cleanup);

test("보던 시간표 하나를 미리 보고, 다른 학급을 더 골라 인쇄한다", async () => {
  const print = vi.spyOn(window, "print").mockImplementation(() => {});
  const { user, preview } = await openPrint();
  expect(preview.getAllByRole("article")).toHaveLength(1);
  expect(preview.getByRole("heading", { name: "1학년 1반 시간표" })).toBeTruthy();
  expect(preview.getByText(/시험고 2027학년도 1학기/).textContent).toContain("초안 (1차 초안)");

  await user.click(screen.getByRole("checkbox", { name: "1학년 전체" }));
  expect(preview.getAllByRole("article")).toHaveLength(2);

  const title = document.title;
  await user.click(button("2장 인쇄하기"));
  expect(print).toHaveBeenCalledOnce();
  expect(document.title, "PDF로 저장할 때 파일 이름이 된다").toBe("1차 초안 학급별");
  window.dispatchEvent(new Event("afterprint"));
  expect(document.title).toBe(title);

  await user.click(button("1차 초안 시간표로 돌아가기"));
  expect(await screen.findByRole("region", { name: "1-1 시간표" })).toBeTruthy();
});

test("교사 이름을 빼고, 하나도 고르지 않으면 인쇄할 수 없다", async () => {
  const { user, preview } = await openPrint({ effectiveFrom: "2027-03-02" });
  expect(preview.getByText("3월 2일부터 적용")).toBeTruthy();
  expect(preview.getByText("이서연")).toBeTruthy();
  await user.click(screen.getByRole("checkbox", { name: "교사 이름 넣기" }));
  expect(preview.queryByText("이서연")).toBeNull();

  await user.click(screen.getByRole("checkbox", { name: "1-1" }));
  expect(preview.getByText("인쇄할 시간표를 골라 주세요.")).toBeTruthy();
  expect((button("인쇄하기") as HTMLButtonElement).disabled).toBe(true);
});

test("이어지는 수업은 칸을 합치고 이동수업은 과목을 적는다", () => {
  const [sheet] = weekSheets(LESSONS, "class", ["c11"], NAMES, SCHEDULE, true);
  expect(sheet?.rows.map((row) => row.startsAt)).toEqual(["09:00", "10:00", "11:00"]);
  expect(sheet?.rows[0]?.days[0]).toEqual({
    span: 2,
    lessons: [{ title: "국어", lines: ["이서연", "1-1 교실"] }],
  });
  expect(sheet?.rows[1]?.days[0], "앞 교시에서 이어진 칸").toBeNull();
  expect(sheet?.rows[2]?.days[1]?.lessons).toEqual([{ title: "선택 A", lines: ["국어, 수학"] }]);

  const teacher = weekSheets(LESSONS, "teacher", ["lee"], NAMES, SCHEDULE, true)[0];
  expect(teacher?.title).toBe("이서연 선생님 시간표");
  expect(teacher?.rows[2]?.days[1]?.lessons).toEqual([{ title: "국어", lines: ["1-1, 1-2"] }]);
  const room = weekSheets(LESSONS, "room", ["r11"], NAMES, SCHEDULE, false)[0];
  expect(room?.rows[0]?.days[0]?.lessons).toEqual([{ title: "국어", lines: ["1-1"] }]);
});

test("전체 교사 표는 약칭과 학급을 적고 종이에 맞게 나눈다", () => {
  const [sheet, ...others] = teacherSheets(LESSONS, NAMES, SCHEDULE, "A4");
  expect(others).toEqual([]);
  const lee = sheet?.rows.find((row) => row.teacher === "이서연");
  expect(lee?.hours).toBe(3);
  expect(lee?.cells.slice(0, 6)).toEqual([
    ["국", "1-1"],
    ["국", "1-1"],
    [],
    [],
    [],
    ["국", "1-1+"],
  ]);

  const teachers = Array.from({ length: 45 }, (_, index) => ({
    ...(NAMES.teachers[0] as (typeof NAMES.teachers)[number]),
    id: `t${index}`,
  }));
  const lessons = teachers.map((teacher) => ({
    ...(LESSONS[0] as PlacedLesson),
    sections: [{ subjectId: "k", roomId: null, teacherIds: [teacher.id] }],
  }));
  const pagesOn = (paper: "A4" | "A3") =>
    teacherSheets(lessons, { ...NAMES, teachers }, SCHEDULE, paper).map((item) => item.page);
  expect(pagesOn("A4")).toEqual(["1 / 3", "2 / 3", "3 / 3"]);
  expect(pagesOn("A3")).toEqual(["1 / 2", "2 / 2"]);
});

test("전체 학급 표는 학년별로 묶고 과목 약칭과 교사 두 글자를 적는다", () => {
  const [sheet] = classSheets(LESSONS, NAMES, SCHEDULE, "A4", true, 2027);
  expect(sheet?.title).toBe("전체 시간표(2027)");
  expect(sheet?.days, "수요일은 2교시까지만 칸을 만든다").toEqual([3, 3, 2, 3, 3]);
  expect(sheet?.grades.map(({ grade, rows }) => [grade, rows.length])).toEqual([[1, 2]]);
  const cells = sheet?.grades[0]?.rows[0]?.cells;
  expect(cells).toHaveLength(14);
  expect(cells?.slice(0, 2)).toEqual([
    { lines: ["국", "이서"], wrap: false },
    { lines: ["국", "이서"], wrap: false },
  ]);
  expect(cells?.[5]).toEqual({ lines: ["선택 A"], wrap: true });
  const plain = classSheets(LESSONS, NAMES, SCHEDULE, "A4", false, 2027)[0];
  expect(plain?.grades[0]?.rows[0]?.cells[0]?.lines).toEqual(["국"]);

  expect(shortTeacher("이서연", ["이서연", "김민수"])).toBe("이서");
  expect(shortTeacher("이서연", ["이서연", "이서준"]), "첫 글자와 끝 글자").toBe("이연");
  expect(shortTeacher("이서연", ["이서연", "이서준", "이지연"])).toBe("이서연");
});

test("전체 학급 표는 한 학년이 두 장으로 갈라지지 않게 나눈다", () => {
  const classes = [1, 2, 3].flatMap((grade) =>
    Array.from({ length: 10 }, (_, index) => ({
      id: `${grade}-${index}`,
      grade,
      number: index + 1,
      homeRoomId: null,
    })),
  );
  const pages = (paper: "A4" | "A3") =>
    classSheets([], { ...NAMES, classes }, SCHEDULE, paper, true, 2027).map((sheet) =>
      sheet.grades.map((item) => item.grade),
    );
  expect(pages("A4")).toEqual([[1, 2], [3]]);
  expect(pages("A3")).toEqual([[1, 2, 3]]);
});

test("전체 학급을 한 장에 인쇄한다", async () => {
  const { user, preview } = await openPrint();
  const trigger = screen.getByRole("combobox", { name: "인쇄할 시간표" });
  await user.click(trigger);
  const options = document.getElementById(trigger.getAttribute("aria-controls") ?? "");
  await user.click(
    within(options as HTMLElement).getByRole("option", { name: "전체 학급 한눈에 보기" }),
  );
  expect(preview.getByRole("heading", { name: "전체 시간표(2027)" })).toBeTruthy();
  expect(preview.getAllByText("이서")).toHaveLength(2);
  await user.click(screen.getByRole("checkbox", { name: "교사 이름 넣기" }));
  expect(preview.queryByText("이서")).toBeNull();
  expect(button("1장 인쇄하기")).toBeTruthy();
});
