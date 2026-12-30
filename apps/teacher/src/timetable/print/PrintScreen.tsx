import { ActionButton, Checkbox, Chip } from "@seed-design/react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckField } from "../../components/CheckField";
import { SelectField } from "../../components/SelectField";
import { type Term, termName, useSchedule } from "../../masterData/data";
import type { Names } from "../../masterData/issues";
import { ClassChips } from "../../masterData/LessonFields";
import chips from "../../masterData/LessonFields.module.css";
import master from "../../masterData/MasterData.module.css";
import shared from "../../masterData/RecordScreen.module.css";
import { useMe } from "../../session";
import { type Detail, shortDate } from "../data";
import { targetsOf } from "../grid";
import type { Shown } from "../TimetableScreen";
import screen from "../TimetableScreen.module.css";
import styles from "./PrintScreen.module.css";
import { SheetView } from "./SheetView";
import {
  classSheets,
  type Kind,
  PAPERS,
  type Paper,
  type Sheet,
  teacherSheets,
  weekSheets,
} from "./sheets";

const KINDS: Record<Kind, string> = {
  class: "학급별",
  teacher: "교사별",
  room: "교실별",
  allClasses: "전체 학급 한눈에 보기",
  allTeachers: "전체 교사 한눈에 보기",
};
const PX_PER_MM = 96 / 25.4;

/** 인쇄할 시간표를 고르고 미리 본 뒤 인쇄한다. */
export function PrintScreen(props: {
  detail: Detail;
  term: Term;
  names: Omit<Names, "lessons">;
  shown: Shown;
  onBack: () => void;
}) {
  const { term, names, shown } = props;
  const { timetable, lessons } = props.detail;
  const { school } = useMe();
  const schedule = useSchedule(term.id).data;
  const [kind, setKind] = useState<Kind>(shown.view);
  const [ids, setIds] = useState<string[]>(() => {
    const first = shown.picked ?? targetsOf(lessons, shown.view, names)[0]?.value;
    return first ? [first] : [];
  });
  const [allPaper, setAllPaper] = useState<Paper>("A4");
  const [withTeacher, setWithTeacher] = useState(true);

  const single = kind === "class" || kind === "teacher" || kind === "room";
  const paper = single ? "A4" : allPaper;
  const targets = single ? targetsOf(lessons, kind, names) : [];
  const sheetsOf = (): Sheet[] => {
    if (!schedule) return [];
    if (kind === "allTeachers") return teacherSheets(lessons, names, schedule, paper);
    if (kind === "allClasses") {
      return classSheets(lessons, names, schedule, paper, withTeacher, term.schoolYear);
    }
    return weekSheets(lessons, kind, ids, names, schedule, withTeacher);
  };
  const sheets = sheetsOf();
  const pages = sheets.map((sheet, index) => (
    <SheetView
      // biome-ignore lint/suspicious/noArrayIndexKey: 종이는 순서가 곧 이름이다.
      key={index}
      sheet={sheet}
      paper={paper}
      source={`${school.name} ${termName(term)}`}
      status={
        timetable.effectiveFrom
          ? `${shortDate(timetable.effectiveFrom)}부터 적용`
          : `초안 (${timetable.name})`
      }
    />
  ));

  const print = () => {
    // PDF로 저장할 때 파일 이름이 된다.
    const title = document.title;
    document.title = `${timetable.name} ${KINDS[kind]}`;
    window.addEventListener("afterprint", () => (document.title = title), { once: true });
    window.print();
  };

  return (
    <>
      <header className={master.header}>
        <div className={master.title}>
          <div className={screen.name}>
            <button type="button" className={`t4Regular ${screen.back}`} onClick={props.onBack}>
              {timetable.name} 시간표로 돌아가기
            </button>
            <h1 className="screenTitle">인쇄</h1>
          </div>
        </div>
      </header>
      <div className={master.content}>
        <div className={shared.layout}>
          <Preview paper={paper}>
            {pages.length > 0 ? (
              pages
            ) : (
              <p className={`t5Regular ${shared.empty}`}>인쇄할 시간표를 골라 주세요.</p>
            )}
          </Preview>
          <section className={shared.card} aria-label="인쇄 설정">
            <h2 className="t6Bold">인쇄 설정</h2>
            <div className={shared.form}>
              <SelectField
                label="인쇄할 시간표"
                value={kind}
                options={Object.entries(KINDS).map(([value, label]) => ({ value, label }))}
                onValueChange={(next) => {
                  setKind(next as Kind);
                  // 종류를 바꾸면 모두 고른 채로 시작한다.
                  setIds(
                    next === "class" || next === "teacher" || next === "room"
                      ? targetsOf(lessons, next, names).map((target) => target.value)
                      : [],
                  );
                }}
              />
              {kind === "class" && (
                <ClassChips termId={term.id} value={ids} onValueChange={setIds} />
              )}
              {(kind === "teacher" || kind === "room") && (
                <TargetChips
                  label={kind === "teacher" ? "교사" : "교실"}
                  targets={targets}
                  value={ids}
                  onValueChange={setIds}
                />
              )}
              {!single && (
                <SelectField
                  label="용지"
                  value={allPaper}
                  options={[
                    { value: "A4", label: "A4 가로" },
                    { value: "A3", label: "A3 가로" },
                  ]}
                  onValueChange={(next) => setAllPaper(next as Paper)}
                />
              )}
              {(kind === "class" || kind === "room" || kind === "allClasses") && (
                <CheckField
                  label="교사 이름 넣기"
                  checked={withTeacher}
                  onCheckedChange={setWithTeacher}
                />
              )}
              <p className="t3Regular muted">
                {single && "A4 가로 한 장에 하나씩 인쇄해요. "}
                PDF로 저장하려면 인쇄 창에서 프린터를 PDF로 바꿔 주세요.
              </p>
              <div className={shared.actions}>
                <ActionButton
                  type="button"
                  variant="brandSolid"
                  size="medium"
                  disabled={sheets.length === 0}
                  onClick={print}
                >
                  {sheets.length > 0 ? `${sheets.length}장 인쇄하기` : "인쇄하기"}
                </ActionButton>
              </div>
            </div>
          </section>
        </div>
      </div>
      {createPortal(
        <div data-print="" className={styles.paper} aria-hidden="true">
          <style>{`@page { size: ${PAPERS[paper].width}mm ${PAPERS[paper].height}mm; margin: 0; }`}</style>
          {pages}
        </div>,
        document.body,
      )}
    </>
  );
}

/** 종이를 화면 너비에 맞게 줄여서 보여준다. */
function Preview({ paper, children }: { paper: Paper; children: React.ReactNode }) {
  const area = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = area.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const zoom = width > 0 ? width / (PAPERS[paper].width * PX_PER_MM) : 1;
  return (
    <section ref={area} className={styles.preview} aria-label="미리 보기">
      <div className={styles.pages} style={{ zoom }}>
        {children}
      </div>
    </section>
  );
}

function TargetChips(props: {
  label: string;
  targets: { value: string; label: string }[];
  value: string[];
  onValueChange: (ids: string[]) => void;
}) {
  const { targets, value, onValueChange } = props;
  const all = targets.length > 0 && targets.every((target) => value.includes(target.value));
  const toggle = (id: string) =>
    onValueChange(value.includes(id) ? value.filter((other) => other !== id) : [...value, id]);
  return (
    <fieldset className={chips.group}>
      <legend className="t5Medium">{props.label}</legend>
      <div className={`${chips.chips} ${styles.targets}`}>
        <Chip.Toggle
          size="small"
          variant="solid"
          checked={all}
          onCheckedChange={() => onValueChange(all ? [] : targets.map((target) => target.value))}
        >
          <Checkbox.HiddenInput />
          <Chip.Label>모두</Chip.Label>
        </Chip.Toggle>
        {targets.map((target) => (
          <Chip.Toggle
            key={target.value}
            size="small"
            variant="outlineStrong"
            checked={value.includes(target.value)}
            onCheckedChange={() => toggle(target.value)}
          >
            <Checkbox.HiddenInput />
            <Chip.Label>{target.label}</Chip.Label>
          </Chip.Toggle>
        ))}
      </div>
    </fieldset>
  );
}
