import { IconLockLine } from "@karrotmarket/react-monochrome-icon";
import styles from "@uranus/shared/grid.module.css";
import { type DragEvent, useState } from "react";
import type { Schedule, Slot } from "../masterData/data";
import type { Issue } from "../masterData/issues";
import { DAYS } from "../masterData/slots";
import { type Cell, clustersOf } from "./grid";
import type { Target } from "./moving";
import { NOTES } from "./notes";

/** 수업을 골라 옮길 때 필요한 것. 없으면 보기만 한다. */
export interface Editing {
  selected: string | undefined;
  select: (blockId: string | undefined) => void;
  /** 고른 수업을 그 자리에 놓으면 어떻게 되는지. 놓을 수 없으면 undefined이다. */
  targetAt: (slot: Slot) => Target | undefined;
  /** 놓을 수 있는 자리를 불러왔는지. */
  ready: boolean;
  moveTo: (slot: Slot) => void;
}

const label = (slot: Slot) => `${DAYS[slot.day - 1]}요일 ${slot.period}교시`;

type Point = (slot: Slot | undefined) => void;

/**
 * 수업을 받는 칸. 마우스나 초점이 오면 놓일 자리를 미리 보여준다.
 * 자리를 불러오는 중이면 일단 받고 놓을 때 확인한다.
 */
const dropOn = (slot: Slot, editing: Editing, target: Target | undefined, point: Point) => ({
  onMouseEnter: () => point(slot),
  onMouseLeave: () => point(undefined),
  onFocus: () => point(slot),
  onBlur: () => point(undefined),
  onDragOver: (event: DragEvent) => {
    point(slot);
    if (target || !editing.ready) event.preventDefault();
  },
  onDrop: (event: DragEvent) => {
    event.preventDefault();
    point(undefined);
    editing.moveTo(slot);
  },
});

/** 끄는 동안 칸을 가리지 않게, 수업 이름만 마우스 옆에 작게 붙인다. */
function showDragName(event: DragEvent, title: string) {
  const name = document.createElement("div");
  name.className = styles.dragging ?? "";
  const text = document.createElement("span");
  text.className = "t4Bold";
  text.textContent = title;
  name.append(text);
  document.body.append(name);
  event.dataTransfer.setDragImage(name, 0, 0);
  setTimeout(() => name.remove());
}

export function WeekGrid(props: {
  cells: Cell[];
  periods: Schedule["periods"];
  periodsByDay: number[];
  violations: Issue[];
  editing?: Editing;
}) {
  const { cells, periods, violations, editing } = props;
  const [pointed, setPointed] = useState<Slot>();
  const point: Point = (next) =>
    setPointed((current) =>
      current?.day === next?.day && current?.period === next?.period ? current : next,
    );
  const preview = editing?.selected && pointed ? editing.targetAt(pointed) : undefined;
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
        {empty.map((slot) => (
          <EmptyCell
            key={`${slot.day}-${slot.period}`}
            slot={slot}
            editing={editing}
            point={point}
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
                editing={editing}
                point={point}
                row={`${(cell.block.period ?? from) - from + 1} / span ${cell.block.length}`}
              />
            ))}
          </div>
        ))}
        {preview && <Preview target={preview} />}
      </div>
      {unplaced.length > 0 && (
        <div className={styles.unplaced}>
          <h3 className="t5Bold">아직 놓지 못한 수업</h3>
          <ul className="t4Regular">
            {unplaced.map(({ block, title, detail }) => {
              const text = (
                <>
                  {title} {block.length}시간 <span className="muted">{detail}</span>
                </>
              );
              return (
                <li key={block.id}>
                  {editing ? (
                    <button
                      type="button"
                      className="t4Regular"
                      aria-pressed={editing.selected === block.id}
                      onClick={() =>
                        editing.select(editing.selected === block.id ? undefined : block.id)
                      }
                    >
                      {text}
                    </button>
                  ) : (
                    text
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

/** 놓으면 어떻게 되는지 칸 위에 겹쳐 보여준다. 고른 수업은 진하게, 맞바꿀 수업은 점선으로 나타낸다. */
function Preview({ target }: { target: Target }) {
  return target.after.map(({ blockId, title, slot, length }, index) => (
    <div
      key={blockId}
      aria-hidden="true"
      className={styles.preview}
      data-role={index === 0 ? "moving" : "partner"}
      data-tone={target.tone}
      style={{ gridColumn: slot.day + 1, gridRow: `${slot.period + 1} / span ${length}` }}
    >
      <span className="t5Bold">{title}</span>
      <span className="t3Regular">
        {index === 0 ? `${label(slot)}에 놓기` : "이 자리로 옮겨져요"}
      </span>
      {index === 0 && <span className="t2Bold">{target.note}</span>}
    </div>
  ));
}

function EmptyCell(props: { slot: Slot; editing: Editing | undefined; point: Point }) {
  const { slot, editing, point } = props;
  const style = { gridColumn: slot.day + 1, gridRow: slot.period + 1 };
  const target = editing?.selected ? editing.targetAt(slot) : undefined;
  const drop = editing?.selected ? dropOn(slot, editing, target, point) : {};
  if (!editing || !target) {
    return <div aria-hidden="true" className={styles.empty} style={style} {...drop} />;
  }
  return (
    <button
      type="button"
      className={styles.cell}
      data-target={target.tone}
      style={style}
      aria-label={`${label(slot)} 빈 시간, ${target.note}`}
      onClick={() => editing.moveTo(slot)}
      {...drop}
    >
      <span className="t2Bold">{target.note}</span>
    </button>
  );
}

function LessonCell(props: {
  cell: Cell;
  violations: Issue[];
  editing: Editing | undefined;
  point: Point;
  row: string;
}) {
  const { cell, violations, editing, point } = props;
  const { block, title, detail } = cell;
  const slot = { day: block.day ?? 1, period: block.period ?? 1 };
  const problem = violations.find((issue) => issue.blockIds?.includes(block.id));
  const locked = block.fixed || block.pinned;
  const selected = editing?.selected === block.id;
  // 수업을 고른 동안에는 다른 칸이 옮길 자리가 된다.
  const choosing = editing?.selected !== undefined && !selected;
  const target = choosing ? editing.targetAt(slot) : undefined;
  const note = choosing ? target?.note : problem && (NOTES[problem.type] ?? "확인이 필요해요");
  const shared = {
    className: styles.cell,
    style: { gridRow: props.row },
    "data-problem": problem && !choosing ? "" : undefined,
    "aria-label": [
      `${label(slot)} ${title}`,
      detail,
      locked && note !== "고정된 수업" && "고정된 수업",
      note,
    ]
      .filter(Boolean)
      .join(", "),
    title: `${title}\n${detail}`,
    children: (
      <>
        <span className={styles.name}>
          <span className="t5Bold">{title}</span>
          {locked && <IconLockLine width={16} height={16} aria-hidden="true" />}
        </span>
        <span className="t3Regular">{detail}</span>
        {note && <span className="t2Bold">{note}</span>}
      </>
    ),
  };
  if (!editing) return <article {...shared} />;
  return (
    <button
      type="button"
      {...shared}
      aria-pressed={selected}
      data-target={choosing && editing.ready ? (target?.tone ?? "none") : undefined}
      onClick={() => {
        point(undefined);
        if (!choosing) editing.select(selected ? undefined : block.id);
        else if (target) editing.moveTo(slot);
      }}
      draggable={!block.fixed}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", title);
        showDragName(event, title);
        // 끌기를 시작한 뒤에 화면을 바꿔야 끌기가 취소되지 않는다.
        setTimeout(() => editing.select(block.id));
      }}
      onDragEnd={(event) => {
        point(undefined);
        if (event.dataTransfer.dropEffect === "none") editing.select(undefined);
      }}
      {...(choosing ? dropOn(slot, editing, target, point) : {})}
    />
  );
}
