import { ChipTabs } from "@seed-design/react";
import { useState } from "react";
import { Notice } from "../components/Notice";
import { Picker } from "../components/SelectField";
import { useGuard } from "../components/UnsavedGuard";
import { useMe } from "../session";
import { CheckScreen } from "./CheckScreen";
import { Classes } from "./Classes";
import {
  isMoving,
  pickTerm,
  termName,
  useCheck,
  useClasses,
  useLessons,
  useRooms,
  useSubjects,
  useTeachers,
  useTerms,
} from "./data";
import { ExcelButtons } from "./ExcelButtons";
import { Lessons } from "./Lessons";
import styles from "./MasterData.module.css";
import { MovingLessons } from "./MovingLessons";
import { Rooms } from "./Rooms";
import { ScheduleScreen } from "./ScheduleScreen";
import { Subjects } from "./Subjects";
import { Teachers } from "./Teachers";
import { Terms } from "./Terms";

type Kind =
  | "terms"
  | "schedule"
  | "subjects"
  | "rooms"
  | "teachers"
  | "classes"
  | "lessons"
  | "moving"
  | "check";

/** 오늘 날짜를 학기 날짜와 비교할 수 있는 2027-03-02 형식으로 적는다. */
const today = () => new Date().toLocaleDateString("sv-SE");

export function MasterData() {
  const me = useMe();
  const storageKey = `term:${me.school.id}`;
  const [lastTerm, setLastTerm] = useState(() => localStorage.getItem(storageKey));
  const [picked, setPicked] = useState<Kind>();
  const [first, setFirst] = useState<Kind>();
  const { leave } = useGuard();
  const terms = useTerms();
  const term = pickTerm(terms.data ?? [], lastTerm, today());
  const lessons = useLessons(term?.id).data;
  const check = useCheck(term?.id).data;
  const counts: Partial<Record<Kind, number>> = {
    terms: terms.data?.length,
    subjects: useSubjects().data?.length,
    rooms: useRooms().data?.length,
    teachers: useTeachers().data?.length,
    classes: useClasses(term?.id).data?.length,
    lessons: lessons?.filter((lesson) => !isMoving(lesson)).length,
    moving: lessons?.filter(isMoving).length,
    check: check && check.errors.length + check.warnings.length,
  };

  // 학기가 없으면 학기부터 만들게 한다. 첫 학기를 추가한 뒤에도 그 화면에 머물도록 처음 한 번만 정한다.
  if (!first && terms.data) setFirst(terms.data.length === 0 ? "terms" : "subjects");
  const kind = picked ?? first ?? "subjects";

  const changeTerm = (id: string) =>
    leave(() => {
      localStorage.setItem(storageKey, id);
      setLastTerm(id);
    });

  // 자료를 넣는 순서대로 놓는다. 학기에 딸린 자료는 학기가 있어야 보인다.
  const tabs: [Kind, string][] = [
    ["terms", "학기"],
    ...(term ? [["schedule", "일과"] as [Kind, string]] : []),
    ["subjects", "과목"],
    ["rooms", "교실"],
    ["teachers", "교사"],
    ...(term
      ? ([
          ["classes", "학급"],
          ["lessons", "수업"],
          ["moving", "이동수업"],
          ["check", "편성 전 확인"],
        ] as [Kind, string][])
      : []),
  ];

  return (
    <>
      <header className={styles.header}>
        <div className={styles.title}>
          <h1 className="screenTitle">기초 자료</h1>
          {term && terms.data && (
            <div className={styles.term}>
              <ExcelButtons key={term.id} termId={term.id} termName={termName(term)} />
              <Picker
                size="medium"
                aria-label="학기 바꾸기"
                value={term.id}
                options={terms.data.map((item) => ({ value: item.id, label: termName(item) }))}
                onValueChange={changeTerm}
              />
            </div>
          )}
        </div>
        <ChipTabs.Root
          value={kind}
          onValueChange={(next) => leave(() => setPicked(next as Kind))}
          variant="neutralSolid"
          size="large"
          className={styles.tabs}
        >
          <ChipTabs.List aria-label="기초 자료 종류">
            {tabs.map(([value, label]) => (
              <ChipTabs.Trigger key={value} value={value}>
                {label} {counts[value]}
              </ChipTabs.Trigger>
            ))}
          </ChipTabs.List>
        </ChipTabs.Root>
      </header>
      <div className={styles.content}>
        {terms.data?.length === 0 && kind !== "terms" && (
          <Notice tone="warning">학기를 추가해야 일과, 학급, 수업을 정할 수 있어요.</Notice>
        )}
        {kind === "terms" && <Terms />}
        {kind === "subjects" && <Subjects />}
        {kind === "rooms" && <Rooms />}
        {kind === "teachers" && (!terms.isPending || terms.error) && (
          <Teachers key={term?.id} termId={term?.id} />
        )}
        {term && kind === "schedule" && <ScheduleScreen key={term.id} termId={term.id} />}
        {term && kind === "classes" && <Classes key={term.id} termId={term.id} />}
        {term && kind === "lessons" && <Lessons key={term.id} termId={term.id} />}
        {term && kind === "moving" && <MovingLessons key={term.id} termId={term.id} />}
        {term && kind === "check" && <CheckScreen termId={term.id} />}
      </div>
    </>
  );
}
