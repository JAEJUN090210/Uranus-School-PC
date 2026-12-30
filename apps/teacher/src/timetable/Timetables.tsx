import { useState } from "react";
import styles from "../masterData/MasterData.module.css";
import shared from "../masterData/RecordScreen.module.css";
import { TermPicker } from "../masterData/TermPicker";
import { useCurrentTerm } from "../masterData/term";
import { TimetableList } from "./TimetableList";
import { TimetableScreen } from "./TimetableScreen";

/** 시간표 편성 메뉴. 목록에서 고르면 그 시간표를 연다. onFix는 기초 자료의 고칠 곳을 연다. */
export function Timetables({ onFix }: { onFix: () => void }) {
  const { terms, term } = useCurrentTerm();
  const [opened, setOpened] = useState<string>();

  if (term && opened) {
    return (
      <TimetableScreen
        key={opened}
        id={opened}
        term={term}
        onBack={() => setOpened(undefined)}
        onOpen={setOpened}
        onFix={onFix}
      />
    );
  }
  return (
    <>
      <header className={styles.header}>
        <div className={styles.title}>
          <h1 className="screenTitle">시간표 편성</h1>
          <div className={styles.term}>
            <TermPicker />
          </div>
        </div>
      </header>
      <div className={styles.content}>
        {term && <TimetableList key={term.id} termId={term.id} onOpen={setOpened} onFix={onFix} />}
        {terms.data?.length === 0 && (
          <section className={shared.card}>
            <p className={`t5Regular ${shared.empty}`}>
              기초 자료에서 학기를 추가하면 시간표를 만들 수 있어요.
            </p>
          </section>
        )}
      </div>
    </>
  );
}
