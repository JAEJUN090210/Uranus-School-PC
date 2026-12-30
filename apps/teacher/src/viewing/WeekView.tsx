import { ActionButton } from "@seed-design/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { ApiError } from "../api";
import { Notice } from "../components/Notice";
import { useToast } from "../components/Toast";
import master from "../masterData/MasterData.module.css";
import shared from "../masterData/RecordScreen.module.css";
import { messageOf } from "../messages";
import { useSession } from "../session";
import { Paper, printPaper } from "../timetable/print/Paper";
import { SheetView } from "../timetable/print/SheetView";
import { useWeek, type Week } from "./data";
import { WeekTable } from "./WeekTable";
import styles from "./WeekView.module.css";
import {
  currentMonday,
  emptyReason,
  moveWeek,
  receivedAt,
  sheetOf,
  type View,
  weekLabel,
} from "./week";

/** 한 주의 시간표. 주를 옮기고, 인쇄하고, 연결이 끊기면 마지막으로 받은 것을 보여준다. */
export function WeekView(props: {
  heading: string;
  /** 누구의 시간표인지. 아직 고르지 않았으면 undefined이다. */
  name: string | undefined;
  view: View;
  query: string | undefined;
  /** 다른 시간표를 고르는 버튼. */
  tools?: ReactNode;
  /** 고를 수 있는 시간표가 없을 때의 안내. */
  empty?: ReactNode;
}) {
  const { heading, name, view, query, empty } = props;
  const { me, reconnect } = useSession();
  const now = useNow();
  const [picked, setPicked] = useState<string>();
  const thisWeek = currentMonday(now);
  // 고르지 않았으면 날짜가 바뀔 때 저절로 다음 주로 넘어간다.
  const monday = picked ?? thisWeek;
  const week = useWeek(query, monday);
  useChangeNotice(`${query}|${monday}`, week.data);

  const disconnected =
    reconnect !== undefined || (week.error as unknown as ApiError | null)?.kind === "network";
  const reasons = week.data?.days.map(emptyReason) ?? [];
  // 닷새 모두 같은 이유로 비어 있으면 표 대신 한 번만 알려준다.
  const reason = reasons.every((item) => item === reasons[0]) ? reasons[0] : undefined;
  const printable = week.data && name && !reason;

  return (
    <>
      <header className={master.header}>
        <div className={master.title}>
          <h1 className="screenTitle">{heading}</h1>
          <div className={styles.buttons}>
            <ActionButton
              variant="neutralWeak"
              size="medium"
              onClick={() => setPicked(moveWeek(monday, -1))}
            >
              이전 주
            </ActionButton>
            <ActionButton
              variant="neutralWeak"
              size="medium"
              disabled={monday === thisWeek}
              onClick={() => setPicked(undefined)}
            >
              이번 주
            </ActionButton>
            <ActionButton
              variant="neutralWeak"
              size="medium"
              onClick={() => setPicked(moveWeek(monday, 1))}
            >
              다음 주
            </ActionButton>
            <ActionButton
              variant="neutralWeak"
              size="medium"
              disabled={!printable}
              onClick={() => printPaper(`${name} 시간표 ${weekLabel(monday)}`)}
            >
              인쇄
            </ActionButton>
          </div>
        </div>
      </header>
      <div className={master.content}>
        {disconnected && (
          <Disconnected
            at={week.data ? week.dataUpdatedAt : undefined}
            now={now}
            retry={reconnect ?? (() => week.refetch())}
          />
        )}
        <section className={shared.card} aria-label={`${name ?? ""} 시간표`}>
          {props.tools && <div className={styles.tools}>{props.tools}</div>}
          {empty ?? (
            <>
              <div className={styles.week}>
                <h2 className="t6Bold">{weekLabel(monday)}</h2>
                {name && <span className="t4Regular muted">{name}</span>}
              </div>
              {week.error && !disconnected ? (
                <Notice tone="critical">
                  {(week.error as unknown as { code?: string }).code === "NOT_FOUND" && query === ""
                    ? "이 계정에 연결된 교사 자료가 없어요. 학교 관리자에게 알려 주세요."
                    : messageOf(week.error)}
                </Notice>
              ) : null}
              {reason && <p className={`t5Regular ${shared.empty}`}>{reason}.</p>}
              {disconnected && !week.data && (
                <p className={`t5Regular ${shared.empty}`}>
                  이 주의 시간표는 받아 둔 적이 없어서 보여 드릴 수 없어요.
                </p>
              )}
              {week.data && !reason && <WeekTable week={week.data} view={view} now={now} />}
            </>
          )}
        </section>
      </div>
      {printable && week.data && (
        <Paper paper="A4">
          <SheetView
            sheet={sheetOf(week.data, view, `${name} 시간표`)}
            paper="A4"
            source={me.school.name}
            status={weekLabel(monday)}
          />
        </Paper>
      )}
    </>
  );
}

/** 같은 시간표를 다시 받았는데 내용이 다르면 알려준다. */
function useChangeNotice(key: string, data: Week | undefined) {
  const last = useRef<{ key: string; data: Week }>(undefined);
  const toast = useToast();
  useEffect(() => {
    if (!data) return;
    const before = last.current;
    last.current = { key, data };
    if (before?.key === key && before.data !== data) toast("시간표가 바뀌었어요");
  }, [key, data, toast]);
}

const RETRY_EVERY = 30 * 1000;

function Disconnected(props: {
  /** 보여주는 시간표를 받은 시각. 받아 둔 것이 없으면 undefined이다. */
  at: number | undefined;
  now: Date;
  retry: () => Promise<unknown>;
}) {
  const [trying, setTrying] = useState(false);
  const mounted = useRef(true);
  const attempt = useRef(props.retry);
  attempt.current = props.retry;
  useEffect(() => {
    mounted.current = true;
    const timer = setInterval(() => attempt.current(), RETRY_EVERY);
    return () => {
      mounted.current = false;
      clearInterval(timer);
    };
  }, []);
  const retry = async () => {
    setTrying(true);
    await props.retry();
    if (mounted.current) setTrying(false);
  };
  return (
    <div className={styles.disconnected}>
      <Notice tone="warning">
        {props.at === undefined
          ? "연결이 끊겼어요. 연결되면 저절로 다시 불러와요."
          : `연결이 끊겨서 ${receivedAt(props.at, props.now)}에 받은 시간표를 보여 드려요. 그사이 바뀌었을 수 있어요.`}
      </Notice>
      <ActionButton variant="neutralSolid" size="medium" loading={trying} onClick={retry}>
        다시 연결하기
      </ActionButton>
    </div>
  );
}

/** 오늘과 진행 중인 교시를 보여주기 위해 시각을 다시 읽는다. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15 * 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
