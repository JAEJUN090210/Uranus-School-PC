import {
  IconCheckmarkCircleFill,
  IconChevronLeftLine,
  IconChevronRightLine,
} from "@karrotmarket/react-monochrome-icon";
import { ActionButton, Callout, Icon, PrefixIcon, SegmentedControl } from "@seed-design/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ConfirmDialog } from "@uranus/shared/components/ConfirmDialog";
import { Notice } from "@uranus/shared/components/Notice";
import { Picker } from "@uranus/shared/components/SelectField";
import { useToast } from "@uranus/shared/components/Toast";
import { useState } from "react";
import { request, saveFile } from "../api";
import { LostChanges, lostChangesOf } from "../changes/LostChanges";
import { type Term, termName, useSchedule } from "../masterData/data";
import { type Issue, issueText, type Names } from "../masterData/issues";
import master from "../masterData/MasterData.module.css";
import shared from "../masterData/RecordScreen.module.css";
import { messageOf } from "../messages";
import {
  type Detail,
  isGenerating,
  type Timetable,
  useNames,
  useTimetable,
  useTimetables,
} from "./data";
import { GenerationProgress } from "./GenerationProgress";
import { cellsOf, periodsByDay, targetsOf, type View } from "./grid";
import { MovePanel } from "./MovePanel";
import { targetOf } from "./moving";
import { PublishDialog, today } from "./PublishDialog";
import { PrintScreen } from "./print/PrintScreen";
import { RegenerateDialog } from "./RegenerateDialog";
import { RenameDialog } from "./RenameDialog";
import { StatusBadge } from "./TimetableList";
import styles from "./TimetableScreen.module.css";
import { type Moving, useMoving } from "./useMoving";
import { WeekGrid } from "./WeekGrid";

const VIEWS: [View, string][] = [
  ["class", "학급"],
  ["teacher", "교사"],
  ["room", "교실"],
];

/** 보고 있는 시간표. picked가 없으면 첫 번째를 보여준다. */
export interface Shown {
  view: View;
  picked: string | undefined;
}

type DialogName = "rename" | "delete" | "publish" | "unpublish" | "regenerate";

/** 파일 이름에 쓸 수 없는 글자를 바꾼다. */
const fileName = (name: string) => `${name.replace(/[\\/:*?"<>|]/g, "_")}.xlsx`;

/** 시간표 하나를 보고, 고치고, 공개한다. */
export function TimetableScreen(props: {
  id: string;
  term: Term;
  onBack: () => void;
  onOpen: (id: string) => void;
  onFix: () => void;
}) {
  const { id, term, onBack } = props;
  const detail = useTimetable(id);
  // 진행 상태는 목록과 함께 새로 고친다.
  const list = useTimetables(term.id).data;
  const timetable = list?.find((item) => item.id === id) ?? detail.data?.timetable;
  const names = useNames(term.id);
  const moving = useMoving(id, detail.data);
  const [dialog, setDialog] = useState<DialogName>();
  const [shown, setShown] = useState<Shown>({ view: "class", picked: undefined });
  const [printing, setPrinting] = useState(false);
  const close = () => setDialog(undefined);
  const toast = useToast();
  const queries = useQueryClient();
  const onError = (error: unknown) => toast(messageOf(error), "critical");

  const deleting = useMutation({
    mutationFn: () => request<null>("DELETE", `/admin/timetables/${id}`),
    onSuccess: async () => {
      onBack();
      await queries.invalidateQueries();
      toast(`${timetable?.name} 삭제했어요`);
    },
  });
  const unpublishing = useMutation({
    // 취소될 변경을 보여준 뒤 다시 누르면 함께 취소한다.
    mutationFn: (cancelChanges: boolean) =>
      request<Timetable>(
        "DELETE",
        `/admin/timetables/${id}/publication${cancelChanges ? "?cancelChanges=true" : ""}`,
      ),
    onSuccess: async () => {
      await queries.invalidateQueries();
      close();
      toast("공개를 취소했어요");
    },
  });
  const lost = lostChangesOf(unpublishing.error);
  const copying = useMutation({
    mutationFn: () =>
      request<Timetable>("POST", `/admin/timetables/${id}/copy`, {
        name: copyName(
          timetable?.name ?? "",
          (list ?? []).map((item) => item.name),
        ),
      }),
    onSuccess: async (copy) => {
      await queries.invalidateQueries();
      props.onOpen(copy.id);
      toast(`${copy.name} 시간표를 만들었어요`);
    },
    onError,
  });
  const exporting = useMutation({
    mutationFn: () =>
      saveFile(`/admin/timetables/${id}/excel`, fileName(timetable?.name ?? "시간표")),
    onSuccess: (saved) => saved && toast("엑셀 파일을 저장했어요"),
    onError,
  });

  const done = timetable?.status === "DONE";
  const published = timetable?.effectiveFrom ?? undefined;
  const blocked = (detail.data?.violations.length ?? 1) > 0;

  if (printing && detail.data && names) {
    return (
      <PrintScreen
        detail={detail.data}
        term={term}
        names={names}
        shown={shown}
        onBack={() => setPrinting(false)}
      />
    );
  }

  return (
    <>
      <header className={master.header}>
        <div className={master.title}>
          <div className={styles.name}>
            <button type="button" className={`t4Regular ${styles.back}`} onClick={onBack}>
              {termName(term)} · 시간표 목록
            </button>
            <div className={styles.heading}>
              <h1 className="screenTitle" title={timetable?.name}>
                {timetable?.name}
              </h1>
              {timetable && published && <StatusBadge timetable={timetable} />}
            </div>
          </div>
          {timetable && (
            <div className={styles.buttons}>
              {done && !published && (
                <ActionButton
                  variant="ghost"
                  size="medium"
                  disabled={!moving.canUndo || moving.saving}
                  onClick={moving.undo}
                >
                  되돌리기
                </ActionButton>
              )}
              <ActionButton variant="neutralWeak" size="medium" onClick={() => setDialog("rename")}>
                이름 바꾸기
              </ActionButton>
              {!isGenerating(timetable) && !published && (
                <ActionButton
                  variant="neutralWeak"
                  size="medium"
                  onClick={() => setDialog("delete")}
                >
                  삭제
                </ActionButton>
              )}
              {done && (
                <ActionButton
                  variant="neutralWeak"
                  size="medium"
                  loading={exporting.isPending}
                  onClick={() => exporting.mutate()}
                >
                  엑셀로 받기
                </ActionButton>
              )}
              {done && (
                <ActionButton variant="neutralWeak" size="medium" onClick={() => setPrinting(true)}>
                  인쇄
                </ActionButton>
              )}
              {done && !published && (
                <>
                  <ActionButton
                    variant="neutralWeak"
                    size="medium"
                    onClick={() => setDialog("regenerate")}
                  >
                    다시 편성하기
                  </ActionButton>
                  <ActionButton
                    variant="brandSolid"
                    size="medium"
                    disabled={blocked || moving.saving}
                    onClick={() => setDialog("publish")}
                  >
                    공개하기
                  </ActionButton>
                </>
              )}
              {published && published > today() && (
                <ActionButton
                  variant="neutralWeak"
                  size="medium"
                  onClick={() => setDialog("unpublish")}
                >
                  공개 취소
                </ActionButton>
              )}
              {published && (
                <ActionButton
                  variant="neutralSolid"
                  size="medium"
                  loading={copying.isPending}
                  onClick={() => copying.mutate()}
                >
                  복사해서 고치기
                </ActionButton>
              )}
            </div>
          )}
        </div>
      </header>
      <div className={master.content}>
        {detail.error ? <Notice tone="critical">{messageOf(detail.error)}</Notice> : null}
        {timetable && isGenerating(timetable) && (
          <div className={shared.card}>
            <GenerationProgress timetable={timetable} />
          </div>
        )}
        {(timetable?.status === "FAILED" || timetable?.status === "CANCELLED") && (
          <Notice tone="warning">
            {timetable.status === "FAILED"
              ? "편성하다가 문제가 생겨 수업을 놓지 못했어요. 새로 편성해 주세요."
              : "시작하기 전에 취소해서 수업을 놓지 않았어요. 새로 편성해 주세요."}
          </Notice>
        )}
        {done && detail.data && names && (
          <Result
            detail={detail.data}
            termId={term.id}
            names={names}
            moving={published ? undefined : moving}
            shown={shown}
            onShow={setShown}
          />
        )}
      </div>
      {dialog === "rename" && timetable && <RenameDialog timetable={timetable} onClose={close} />}
      {dialog === "publish" && timetable && (
        <PublishDialog timetable={timetable} term={term} onClose={close} />
      )}
      {dialog === "regenerate" && detail.data && (
        <RegenerateDialog
          detail={detail.data}
          onClose={close}
          onFix={props.onFix}
          onStarted={onBack}
        />
      )}
      {dialog === "delete" && timetable && (
        <ConfirmDialog
          title={`${timetable.name}, 삭제할까요?`}
          confirm="삭제하기"
          cancel="취소"
          pending={deleting.isPending}
          onConfirm={() => deleting.mutate()}
          onCancel={close}
        >
          {deleting.error ? messageOf(deleting.error) : "삭제하면 되돌릴 수 없어요."}
        </ConfirmDialog>
      )}
      {dialog === "unpublish" && timetable && (
        <ConfirmDialog
          title={`${timetable.name}, 공개를 취소할까요?`}
          confirm="공개 취소하기"
          cancel="그대로 두기"
          pending={unpublishing.isPending}
          onConfirm={() => unpublishing.mutate(lost.length > 0)}
          onCancel={() => {
            unpublishing.reset();
            close();
          }}
        >
          {unpublishing.error && lost.length === 0
            ? messageOf(unpublishing.error)
            : "초안으로 돌아가서 다시 고칠 수 있어요."}
          <LostChanges items={lost} />
        </ConfirmDialog>
      )}
    </>
  );
}

/** "1차 초안 수정본"처럼 아직 쓰지 않은 이름. 이름은 50자까지 쓸 수 있다. */
export function copyName(name: string, used: string[]): string {
  const base = `${name.replace(/ 수정본( \d+)?$/, "").slice(0, 40)} 수정본`;
  if (!used.includes(base)) return base;
  for (let number = 2; ; number++) {
    if (!used.includes(`${base} ${number}`)) return `${base} ${number}`;
  }
}

/** moving이 없으면 보기만 한다. */
function Result(props: {
  detail: Detail;
  termId: string;
  names: Omit<Names, "lessons">;
  moving: Moving | undefined;
  shown: Shown;
  onShow: (shown: Shown) => void;
}) {
  const { moving } = props;
  const { lessons, violations, warnings } = props.detail;
  const checkTitle = moving ? "공개 전 확인" : "확인한 내용";
  // 편성한 뒤에 기초 자료에서 지운 수업도 이름을 알 수 있게 시간표에 있는 수업을 쓴다.
  const names: Names = {
    ...props.names,
    lessons: lessons.map((lesson) => ({ ...lesson, id: lesson.sourceLessonId })),
  };
  const schedule = useSchedule(props.termId).data;
  const { view, picked } = props.shown;
  const setPicked = (id: string | undefined) => props.onShow({ view, picked: id });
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
    props.onShow({ view: next[0], picked: next[1] });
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
              onValueChange={(next) => props.onShow({ view: next as View, picked: undefined })}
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
            editing={
              moving && {
                ...moving,
                ready: moving.options !== undefined,
                targetAt: (slot) => {
                  const option = moving.options?.find(
                    (item) => item.slot.day === slot.day && item.slot.period === slot.period,
                  );
                  return option && targetOf(option, lessons, names);
                },
              }
            }
          />
        ) : (
          <p className={`t5Regular ${shared.empty}`}>보여줄 수업이 없어요.</p>
        )}
      </section>
      <div className={styles.side}>
        {moving && <MovePanel moving={moving} lessons={lessons} names={names} />}
        <section className={shared.card} aria-label={checkTitle}>
          <h2 className="t6Bold">{checkTitle}</h2>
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
