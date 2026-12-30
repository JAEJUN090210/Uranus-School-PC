import {
  IconCheckmarkCircleFill,
  IconExclamationmarkCircleFill,
} from "@karrotmarket/react-monochrome-icon";
import { Callout, PrefixIcon } from "@seed-design/react";
import { Notice } from "@uranus/shared/components/Notice";
import { messageOf } from "../messages";
import styles from "./CheckScreen.module.css";
import { useCheck, useClasses, useLessons, useRooms, useSubjects, useTeachers } from "./data";
import { type Issue, issueText, type Names } from "./issues";
import shared from "./RecordScreen.module.css";

/** 자동 편성을 하기 전에 기초 자료에서 고칠 곳을 알려준다. */
export function CheckScreen({ termId }: { termId: string }) {
  const check = useCheck(termId);
  const classes = useClasses(termId).data;
  const lessons = useLessons(termId).data;
  const teachers = useTeachers().data;
  const rooms = useRooms().data;
  const subjects = useSubjects().data;

  if (check.error) return <Notice tone="critical">{messageOf(check.error)}</Notice>;
  if (!check.data || !classes || !lessons || !teachers || !rooms || !subjects) return null;
  const names: Names = { classes, lessons, teachers, rooms, subjects };
  const { errors, warnings } = check.data;

  return (
    <section className={`${shared.card} ${styles.card}`} aria-label="편성 전 확인">
      {errors.length === 0 ? (
        <Callout.Root tone="positive">
          <PrefixIcon svg={<IconCheckmarkCircleFill />} />
          <Callout.Content>
            <Callout.Description>
              시간표를 편성할 수 있어요.
              {warnings.length > 0 && " 아래 내용만 한 번 확인해 주세요."}
            </Callout.Description>
          </Callout.Content>
        </Callout.Root>
      ) : (
        <IssueList title="꼭 고쳐야 해요" tone="critical" issues={errors} names={names} />
      )}
      {warnings.length > 0 && (
        <IssueList title="확인해 주세요" tone="warning" issues={warnings} names={names} />
      )}
    </section>
  );
}

function IssueList(props: {
  title: string;
  tone: "critical" | "warning";
  issues: Issue[];
  names: Names;
}) {
  // 서버가 주는 순서는 정해져 있지 않다. 같은 학급과 교사가 모이도록 글 순서로 놓는다.
  const texts = props.issues
    .map((issue) => issueText(issue, props.names))
    .sort((a, b) => a.localeCompare(b, "ko", { numeric: true }));
  return (
    <div>
      <h2 className="t6Bold">
        {props.title} <span className="muted">{props.issues.length}</span>
      </h2>
      <ul className={styles.list} data-tone={props.tone}>
        {texts.map((text) => (
          <li key={text} className="t5Regular">
            <PrefixIcon svg={<IconExclamationmarkCircleFill />} />
            {text}
          </li>
        ))}
      </ul>
    </div>
  );
}
