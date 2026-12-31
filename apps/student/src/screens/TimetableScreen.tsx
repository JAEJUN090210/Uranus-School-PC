import { ActionButton } from "@seed-design/react";
import { Disconnected } from "@uranus/shared/components/Disconnected";
import { NewsSettingsDialog } from "@uranus/shared/components/NewsSettings";
import { Notice } from "@uranus/shared/components/Notice";
import { Paper, printPaper } from "@uranus/shared/components/Paper";
import { Sheet, WeekSheetTable } from "@uranus/shared/components/Sheet";
import { WeekTable } from "@uranus/shared/components/WeekTable";
import { isNetworkError } from "@uranus/shared/errors";
import { useChangeNotice } from "@uranus/shared/useChangeNotice";
import { useNow } from "@uranus/shared/useNow";
import {
  currentMonday,
  emptyReason,
  moveWeek,
  receivedAt,
  sheetOf,
  weekLabel,
} from "@uranus/shared/week";
import { useMemo, useState } from "react";
import { isCodeRejected, messageOf, type School } from "../api";
import { applyChoices, checkChoices, type Group, groupsOf } from "../choices";
import { useNotices, useReadMarks, useWeek } from "../data";
import { className, type Profile } from "../profile";
import { useNarrow } from "../useNarrow";
import { ChangeDialog } from "./ChangeDialog";
import { DayList } from "./DayList";
import styles from "./TimetableScreen.module.css";

/** 고른 반의 이번 주 시간표. 창이 좁으면 하루씩 보여준다. */
export function TimetableScreen(props: {
  profile: Profile;
  /** 이 날이 속한 주부터 보여준다. 지난 주이거나 없으면 이번 주이다. */
  start?: string;
  onOpenNotices: () => void;
  onChangeSchool: () => void;
  onChangeClass: (school: School) => void;
  onChoose: (groups: Group[]) => void;
}) {
  const { profile, onChoose } = props;
  const now = useNow();
  const narrow = useNarrow();
  const [picked, setPicked] = useState(() => {
    const start = props.start && currentMonday(new Date(`${props.start}T00:00`));
    return start && start > currentMonday(new Date()) ? start : undefined;
  });
  const [changing, setChanging] = useState(false);
  const [setting, setSetting] = useState(false);
  const thisWeek = currentMonday(now);
  // 고르지 않았으면 날짜가 바뀔 때 저절로 다음 주로 넘어간다.
  const monday = picked ?? thisWeek;
  const week = useWeek(profile, monday);
  useChangeNotice(monday, week.data);

  const mine = useMemo(
    () => week.data && applyChoices(week.data, profile.choices),
    [week.data, profile.choices],
  );
  const groups = useMemo(() => (week.data ? groupsOf(week.data) : []), [week.data]);
  const { missing, lost } = checkChoices(groups, profile.choices);

  const { unread } = useReadMarks(useNotices(profile).data);

  const disconnected = isNetworkError(week.error);
  const rejected = isCodeRejected(week.error);
  const reasons = mine?.days.map(emptyReason) ?? [];
  // 닷새 모두 같은 이유로 비어 있으면 표 대신 한 번만 알려준다.
  const reason = reasons.every((item) => item === reasons[0]) ? reasons[0] : undefined;
  const title = `${className(profile)} 시간표`;

  return (
    <div className={styles.layout}>
      <header className={styles.header}>
        <div>
          <p className="t4Regular muted">{profile.school}</p>
          <h1 className="screenTitle">{className(profile)}</h1>
        </div>
        <div className={styles.buttons}>
          <ActionButton
            variant="neutralWeak"
            size="medium"
            aria-label={unread ? `공지, 읽지 않은 공지 ${unread}건` : undefined}
            onClick={props.onOpenNotices}
          >
            공지
            {unread > 0 && <span className={`t3Bold ${styles.count}`}>{unread}</span>}
          </ActionButton>
          <ActionButton
            variant="neutralWeak"
            size="medium"
            disabled={!mine || !!reason}
            onClick={() => printPaper(`${title} ${weekLabel(monday)}`)}
          >
            인쇄
          </ActionButton>
          <ActionButton variant="neutralWeak" size="medium" onClick={() => setChanging(true)}>
            바꾸기
          </ActionButton>
        </div>
      </header>
      <main className={styles.content}>
        {rejected && (
          <Prompt
            text={`학교 코드가 바뀌었어요. 선생님께 새 코드를 받아 입력해 주세요.${
              mine ? ` 지금은 ${receivedAt(week.dataUpdatedAt, now)}에 받은 시간표예요.` : ""
            }`}
            button="새 코드 입력하기"
            onClick={props.onChangeSchool}
          />
        )}
        {disconnected && (
          <Disconnected
            at={mine ? week.dataUpdatedAt : undefined}
            now={now}
            retry={() => week.refetch()}
          />
        )}
        {lost.length > 0 ? (
          <Prompt
            text={`${lost.map((group) => `${group.name}의 ${profile.choices[group.lessonId]?.label}`).join(", ")} 수업이 새 시간표에 없어요. 과목을 다시 골라 주세요.`}
            button="다시 고르기"
            onClick={() => onChoose(lost)}
          />
        ) : (
          missing.length > 0 && (
            <Prompt
              text={`${missing.map((group) => group.name).join(", ")}에서 듣는 과목을 아직 고르지 않았어요.`}
              button="고르기"
              onClick={() => onChoose(missing)}
            />
          )
        )}
        <section className={styles.card} aria-label={title}>
          <div className={styles.week}>
            <h2 className="t6Bold">{weekLabel(monday)}</h2>
            <div className={styles.buttons}>
              <ActionButton
                variant="neutralWeak"
                size="small"
                onClick={() => setPicked(moveWeek(monday, -1))}
              >
                이전 주
              </ActionButton>
              <ActionButton
                variant="neutralWeak"
                size="small"
                disabled={monday === thisWeek}
                onClick={() => setPicked(undefined)}
              >
                이번 주
              </ActionButton>
              <ActionButton
                variant="neutralWeak"
                size="small"
                onClick={() => setPicked(moveWeek(monday, 1))}
              >
                다음 주
              </ActionButton>
            </div>
          </div>
          {week.error && !disconnected && !rejected ? (
            <Notice tone="critical">{messageOf(week.error)}</Notice>
          ) : null}
          {reason && <p className={`t5Regular ${styles.empty}`}>{reason}.</p>}
          {week.error && !mine && !reason && (
            <p className={`t5Regular ${styles.empty}`}>
              이 주의 시간표는 받아 둔 적이 없어서 보여 드릴 수 없어요.
            </p>
          )}
          {mine &&
            !reason &&
            (narrow ? (
              <DayList key={monday} week={mine} now={now} />
            ) : (
              <WeekTable week={mine} view="student" now={now} />
            ))}
        </section>
      </main>
      {changing && (
        <ChangeDialog
          profile={profile}
          groups={groups}
          onClose={() => setChanging(false)}
          onChangeNews={() => {
            setChanging(false);
            setSetting(true);
          }}
          onChangeSchool={props.onChangeSchool}
          onChangeClass={props.onChangeClass}
          onChoose={onChoose}
        />
      )}
      {setting && (
        <NewsSettingsDialog
          kinds={[
            ["timetable", "시간표 변경 알림 받기"],
            ["notice", "공지 알림 받기"],
          ]}
          onClose={() => setSetting(false)}
        />
      )}
      {mine && !reason && (
        <Paper paper="A4">
          <Sheet title={title} paper="A4" note={`${profile.school} · ${weekLabel(monday)}`}>
            <WeekSheetTable sheet={sheetOf(mine, "student", title)} paper="A4" />
          </Sheet>
        </Paper>
      )}
    </div>
  );
}

function Prompt(props: { text: string; button: string; onClick: () => void }) {
  return (
    <div className={styles.prompt}>
      <Notice tone="warning">{props.text}</Notice>
      <ActionButton variant="neutralSolid" size="medium" onClick={props.onClick}>
        {props.button}
      </ActionButton>
    </div>
  );
}
