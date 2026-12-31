import { WeekTable } from "@uranus/shared/components/WeekTable";
import { useNow } from "@uranus/shared/useNow";
import { currentMonday, weekLabel } from "@uranus/shared/week";
import { useState } from "react";
import { useGuard } from "../components/UnsavedGuard";
import master from "../masterData/MasterData.module.css";
import shared from "../masterData/RecordScreen.module.css";
import screen from "../timetable/TimetableScreen.module.css";
import { useWeek } from "../viewing/data";
import view from "../viewing/WeekView.module.css";
import { MakeupForm } from "./Makeups";

/** 비어 있는 시간에 자신이 할 보강을 신청한다. 고른 반의 시간표를 보면서 시간을 정한다. */
export function MakeupRequest(props: {
  teacherId: string;
  date: string;
  period: number;
  onClose: () => void;
}) {
  const now = useNow();
  const { leave } = useGuard();
  const [at, setAt] = useState({ date: props.date, schoolClass: "" });
  const [grade, number] = at.schoolClass.split("-");
  const monday = currentMonday(new Date(`${at.date || props.date}T00:00`));
  const week = useWeek(number && `grade=${grade}&number=${number}`, monday);
  return (
    <>
      <header className={master.header}>
        <div className={master.title}>
          <div className={screen.name}>
            <button
              type="button"
              className={`t4Regular ${screen.back}`}
              onClick={() => leave(props.onClose)}
            >
              내 시간표
            </button>
            <h1 className="screenTitle">보강 신청</h1>
          </div>
        </div>
      </header>
      <div className={master.content}>
        <div className={shared.layout}>
          <section className={shared.card} aria-label="학급 시간표">
            <div className={view.week}>
              <h2 className="t6Bold">{weekLabel(monday)}</h2>
              {number && (
                <span className="t4Regular muted">
                  {grade}학년 {number}반
                </span>
              )}
            </div>
            {week.data ? (
              <WeekTable week={week.data} view="class" now={now} />
            ) : (
              <p className={`t5Regular ${shared.empty}`}>학급을 고르면 시간표를 보여 드려요.</p>
            )}
          </section>
          <section className={shared.card} aria-label="보강 신청">
            <MakeupForm
              asking={{ ...props, onChange: setAt, onSent: props.onClose, onCancel: props.onClose }}
            />
          </section>
        </div>
      </div>
    </>
  );
}
