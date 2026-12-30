import {
  IconCheckmarkCircleFill,
  IconChevronLeftLine,
  IconChevronRightLine,
} from "@karrotmarket/react-monochrome-icon";
import { ActionButton, Callout, Icon, PrefixIcon, SegmentedControl } from "@seed-design/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { request } from "../api";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Notice } from "../components/Notice";
import { Picker } from "../components/SelectField";
import { useToast } from "../components/Toast";
import { type Term, termName, useSchedule } from "../masterData/data";
import { type Issue, issueText, type Names } from "../masterData/issues";
import master from "../masterData/MasterData.module.css";
import shared from "../masterData/RecordScreen.module.css";
import { messageOf } from "../messages";
import { type Detail, isGenerating, useNames, useTimetable, useTimetables } from "./data";
import { GenerationProgress } from "./GenerationProgress";
import { cellsOf, periodsByDay, targetsOf, type View } from "./grid";
import { RenameDialog } from "./RenameDialog";
import styles from "./TimetableScreen.module.css";
import { WeekGrid } from "./WeekGrid";

const VIEWS: [View, string][] = [
  ["class", "학급"],
  ["teacher", "교사"],
  ["room", "교실"],
];

/** 시간표 하나를 학급별, 교사별, 교실별로 본다. */
export function TimetableScreen(props: { id: string; term: Term; onBack: () => void }) {
  const { id, term, onBack } = props;
  const detail = useTimetable(id);
  // 진행 상태는 목록과 함께 새로 고친다.
  const listed = useTimetables(term.id).data?.find((item) => item.id === id);
  const timetable = listed ?? detail.data?.timetable;
  const names = useNames(term.id);
  const [dialog, setDialog] = useState<"rename" | "delete">();
  const toast = useToast();
  const queries = useQueryClient();
  const deleting = useMutation({
    mutationFn: () => request<null>("DELETE", `/admin/timetables/${id}`),
    onSuccess: async () => {
      onBack();
      await queries.invalidateQueries();
      toast(`${timetable?.name} 삭제했어요`);
    },
  });
  const generating = timetable && isGenerating(timetable);

  return (
    <>
      <header className={master.header}>
        <div className={master.title}>
          <div className={styles.name}>
            <button type="button" className={`t4Regular ${styles.back}`} onClick={onBack}>
              {termName(term)} · 시간표 목록
            </button>
            <h1 className="screenTitle">{timetable?.name}</h1>
          </div>
          {timetable && (
            <div className={styles.buttons}>
              <ActionButton variant="neutralWeak" size="medium" onClick={() => setDialog("rename")}>
                이름 바꾸기
              </ActionButton>
              {!generating && !timetable.effectiveFrom && (
                <ActionButton
                  variant="neutralWeak"
                  size="medium"
                  onClick={() => setDialog("delete")}
                >
                  삭제
                </ActionButton>
              )}
            </div>
          )}
        </div>
      </header>
      <div className={master.content}>
        {detail.error ? <Notice tone="critical">{messageOf(detail.error)}</Notice> : null}
        {generating && (
          <div className={shared.card}>
            <GenerationProgress timetable={timetable} />
          </div>
        )}
        {!generating && timetable && timetable.status !== "DONE" && (
          <Notice tone="warning">
            {timetable.status === "FAILED"
              ? "편성하다가 문제가 생겨 수업을 놓지 못했어요. 새로 편성해 주세요."
              : "시작하기 전에 취소해서 수업을 놓지 않았어요. 새로 편성해 주세요."}
          </Notice>
        )}
        {timetable?.status === "DONE" && detail.data && names && (
          <Result detail={detail.data} termId={term.id} names={names} />
        )}
      </div>
      {dialog === "rename" && timetable && (
        <RenameDialog timetable={timetable} onClose={() => setDialog(undefined)} />
      )}
      {dialog === "delete" && timetable && (
        <ConfirmDialog
          title={`${timetable.name}, 삭제할까요?`}
          confirm="삭제하기"
          cancel="취소"
          pending={deleting.isPending}
          onConfirm={() => deleting.mutate()}
          onCancel={() => setDialog(undefined)}
        >
          {deleting.error ? messageOf(deleting.error) : "삭제하면 되돌릴 수 없어요."}
        </ConfirmDialog>
      )}
    </>
  );
}

function Result(props: { detail: Detail; termId: string; names: Omit<Names, "lessons"> }) {
  const { lessons, violations, warnings } = props.detail;
  // 편성한 뒤에 기초 자료에서 지운 수업도 이름을 알 수 있게 시간표에 있는 수업을 쓴다.
  const names: Names = {
    ...props.names,
    lessons: lessons.map((lesson) => ({ ...lesson, id: lesson.sourceLessonId })),
  };
  const schedule = useSchedule(props.termId).data;
  const [view, setView] = useState<View>("class");
  const [picked, setPicked] = useState<string>();
  const targets = targetsOf(lessons, view, names);
  const index = Math.max(
    0,
    targets.findIndex((target) => target.value === picked),
  );
  const target = targets[index];

  /** 문제가 있는 학급, 교사, 교실의 시간표로 옮긴다. */
  const show = (issue: Issue) => {
    const lesson = names.lessons.find((item) => item.id === issue.lessonIds[0]);
    const next: [View, string | null | undefined] = issue.teacherId
      ? ["teacher", issue.teacherId]
      : issue.roomId
        ? ["room", issue.roomId]
        : ["class", issue.classId ?? lesson?.classIds[0]];
    if (!next[1]) return;
    setView(next[0]);
    setPicked(next[1]);
  };
  const step = (offset: number) => setPicked(targets[index + offset]?.value);

  return (
    <div className={styles.layout}>
      <section className={shared.card} aria-label={`${target?.label ?? ""} 시간표`}>
        <div className={styles.tools}>
          <div className={styles.views}>
            <SegmentedControl.Root
              aria-label="보기 방식"
              value={view}
              onValueChange={(next) => {
                setView(next as View);
                setPicked(undefined);
              }}
            >
              <SegmentedControl.Indicator />
              {VIEWS.map(([value, label]) => (
                <SegmentedControl.Item key={value} value={value}>
                  <SegmentedControl.ItemHiddenInput />
                  {label}
                </SegmentedControl.Item>
              ))}
            </SegmentedControl.Root>
          </div>
          {target && (
            <div className={styles.target}>
              <ActionButton
                variant="ghost"
                size="small"
                layout="iconOnly"
                aria-label="이전"
                disabled={index === 0}
                onClick={() => step(-1)}
              >
                <Icon svg={<IconChevronLeftLine />} />
              </ActionButton>
              <Picker
                size="medium"
                aria-label="시간표 고르기"
                value={target.value}
                options={targets}
                onValueChange={setPicked}
              />
              <ActionButton
                variant="ghost"
                size="small"
                layout="iconOnly"
                aria-label="다음"
                disabled={index === targets.length - 1}
                onClick={() => step(1)}
              >
                <Icon svg={<IconChevronRightLine />} />
              </ActionButton>
            </div>
          )}
        </div>
        {target && schedule ? (
          <WeekGrid
            cells={cellsOf(lessons, view, target.value, names)}
            periods={schedule.periods}
            periodsByDay={periodsByDay(schedule, view, target.value, names.classes)}
            violations={violations}
          />
        ) : (
          <p className={`t5Regular ${shared.empty}`}>보여줄 수업이 없어요.</p>
        )}
      </section>
      <section className={shared.card} aria-label="공개 전 확인">
        <h2 className="t6Bold">공개 전 확인</h2>
        {violations.length === 0 ? (
          <Callout.Root tone="positive">
            <PrefixIcon svg={<IconCheckmarkCircleFill />} />
            <Callout.Content>
              <Callout.Description>꼭 지킬 조건을 모두 지켰어요.</Callout.Description>
            </Callout.Content>
          </Callout.Root>
        ) : (
          <Issues
            title="꼭 고쳐야 해요"
            tone="critical"
            issues={violations}
            names={names}
            onShow={show}
          />
        )}
        {warnings.length > 0 && (
          <Issues
            title="살펴봐 주세요"
            tone="warning"
            issues={warnings}
            names={names}
            onShow={show}
          />
        )}
      </section>
    </div>
  );
}

function Issues(props: {
  title: string;
  tone: "critical" | "warning";
  issues: Issue[];
  names: Names;
  onShow: (issue: Issue) => void;
}) {
  const items = new Map(props.issues.map((issue) => [issueText(issue, props.names), issue]));
  const sorted = [...items].sort(([a], [b]) => a.localeCompare(b, "ko", { numeric: true }));
  return (
    <div className={styles.issues} data-tone={props.tone}>
      <h3 className="t5Bold">
        {props.title} <span className="muted">{sorted.length}</span>
      </h3>
      <ul>
        {sorted.map(([text, issue]) => (
          <li key={text}>
            <button type="button" className="t4Regular" onClick={() => props.onShow(issue)}>
              {text}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
