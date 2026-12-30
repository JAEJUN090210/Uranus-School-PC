import { ActionButton } from "@seed-design/react";
import type { Names } from "../masterData/issues";
import shared from "../masterData/RecordScreen.module.css";
import { DAYS } from "../masterData/slots";
import type { PlacedLesson } from "./data";
import { cellsOf } from "./grid";
import styles from "./MovePanel.module.css";
import { blockOf } from "./moving";
import type { Moving } from "./useMoving";

const LEGEND = [
  ["good", "옮기거나 맞바꿀 수 있어요"],
  ["warn", "같은 날 과목이 두 번 있어요"],
  ["bad", "문제가 생겨요. 놓을 수는 있어요"],
];

/** 고른 수업의 정보와 칸 표시 안내. */
export function MovePanel(props: {
  moving: Moving;
  lessons: PlacedLesson[];
  names: Omit<Names, "lessons">;
}) {
  const { moving, lessons, names } = props;
  const found = moving.selected ? blockOf(lessons, moving.selected) : undefined;
  if (!found) {
    return (
      <section className={shared.card} aria-label="수업 옮기기">
        <h2 className="t6Bold">수업 옮기기</h2>
        <p className="t4Regular muted">
          수업을 누르거나 끌면 옮길 수 있는 자리를 보여 드려요. 옮기면 바로 저장돼요.
        </p>
      </section>
    );
  }
  const { lesson, block } = found;
  const cell = cellsOf([lesson], "class", lesson.classIds[0] ?? "", names)[0];
  const classes = names.classes
    .filter((item) => lesson.classIds.includes(item.id))
    .map((item) => `${item.grade}-${item.number}`)
    .join(", ");
  const when =
    block.day === null ? "아직 놓지 않음" : `${DAYS[block.day - 1]}요일 ${block.period}교시`;
  return (
    <section className={shared.card} aria-label="수업 옮기기">
      <div className={styles.lesson}>
        <h2 className="t6Bold">{cell?.title}</h2>
        <span className="t4Regular muted">
          {classes} · {when}
          {block.length > 1 && ` · ${block.length}시간 연속`}
        </span>
        <span className="t4Regular muted">{cell?.detail}</span>
      </div>
      {block.fixed && (
        <p className="t4Regular">
          기초 자료에서 시간을 정한 수업이라 옮길 수 없어요. 수업에서 정한 시간을 바꿔 주세요.
        </p>
      )}
      <div className={styles.buttons}>
        {!block.fixed && block.day !== null && (
          <ActionButton
            variant="neutralWeak"
            size="medium"
            disabled={moving.saving}
            onClick={moving.togglePin}
          >
            {block.pinned ? "고정 풀기" : "여기에 고정"}
          </ActionButton>
        )}
        <ActionButton variant="neutralWeak" size="medium" onClick={() => moving.select(undefined)}>
          선택 취소
        </ActionButton>
      </div>
      {!block.fixed && (
        <ul className={`t4Regular ${styles.legend}`} aria-label="칸 표시 안내">
          {LEGEND.map(([tone, text]) => (
            <li key={tone}>
              <span aria-hidden="true" data-tone={tone} />
              {text}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
