import { Badge } from "@seed-design/react";
import { Notice } from "@uranus/shared/components/Notice";
import shared from "../masterData/RecordScreen.module.css";
import { messageOf } from "../messages";
import { isGenerating, shortDate, type Timetable, useTimetables } from "./data";
import { GenerateFields } from "./GenerateFields";
import { GenerationProgress } from "./GenerationProgress";

export function TimetableList(props: {
  termId: string;
  onOpen: (id: string) => void;
  onFix: () => void;
}) {
  const timetables = useTimetables(props.termId);
  const running = timetables.data?.find(isGenerating);
  return (
    <div className={shared.layout}>
      <section className={shared.card} aria-label="시간표 목록">
        {timetables.error ? <Notice tone="critical">{messageOf(timetables.error)}</Notice> : null}
        {running && <GenerationProgress timetable={running} />}
        {timetables.data?.length === 0 && (
          <p className={`t5Regular ${shared.empty}`}>
            아직 시간표가 없어요.
            <br />
            오른쪽에서 편성을 시작해 주세요.
          </p>
        )}
        {timetables.data && timetables.data.length > 0 && (
          <table className={shared.table}>
            <thead>
              <tr>
                {[
                  ["이름", "38%"],
                  ["상태", "26%"],
                  ["자동 편성 결과", "22%"],
                  ["만든 날", "14%"],
                ].map(([header, width]) => (
                  <th key={header} scope="col" className="t3Medium" style={{ width }}>
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {timetables.data.map((timetable) => (
                <tr key={timetable.id}>
                  <th scope="row">
                    <button
                      type="button"
                      className={`t5Bold ${shared.pick}`}
                      onClick={() => props.onOpen(timetable.id)}
                    >
                      {timetable.name}
                    </button>
                  </th>
                  <td>
                    <StatusBadge timetable={timetable} />
                  </td>
                  <td className="t4Regular">{resultText(timetable)}</td>
                  <td className="t4Regular">
                    {shortDate(new Date(timetable.createdAt).toLocaleDateString("sv-SE"))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section className={shared.card} aria-label="자동 편성">
        <h2 className="t6Bold">새로 편성하기</h2>
        <GenerateFields termId={props.termId} onFix={props.onFix} />
      </section>
    </div>
  );
}

function resultText({ status, hardPenalty }: Timetable) {
  if (status !== "DONE" || hardPenalty === null) return <span className="muted">없음</span>;
  return hardPenalty === 0 ? "조건을 모두 지킴" : `${hardPenalty}건 못 지킴`;
}

const STATUS = {
  QUEUED: ["neutral", "차례 기다림"],
  RUNNING: ["informative", "편성 중"],
  DONE: ["neutral", "초안"],
  FAILED: ["critical", "편성 실패"],
  CANCELLED: ["neutral", "취소함"],
} as const;

export function StatusBadge({ timetable }: { timetable: Timetable }) {
  const [tone, label] = timetable.effectiveFrom
    ? (["positive", `${shortDate(timetable.effectiveFrom)}부터 공개`] as const)
    : STATUS[timetable.status];
  return (
    <Badge.Root variant="weak" size="large" tone={tone}>
      <Badge.Label>{label}</Badge.Label>
    </Badge.Root>
  );
}
