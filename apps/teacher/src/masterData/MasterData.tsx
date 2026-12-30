import { ChipTabs } from "@seed-design/react";
import { useState } from "react";
import { Notice } from "../components/Notice";
import { Picker } from "../components/SelectField";
import { useGuard } from "../components/UnsavedGuard";
import { useMe } from "../session";
import { pickTerm, termName, useRooms, useSubjects, useTeachers, useTerms } from "./data";
import styles from "./MasterData.module.css";
import { Rooms } from "./Rooms";
import { Subjects } from "./Subjects";
import { Teachers } from "./Teachers";
import { Terms } from "./Terms";

type Kind = "terms" | "subjects" | "rooms" | "teachers";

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
  const counts = {
    terms: terms.data?.length,
    subjects: useSubjects().data?.length,
    rooms: useRooms().data?.length,
    teachers: useTeachers().data?.length,
  };

  const term = pickTerm(terms.data ?? [], lastTerm, today());
  // 학기가 없으면 학기부터 만들게 한다. 첫 학기를 추가한 뒤에도 그 화면에 머물도록 처음 한 번만 정한다.
  if (!first && terms.data) setFirst(terms.data.length === 0 ? "terms" : "subjects");
  const kind = picked ?? first ?? "subjects";

  const changeTerm = (id: string) =>
    leave(() => {
      localStorage.setItem(storageKey, id);
      setLastTerm(id);
    });

  const tabs: [Kind, string][] = [
    ["terms", "학기"],
    ["subjects", "과목"],
    ["rooms", "교실"],
    ["teachers", "교사"],
  ];

  return (
    <>
      <header className={styles.header}>
        <div className={styles.title}>
          <h1 className="screenTitle">기초 자료</h1>
          {term && terms.data && (
            <div className={styles.term}>
              <Picker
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
      </div>
    </>
  );
}
