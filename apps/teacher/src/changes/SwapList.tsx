import { ActionButton, Badge, Dialog, Portal, ResponsivePair } from "@seed-design/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormField } from "@uranus/shared/components/FormField";
import { Notice } from "@uranus/shared/components/Notice";
import { useToast } from "@uranus/shared/components/Toast";
import { useNow } from "@uranus/shared/useNow";
import { type FormEvent, useState } from "react";
import { request } from "../api";
import master from "../masterData/MasterData.module.css";
import shared from "../masterData/RecordScreen.module.css";
import { messageOf } from "../messages";
import { useMe } from "../session";
import dialogs from "../timetable/Dialogs.module.css";
import { useDirectory } from "../viewing/data";
import styles from "./Changes.module.css";
import { placeOf, type Side } from "./data";
import { isPending, type Status, type Swap, useAllSwaps, useMySwaps } from "./swaps";

const STATUS: Record<
  Status,
  { label: string; tone: "neutral" | "warning" | "informative" | "positive" | "critical" }
> = {
  PEER_PENDING: { label: "상대 확인 대기", tone: "warning" },
  ADMIN_PENDING: { label: "관리자 승인 대기", tone: "informative" },
  APPLIED: { label: "반영됨", tone: "positive" },
  REJECTED: { label: "거절됨", tone: "critical" },
  RETURNED: { label: "반려됨", tone: "critical" },
  CANCELLED: { label: "취소됨", tone: "neutral" },
  EXPIRED: { label: "기한 지남", tone: "neutral" },
};

/** 받은 요청과 보낸 요청. 관리자에게는 승인할 요청과 학교의 모든 교체도 보여준다. */
export function Swaps() {
  const admin = useMe().role === "SCHOOL_ADMIN";
  const teacherId = useDirectory().data?.teacherId;
  const mine = useMySwaps();
  const all = useAllSwaps();
  const [picked, setPicked] = useState<string>();

  const own = mine.data ?? [];
  const every = all.data ?? [];
  const selected = [...own, ...every].find((swap) => swap.id === picked);
  const error = mine.error ?? all.error;
  const loaded = mine.data && (!admin || all.data);

  const sections: [string, string, Swap[]][] = [
    ...(admin
      ? [
          [
            "승인할 요청",
            "승인할 요청이 없어요.",
            every.filter((swap) => swap.status === "ADMIN_PENDING"),
          ] as [string, string, Swap[]],
        ]
      : []),
    // 수업을 맡지 않은 관리자는 자신의 요청이 없다.
    ...(teacherId
      ? ([
          [
            "받은 요청",
            "받은 요청이 없어요.",
            own.filter((swap) => swap.peer.teacher.id === teacherId),
          ],
          [
            "보낸 요청",
            "내 시간표에서 수업을 누르면 교체를 요청할 수 있어요.",
            own.filter((swap) => swap.requester.teacher.id === teacherId),
          ],
        ] as [string, string, Swap[]][])
      : []),
    ...(admin
      ? [
          [
            "학교의 다른 교체",
            "최근 4주 동안 교체가 없어요.",
            every.filter((swap) => swap.status !== "ADMIN_PENDING"),
          ] as [string, string, Swap[]],
        ]
      : []),
  ];

  return (
    <>
      <header className={master.header}>
        <div className={master.title}>
          <h1 className="screenTitle">수업 교체</h1>
        </div>
      </header>
      <div className={master.content}>
        {error ? <Notice tone="critical">{messageOf(error)}</Notice> : null}
        <div className={shared.layout}>
          <div className={styles.lists}>
            {loaded &&
              sections.map(([title, empty, items]) => (
                <section key={title} className={shared.card} aria-label={title}>
                  <h2 className="t6Bold">{title}</h2>
                  {items.length === 0 ? (
                    <p className="t4Regular muted">{empty}</p>
                  ) : (
                    <SwapTable items={items} picked={picked} onPick={setPicked} />
                  )}
                </section>
              ))}
          </div>
          <section className={shared.card} aria-label="교체 내용">
            {selected ? (
              <SwapDetail key={selected.id} swap={selected} teacherId={teacherId} admin={admin} />
            ) : (
              <>
                <h2 className="t6Bold">교체 내용</h2>
                <p className="t4Regular muted">왼쪽에서 요청을 고르면 내용을 볼 수 있어요.</p>
              </>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

function SwapTable(props: {
  items: Swap[];
  picked: string | undefined;
  onPick: (id: string) => void;
}) {
  return (
    <table className={shared.table}>
      <thead>
        <tr>
          {["요청한 교사", "상대 교사", "학급", "상태"].map((header) => (
            <th key={header} scope="col" className="t3Medium">
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {props.items.map((swap) => (
          <tr key={swap.id} data-selected={swap.id === props.picked ? "" : undefined}>
            <th scope="row">
              <button
                type="button"
                className={`${shared.pick} ${styles.side}`}
                onClick={() => props.onPick(swap.id)}
              >
                <SideText side={swap.requester} />
              </button>
            </th>
            <td className={styles.side}>
              <SideText side={swap.peer} />
            </td>
            <td className="t4Regular">{swap.requester.classes.join(", ")}</td>
            <td>
              <StatusBadge status={swap.status} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SideText({ side }: { side: Side }) {
  return (
    <>
      <span className="t4Bold">
        {side.teacher.name} {side.lesson}
      </span>
      <span className="t3Regular muted">{placeOf(side)}</span>
    </>
  );
}

function StatusBadge({ status }: { status: Status }) {
  const { label, tone } = STATUS[status];
  return (
    <Badge.Root variant="weak" size="large" tone={tone}>
      <Badge.Label>{label}</Badge.Label>
    </Badge.Root>
  );
}

type Action = "acceptance" | "rejection" | "withdrawal" | "approval" | "return" | "cancellation";

/** 이유를 물은 뒤에 하는 일. */
const ASKING: Partial<Record<Action, { title: string; text: string; confirm: string }>> = {
  rejection: {
    title: "요청을 거절할까요?",
    text: "요청한 선생님이 이유를 볼 수 있어요.",
    confirm: "거절하기",
  },
  return: {
    title: "요청을 반려할까요?",
    text: "두 선생님이 이유를 볼 수 있어요.",
    confirm: "반려하기",
  },
  cancellation: {
    title: "교체를 되돌릴까요?",
    text: "두 수업이 원래 시간으로 돌아가요.",
    confirm: "되돌리기",
  },
};

const DONE: Partial<Record<Action, string>> = {
  rejection: "요청을 거절했어요",
  withdrawal: "요청을 취소했어요",
  return: "요청을 반려했어요",
  cancellation: "교체를 되돌렸어요",
};

function SwapDetail(props: { swap: Swap; teacherId: string | null | undefined; admin: boolean }) {
  const { swap, teacherId, admin } = props;
  const now = useNow();
  const toast = useToast();
  const queries = useQueryClient();
  const [asking, setAsking] = useState<Action>();
  const received = swap.peer.teacher.id === teacherId;
  const sent = swap.requester.teacher.id === teacherId;

  const acting = useMutation({
    mutationFn: ({ action, note }: { action: Action; note?: string }) => {
      const role = ["approval", "return", "cancellation"].includes(action) ? "admin" : "teacher";
      return request<Swap>(
        "POST",
        `/${role}/swaps/${swap.id}/${action}`,
        ASKING[action] ? { note: note ?? "" } : undefined,
      );
    },
    onSuccess: async (saved, { action }) => {
      setAsking(undefined);
      await queries.invalidateQueries();
      if (DONE[action]) return toast(DONE[action]);
      // 수락하거나 승인했는데 그사이 시간표가 바뀌었으면 서버가 취소한다.
      if (saved.status === "CANCELLED") {
        return toast("그사이 시간표가 바뀌어서 교체하지 못했어요", "critical");
      }
      toast(
        saved.status === "APPLIED"
          ? "교체를 시간표에 반영했어요"
          : "수락했어요. 관리자가 승인하면 시간표에 반영돼요",
      );
    },
    onError: () => queries.invalidateQueries(),
  });
  const act = (action: Action) => {
    acting.reset();
    if (ASKING[action]) setAsking(action);
    else acting.mutate({ action });
  };

  const [secondary, primary]: [[Action, string]?, [Action, string]?] =
    received && swap.status === "PEER_PENDING"
      ? [
          ["rejection", "거절하기"],
          ["acceptance", "수락하기"],
        ]
      : admin && swap.status === "ADMIN_PENDING"
        ? [
            ["return", "반려하기"],
            ["approval", "승인하기"],
          ]
        : sent && isPending(swap)
          ? [["withdrawal", "요청 취소"]]
          : admin && swap.status === "APPLIED" && new Date(swap.expiresAt) > now
            ? [["cancellation", "교체 되돌리기"]]
            : [];
  // 요청한 관리자가 직접 승인할 수도, 취소할 수도 있다.
  const withdrawable = primary && sent && isPending(swap);

  return (
    <>
      <div className={styles.heading}>
        <h2 className="t6Bold">교체 내용</h2>
        <StatusBadge status={swap.status} />
      </div>
      <dl className={`t4Regular ${styles.details}`}>
        {[swap.requester, swap.peer].map((side, index) => (
          <div key={side.blockId} className={styles.pair}>
            <dt>{index === 0 ? "요청한 교사" : "상대 교사"}</dt>
            <dd>
              {side.teacher.name} · {side.classes.join(", ")} {side.lesson}
              <br />
              {placeOf(side)} → {placeOf(index === 0 ? swap.peer : swap.requester)}
            </dd>
          </div>
        ))}
        <div className={styles.pair}>
          <dt>사유</dt>
          <dd>{swap.reason}</dd>
        </div>
        {swap.note && (
          <div className={styles.pair}>
            <dt>{swap.status === "CANCELLED" ? "취소한 이유" : "이유"}</dt>
            <dd>{swap.note}</dd>
          </div>
        )}
      </dl>
      {acting.error && !asking ? <Notice tone="critical">{messageOf(acting.error)}</Notice> : null}
      {(secondary || primary) && (
        <div className={shared.actions}>
          {withdrawable && (
            <ActionButton
              variant="neutralWeak"
              size="large"
              disabled={acting.isPending}
              onClick={() => act("withdrawal")}
            >
              요청 취소
            </ActionButton>
          )}
          {secondary && (
            <ActionButton
              variant="neutralWeak"
              size="large"
              disabled={acting.isPending}
              onClick={() => act(secondary[0])}
            >
              {secondary[1]}
            </ActionButton>
          )}
          {primary && (
            <ActionButton
              variant="brandSolid"
              size="large"
              loading={acting.isPending}
              onClick={() => act(primary[0])}
            >
              {primary[1]}
            </ActionButton>
          )}
        </div>
      )}
      {asking && (
        <NoteDialog
          {...(ASKING[asking] as { title: string; text: string; confirm: string })}
          error={acting.error ? undoError(acting.error) : undefined}
          pending={acting.isPending}
          onConfirm={(note) => acting.mutate({ action: asking, note })}
          onClose={() => {
            acting.reset();
            setAsking(undefined);
          }}
        />
      )}
    </>
  );
}

/** 되돌릴 때는 원래 시간에 새로 맡은 수업이 있어서 안 될 수 있다. */
const undoError = (error: unknown) =>
  (error as { code?: string }).code === "NOT_SWAPPABLE"
    ? "원래 시간에 새로 맡은 수업이 있어서 되돌릴 수 없어요."
    : messageOf(error);

export function NoteDialog(props: {
  title: string;
  text: string;
  confirm: string;
  error: string | undefined;
  pending: boolean;
  onConfirm: (note: string) => void;
  onClose: () => void;
}) {
  const [note, setNote] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!props.pending) props.onConfirm(note.trim());
  };
  return (
    <Dialog.Root open onOpenChange={(open) => !open && !props.pending && props.onClose()}>
      <Portal>
        <Dialog.Positioner>
          <Dialog.Backdrop />
          <Dialog.Content asChild>
            <form className={dialogs.dialog} onSubmit={submit} noValidate>
              <Dialog.Header>
                <Dialog.Title>{props.title}</Dialog.Title>
                <Dialog.Description>{props.text}</Dialog.Description>
              </Dialog.Header>
              <Dialog.Body>
                <FormField
                  label="이유"
                  maxLength={200}
                  value={note}
                  onValueChange={setNote}
                  description="쓰지 않아도 돼요."
                  error={props.error}
                />
              </Dialog.Body>
              <Dialog.Footer>
                <ResponsivePair gap="x2">
                  <ActionButton
                    type="button"
                    variant="neutralWeak"
                    size="medium"
                    disabled={props.pending}
                    onClick={props.onClose}
                  >
                    그만두기
                  </ActionButton>
                  <ActionButton
                    type="submit"
                    variant="neutralSolid"
                    size="medium"
                    loading={props.pending}
                  >
                    {props.confirm}
                  </ActionButton>
                </ResponsivePair>
              </Dialog.Footer>
            </form>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
