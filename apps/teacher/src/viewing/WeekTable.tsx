import { DAYS } from "../masterData/slots";
import styles from "../timetable/WeekGrid.module.css";
import type { Week } from "./data";
import own from "./WeekTable.module.css";
import { dateOf, emptyReason, longestPeriods, periodNow, textOf, type View } from "./week";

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
          const covers = (lesson: { period: number; length: number }, period: number) =>
            lesson.period <= period && period < lesson.period + lesson.length;
          return [
            ...day.periods
              .map((_, order) => order + 1)
              .filter((period) => !day.lessons.some((lesson) => covers(lesson, period)))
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
            ...day.lessons.map((lesson) => {
              const { title, lines } = textOf(lesson, view);
              const active = current !== undefined && covers(lesson, current);
              return (
                <article
                  key={`${day.date}-${lesson.id}`}
                  className={`${styles.cell} ${own.cell}`}
                  data-now={active ? "" : undefined}
                  style={{
                    gridColumn: index + 2,
                    gridRow: `${lesson.period + 1} / span ${lesson.length}`,
                  }}
                  aria-label={[
                    `${DAYS[index]}요일 ${lesson.period}교시 ${title}`,
                    ...lines,
                    active && "지금",
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  title={[title, ...lines].join("\n")}
                >
                  <span className="t5Bold">{title}</span>
                  <span className="t3Regular">{lines.join(" · ")}</span>
                  {active && <span className="t2Bold">지금</span>}
                </article>
              );
            }),
          ];
        })}
      </div>
    </div>
  );
}
