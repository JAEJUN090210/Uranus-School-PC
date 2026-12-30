import type { ReactNode } from "react";
import { DAYS } from "../../masterData/slots";
import styles from "./SheetView.module.css";
import {
  type ClassesSheet,
  PAPERS,
  type Paper,
  type Sheet,
  type TeachersSheet,
  type WeekSheet,
} from "./sheets";

/** 종이 한 장. 미리 보기와 인쇄가 같은 모양을 쓴다. */
export function SheetView(props: {
  sheet: Sheet;
  paper: Paper;
  /** 학교와 학기. */
  source: string;
  /** 초안인지, 언제부터 적용하는지. */
  status: string;
}) {
  const { sheet, paper, source, status } = props;
  const { width, height } = PAPERS[paper];
  return (
    <article
      className={styles.sheet}
      style={{ width: `${width}mm`, height: `${height}mm` }}
      aria-label={sheet.title}
    >
      <header className={styles.header} data-center={sheet.type === "allClasses" ? "" : undefined}>
        <h2>{sheet.title}</h2>
        <p>
          {source} · <strong>{status}</strong>
          {sheet.type !== "week" && sheet.page && ` · ${sheet.page}`}
        </p>
      </header>
      {sheet.type === "week" && <Week sheet={sheet} bodyHeight={height - 44} />}
      {sheet.type === "allTeachers" && <AllTeachers sheet={sheet} paper={paper} />}
      {sheet.type === "allClasses" && (
        <AllClasses sheet={sheet} paper={paper} bodyHeight={height - 46} />
      )}
    </article>
  );
}

function Week({ sheet, bodyHeight }: { sheet: WeekSheet; bodyHeight: number }) {
  return (
    <table className={styles.week}>
      <thead>
        <tr>
          <th scope="col">교시</th>
          {DAYS.map((day) => (
            <th key={day} scope="col">
              {day}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {sheet.rows.map((row) => (
          <tr key={row.period} style={{ height: `${bodyHeight / sheet.rows.length}mm` }}>
            <th scope="row">
              {row.period}
              <small>{row.startsAt}</small>
            </th>
            {row.days.map(
              (cell, day) =>
                cell && (
                  <td key={DAYS[day]} rowSpan={cell.span}>
                    {cell.lessons.map((lesson, index) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: 한 칸에 겹친 수업은 순서가 바뀌지 않는다.
                      <div key={index} className={styles.lesson}>
                        <strong>{lesson.title}</strong>
                        {lesson.lines.map((line) => (
                          <span key={line}>{line}</span>
                        ))}
                      </div>
                    ))}
                  </td>
                ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** 요일마다 교시 수가 달라도 되는 두 줄짜리 머리글. */
function DayHeader(props: { days: number[]; before: ReactNode; after?: ReactNode }) {
  return (
    <thead>
      <tr>
        {props.before}
        {props.days.map((periods, day) => (
          <th key={DAYS[day]} scope="colgroup" colSpan={periods} className={styles.first}>
            {DAYS[day]}
          </th>
        ))}
        {props.after}
      </tr>
      <tr>
        {props.days.flatMap((periods, day) =>
          Array.from({ length: periods }, (_, index) => index + 1).map((period) => (
            <th
              key={`${DAYS[day]}${period}`}
              scope="col"
              aria-label={`${DAYS[day]} ${period}교시`}
              className={period === 1 ? styles.first : undefined}
            >
              {period}
            </th>
          )),
        )}
      </tr>
    </thead>
  );
}

/** 각 요일의 1교시가 몇 번째 칸인지. */
const firstsOf = (days: number[]) => {
  let position = 0;
  return new Set(
    days.map((periods) => {
      const first = position;
      position += periods;
      return first;
    }),
  );
};

function Lines({ lines }: { lines: string[] }) {
  return lines.map((line, index) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: 한 칸의 줄은 순서가 바뀌지 않는다.
    <span key={index}>{line}</span>
  ));
}

function AllTeachers({ sheet, paper }: { sheet: TeachersSheet; paper: Paper }) {
  const firsts = firstsOf(sheet.days);
  return (
    <>
      <table className={styles.all} data-paper={paper}>
        <DayHeader
          days={sheet.days}
          before={
            <th scope="col" rowSpan={2} className={styles.teacher}>
              교사
            </th>
          }
          after={
            <th scope="col" rowSpan={2} className={`${styles.hours} ${styles.first}`}>
              시수
            </th>
          }
        />
        <tbody>
          {sheet.rows.map((row) => (
            <tr key={row.teacher}>
              <th scope="row">{row.teacher}</th>
              {row.cells.map((lines, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: 칸의 순서가 요일과 교시이다.
                <td key={index} className={firsts.has(index) ? styles.first : undefined}>
                  <Lines lines={lines} />
                </td>
              ))}
              <td className={styles.first}>{row.hours}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.note}>+는 여러 학급이 함께 듣는 이동수업이에요.</p>
    </>
  );
}

/** 학급 수에 맞춰 줄 높이를 늘려 종이를 채운다. 학급이 적으면 너무 벌어지지 않게 한다. */
const MAX_ROW_HEIGHT = 18;

function AllClasses(props: { sheet: ClassesSheet; paper: Paper; bodyHeight: number }) {
  const { sheet, paper, bodyHeight } = props;
  const firsts = firstsOf(sheet.days);
  const count = sheet.grades.reduce((sum, { rows }) => sum + rows.length, 0);
  const height = `${Math.min(MAX_ROW_HEIGHT, bodyHeight / count)}mm`;
  return (
    <table className={`${styles.all} ${styles.classes}`} data-paper={paper}>
      <DayHeader
        days={sheet.days}
        before={
          <>
            <th scope="col" rowSpan={2} className={styles.grade}>
              학년
            </th>
            <th scope="col" rowSpan={2} className={styles.grade}>
              반
            </th>
          </>
        }
      />
      {sheet.grades.map(({ grade, rows }) => (
        <tbody key={grade} className={styles.gradeGroup}>
          {rows.map((row, order) => (
            <tr key={row.number} style={{ height }}>
              {order === 0 && (
                <th scope="rowgroup" rowSpan={rows.length}>
                  {grade}
                </th>
              )}
              <th scope="row">{row.number}</th>
              {row.cells.map(({ lines, wrap }, index) => (
                <td
                  // biome-ignore lint/suspicious/noArrayIndexKey: 칸의 순서가 요일과 교시이다.
                  key={index}
                  className={firsts.has(index) ? styles.first : undefined}
                  data-wrap={wrap ? "" : undefined}
                >
                  <Lines lines={lines} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  );
}
