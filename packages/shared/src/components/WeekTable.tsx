import { Badge } from "@seed-design/react";
import { DAYS } from "../days";
import styles from "../grid.module.css";
import {
  changeOf,
  covers,
  dateOf,
  emptyReason,
  longestPeriods,
  periodNow,
  textOf,
  type View,
  vacancies,
  type Week,
} from "../week";
import own from "./WeekTable.module.css";

/** 이 날만 바뀐 수업이라는 표시. */
export function ChangeBadge({ label }: { label: string }) {
  return (
    <Badge.Root variant="solid" size="medium" tone="neutral">
      <Badge.Label>{label}</Badge.Label>
    </Badge.Root>
  );
}

/** 월요일부터 금요일까지의 표. 오늘과 진행 중인 교시를 표시한다. */
export function WeekTable({ week, view, now }: { week: Week; view: View; now: Date }) {
  const periods = longestPeriods(week);
  const today = dateOf(now);
  return (
    <div className={styles.scroll}>
      <div
        className={styles.grid}
        style={{ gridTemplateRows: `36px repeat(${Math.max(1, periods.length)}, 76px)` }}
      >
        {week.days.map((day, index) => (
          <div
            key={day.date}
            className={`${styles.day} ${own.day}`}
            data-today={day.date === today ? "" : undefined}
            style={{ gridColumn: index + 2 }}
          >
            <span>
              <strong className="t4Bold">{DAYS[index]}</strong>{" "}
              <span className="t4Regular">{Number(day.date.slice(8))}일</span>
              {day.date === today && <span className="t4Bold"> 오늘</span>}
            </span>
          </div>
        ))}
        {periods.map((period, index) => (
          <div key={period.startsAt} className={styles.period} style={{ gridRow: index + 2 }}>
            <span className="t4Bold">{index + 1}</span>
            <span className="t2Regular muted">{period.startsAt.slice(0, 5)}</span>
          </div>
        ))}
        {week.days.map((day, index) => {
          const reason = emptyReason(day);
          if (reason) {
            return (
              <p
                key={day.date}
                className={`t4Regular muted ${own.reason}`}
                style={{ gridColumn: index + 2, gridRow: `2 / span ${periods.length}` }}
              >
                {reason}
              </p>
            );
          }
          const current = periodNow(day, now);
          const vacant = vacancies(day, view);
          const filled = [...day.lessons, ...vacant.map(({ lesson }) => lesson)];
          return [
            ...day.periods
              .map((_, order) => order + 1)
              .filter((period) => !filled.some((lesson) => covers(lesson, period)))
              .map((period) => (
                <div
                  key={`${day.date}-${period}`}
                  className={`${styles.empty} ${own.cell}`}
                  data-now={period === current ? "" : undefined}
                  style={{ gridColumn: index + 2, gridRow: period + 1 }}
                >
                  {period === current && <span className="t2Bold">지금 · 수업 없음</span>}
                </div>
              )),
            ...vacant.map(({ lesson, title, note }) => {
              const active = current !== undefined && covers(lesson, current);
              return (
                <div
                  key={`${day.date}-${lesson.id}-gone`}
                  className={`${styles.cell} ${own.cell} ${own.gone}`}
                  data-now={active ? "" : undefined}
                  style={{
                    gridColumn: index + 2,
                    gridRow: `${lesson.period + 1} / span ${lesson.length}`,
                  }}
                  title={`${title}\n${note}`}
                >
                  <span className="t4Regular">{title}</span>
                  <span className="t3Regular">{note}</span>
                  {active && <span className="t2Bold">지금 · 수업 없음</span>}
                </div>
              );
            }),
            ...day.lessons.map((lesson) => {
              const change = changeOf(day, lesson, view);
              const { title, lines } = textOf(lesson, view);
              const active = current !== undefined && covers(lesson, current);
              return (
                <article
                  key={`${day.date}-${lesson.id}-${lesson.movedFrom?.date ?? ""}`}
                  className={`${styles.cell} ${own.cell}`}
                  data-now={active ? "" : undefined}
                  style={{
                    gridColumn: index + 2,
                    gridRow: `${lesson.period + 1} / span ${lesson.length}`,
                  }}
                  aria-label={[
                    `${DAYS[index]}요일 ${lesson.period}교시 ${title}`,
                    ...lines,
                    change?.label,
                    change?.note,
                    active && "지금",
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  title={[title, ...lines, change?.label, change?.note].filter(Boolean).join("\n")}
                >
                  <div className={styles.name}>
                    <span className="t5Bold">{title}</span>
                    {change && <ChangeBadge label={change.label} />}
                  </div>
                  <span className="t3Regular">{lines.join(" · ")}</span>
                  {(active || change?.note) && (
                    <span className="t2Bold">
                      {[active && "지금", change?.note].filter(Boolean).join(" · ")}
                    </span>
                  )}
                </article>
              );
            }),
          ];
        })}
      </div>
    </div>
  );
}
