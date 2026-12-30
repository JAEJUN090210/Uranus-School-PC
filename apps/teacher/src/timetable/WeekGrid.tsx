import { IconLockLine } from "@karrotmarket/react-monochrome-icon";
import type { Schedule } from "../masterData/data";
import type { Issue } from "../masterData/issues";
import { DAYS } from "../masterData/slots";
import { type Cell, clustersOf } from "./grid";
import styles from "./WeekGrid.module.css";

/** 칸 안에 짧게 적는 이유. */
const NOTES: Record<string, string> = {
  CLASS_OVERLAP: "겹쳐요",
  TEACHER_OVERLAP: "겹쳐요",
  ROOM_OVERLAP: "겹쳐요",
  OUTSIDE_SCHEDULE: "일과를 벗어나요",
  TEACHER_UNAVAILABLE: "교사 불가 시간",
  FIXED_MOVED: "정해 둔 시간이 아님",
  TEACHER_DAILY_LIMIT: "하루 수업이 많아요",
  TEACHER_CONSECUTIVE_LIMIT: "연속 수업이 길어요",
};

export function WeekGrid(props: {
  cells: Cell[];
  periods: Schedule["periods"];
  periodsByDay: number[];
  violations: Issue[];
}) {
  const { cells, periods, violations } = props;
  const clusters = clustersOf(cells);
  const unplaced = cells.filter((cell) => cell.block.day === null);
  // 일과가 줄어든 뒤에도 놓여 있는 수업은 모두 보이게 한다.
  const count = Math.max(1, ...props.periodsByDay, ...clusters.map((cluster) => cluster.to));
  const rows = Array.from({ length: count }, (_, index) => index + 1);
  const empty = DAYS.flatMap((_, index) =>
    rows
      .filter(
        (period) =>
          period <= (props.periodsByDay[index] ?? 0) &&
          !clusters.some(
            (cluster) =>
              cluster.day === index + 1 && cluster.from <= period && period <= cluster.to,
          ),
      )
      .map((period) => ({ day: index + 1, period })),
  );

  return (
    <div className={styles.scroll}>
      <div className={styles.grid} style={{ gridTemplateRows: `28px repeat(${count}, 76px)` }}>
        {DAYS.map((day, index) => (
          <div key={day} className={`t4Bold ${styles.day}`} style={{ gridColumn: index + 2 }}>
            {day}
          </div>
        ))}
        {rows.map((period) => (
          <div key={period} className={styles.period} style={{ gridRow: period + 1 }}>
            <span className="t4Bold">{period}</span>
            <span className="t2Regular muted">{periods[period - 1]?.startsAt.slice(0, 5)}</span>
          </div>
        ))}
        {empty.map(({ day, period }) => (
          <div
            key={`${day}-${period}`}
            aria-hidden="true"
            className={styles.empty}
            style={{ gridColumn: day + 1, gridRow: period + 1 }}
          />
        ))}
        {clusters.map(({ day, from, to, cells: together }) => (
          <div
            key={`${day}-${from}`}
            className={styles.cluster}
            style={{
              gridColumn: day + 1,
              gridRow: `${from + 1} / span ${to - from + 1}`,
              gridTemplateColumns: `repeat(${together.length}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${to - from + 1}, minmax(0, 1fr))`,
            }}
          >
            {together.map((cell) => (
              <LessonCell
                key={cell.block.id}
                cell={cell}
                violations={violations}
                row={`${(cell.block.period ?? from) - from + 1} / span ${cell.block.length}`}
              />
            ))}
          </div>
        ))}
      </div>
      {unplaced.length > 0 && (
        <div className={styles.unplaced}>
          <h3 className="t5Bold">아직 놓지 못한 수업</h3>
          <ul className="t4Regular">
            {unplaced.map(({ block, title, detail }) => (
              <li key={block.id}>
                {title} {block.length}시간 <span className="muted">{detail}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function LessonCell({ cell, violations, row }: { cell: Cell; violations: Issue[]; row: string }) {
  const { block, title, detail } = cell;
  const problem = violations.find((issue) => issue.blockIds?.includes(block.id));
  const note = problem && (NOTES[problem.type] ?? "확인이 필요해요");
  const locked = block.fixed || block.pinned;
  return (
    <article
      className={styles.cell}
      data-problem={problem ? "" : undefined}
      style={{ gridRow: row }}
      aria-label={[
        `${DAYS[(block.day ?? 1) - 1]}요일 ${block.period}교시 ${title}`,
        detail,
        locked && "고정된 수업",
        note,
      ]
        .filter(Boolean)
        .join(", ")}
      title={`${title}\n${detail}`}
    >
      <span className={styles.name}>
        <span className="t5Bold">{title}</span>
        {locked && <IconLockLine width={16} height={16} aria-hidden="true" />}
      </span>
      <span className="t3Regular">{detail}</span>
      {note && <span className="t2Bold">{note}</span>}
    </article>
  );
}
