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
import { type Item, useAllItems, useMyItems } from "./requests";
import { isPending, type Status } from "./swaps";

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

const SECTIONS = {
  approving: { title: "승인할 요청", empty: "승인할 요청이 없어요." },
  received: { title: "받은 요청", empty: "받은 요청이 없어요." },
  sent: {
    title: "보낸 요청",
    empty: "내 시간표에서 수업이나 빈칸을 누르면 교체, 대강, 보강을 신청할 수 있어요.",
  },
  others: { title: "학교의 다른 요청", empty: "최근 4주 동안 다른 요청이 없어요." },
};

/** 교체, 대강, 보강의 요청. 관리자에게는 승인할 요청과 학교의 모든 요청도 보여준다. */
export function Requests() {
  const admin = useMe().role === "SCHOOL_ADMIN";
  const teacherId = useDirectory().data?.teacherId;
  const mine = useMyItems();
  const all = useAllItems();
  const [picked, setPicked] = useState<string>();

  const own = mine.data ?? [];
  const every = all.data ?? [];
  const selected = [...own, ...every].find((item) => item.id === picked);
  const error = mine.error ?? all.error;
  const loaded = mine.data && (!admin || all.data);

  const lists: [keyof typeof SECTIONS, Item[], boolean][] = [
    ["approving", every.filter((item) => item.status === "ADMIN_PENDING"), admin],
    // 수업을 맡지 않은 관리자는 자신의 요청이 없다.
    ["received", own.filter((item) => item.peer?.id === teacherId), Boolean(teacherId)],
    ["sent", own.filter((item) => item.requester.id === teacherId), Boolean(teacherId)],
    ["others", every.filter((item) => item.status !== "ADMIN_PENDING"), admin],
  ];

  return (
    <>
      <header className={master.header}>
        <div className={master.title}>
          <h1 className="screenTitle">교체·신청</h1>
        </div>
      </header>
      <div className={master.content}>
        {error ? <Notice tone="critical">{messageOf(error)}</Notice> : null}
        <div className={shared.layout}>
          <div className={styles.lists}>
            {loaded &&
              lists
                .filter(([, , shown]) => shown)
                .map(([name, items]) => (
                  <section key={name} className={shared.card} aria-label={SECTIONS[name].title}>
                    <h2 className="t6Bold">{SECTIONS[name].title}</h2>
                    {items.length === 0 ? (
                      <p className="t4Regular muted">{SECTIONS[name].empty}</p>
                    ) : (
                      <RequestTable items={items} picked={picked} onPick={setPicked} />
                    )}
                  </section>
                ))}
          </div>
          <section className={shared.card} aria-label="요청 내용">
            {selected ? (
              <RequestDetail
                key={selected.id}
                item={selected}
                teacherId={teacherId}
                admin={admin}
              />
            ) : (
              <>
                <h2 className="t6Bold">요청 내용</h2>
                <p className="t4Regular muted">왼쪽에서 요청을 고르면 내용을 볼 수 있어요.</p>
              </>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

function RequestTable(props: {
  items: Item[];
  picked: string | undefined;
  onPick: (id: string) => void;
}) {
  return (
    <table className={`${shared.table} ${styles.requests}`}>
      <thead>
        <tr>
          {["종류", "요청한 교사", "상대 교사", "학급", "상태"].map((header) => (
            <th key={header} scope="col" className="t3Medium">
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {props.items.map((item) => (
          <tr key={item.id} data-selected={item.id === props.picked ? "" : undefined}>
            <td className="t4Regular">{item.kind}</td>
            <th scope="row">
              <button
                type="button"
                className={`${shared.pick} ${styles.side}`}
                onClick={() => props.onPick(item.id)}
              >
                <SideText name={item.requester.name} {...item.mine} />
              </button>
            </th>
            <td className={styles.side}>
              {item.peer && <SideText name={item.peer.name} {...item.theirs} />}
            </td>
            <td className="t4Regular">{item.classes}</td>
            <td>
              <StatusBadge status={item.status} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SideText(props: { name: string; lesson?: string; place?: string }) {
  return (
    <>
      <span className="t4Bold">{[props.name, props.lesson].filter(Boolean).join(" ")}</span>
      {props.place && <span className="t3Regular muted">{props.place}</span>}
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
    text: "요청과 관련된 선생님이 이유를 볼 수 있어요.",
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

function RequestDetail(props: {
  item: Item;
  teacherId: string | null | undefined;
  admin: boolean;
}) {
  const { item, teacherId, admin } = props;
  const now = useNow();
  const toast = useToast();
  const queries = useQueryClient();
  const [asking, setAsking] = useState<Action>();
  const received = item.peer?.id === teacherId;
  const sent = item.requester.id === teacherId;

  const acting = useMutation({
    mutationFn: ({ action, note }: { action: Action; note?: string }) => {
      const role = ["approval", "return", "cancellation"].includes(action) ? "admin" : "teacher";
      return request<{ status: Status }>(
        "POST",
        `/${role}/${item.path}/${item.id}/${action}`,
        ASKING[action] ? { note: note ?? "" } : undefined,
      );
    },
    onSuccess: async (saved, { action }) => {
      setAsking(undefined);
      await queries.invalidateQueries();
      if (DONE[action]) return toast(DONE[action]);
      // 수락하거나 승인했는데 그사이 시간표가 바뀌었으면 서버가 취소한다.
      if (saved.status === "CANCELLED") {
        return toast(
          `그사이 시간표가 바뀌어서 ${item.kind === "교체" ? "교체하지" : "반영하지"} 못했어요`,
          "critical",
        );
      }
      toast(
        saved.status === "APPLIED"
          ? `${item.kind}${item.kind === "교체" ? "를" : "을"} 시간표에 반영했어요`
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
    received && item.status === "PEER_PENDING"
      ? [
          ["rejection", "거절하기"],
          ["acceptance", "수락하기"],
        ]
      : admin && item.status === "ADMIN_PENDING"
        ? [
            ["return", "반려하기"],
            ["approval", "승인하기"],
          ]
        : sent && isPending(item)
          ? [["withdrawal", "요청 취소"]]
          : admin &&
              item.kind === "교체" &&
              item.status === "APPLIED" &&
              new Date(item.expiresAt) > now
            ? [["cancellation", "교체 되돌리기"]]
            : [];
  // 요청한 관리자가 직접 승인할 수도, 취소할 수도 있다.
  const withdrawable = primary && sent && isPending(item);

  return (
    <>
      <div className={styles.heading}>
        <h2 className="t6Bold">{item.kind} 내용</h2>
        <StatusBadge status={item.status} />
      </div>
      <dl className={`t4Regular ${styles.details}`}>
        {item.details.map(({ label, lines }) => (
          <div key={label} className={styles.pair}>
            <dt>{label}</dt>
            <dd>
              {lines.map((line) => (
                <div key={line}>{line}</div>
              ))}
            </dd>
          </div>
        ))}
        <div className={styles.pair}>
          <dt>사유</dt>
          <dd>{item.reason}</dd>
        </div>
        {item.note && (
          <div className={styles.pair}>
            <dt>{item.status === "CANCELLED" ? "취소한 이유" : "이유"}</dt>
            <dd>{item.note}</dd>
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
