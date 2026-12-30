import { ActionButton } from "@seed-design/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ConfirmDialog } from "@uranus/shared/components/ConfirmDialog";
import { Disconnected } from "@uranus/shared/components/Disconnected";
import { Notice as Alert } from "@uranus/shared/components/Notice";
import { NoticeArticle, NoticeList } from "@uranus/shared/components/Notices";
import { useToast } from "@uranus/shared/components/Toast";
import { isNetworkError } from "@uranus/shared/errors";
import type { Notice } from "@uranus/shared/notices";
import { useNow } from "@uranus/shared/useNow";
import { useEffect, useState } from "react";
import { openLink, request } from "../api";
import { useGuard } from "../components/UnsavedGuard";
import master from "../masterData/MasterData.module.css";
import shared from "../masterData/RecordScreen.module.css";
import { messageOf } from "../messages";
import { useSession } from "../session";
import { useMyReadNotices, useNotices } from "./data";
import { NoticeForm } from "./NoticeForm";
import styles from "./Notices.module.css";

type View =
  { name: "read"; id: string | undefined } | { name: "write" } | { name: "edit"; id: string };

/** 이번 학기의 공지를 보고 쓴다. */
export function Notices() {
  const { reconnect } = useSession();
  const now = useNow();
  const notices = useNotices();
  const { isRead, markRead } = useMyReadNotices(notices.data);
  const [view, setView] = useState<View>({ name: "read", id: undefined });
  const { leave } = useGuard();

  const selected =
    view.name === "write" ? undefined : notices.data?.find((notice) => notice.id === view.id);
  useEffect(() => {
    if (selected) markRead(selected);
  });
  const disconnected = reconnect !== undefined || isNetworkError(notices.error);
  const read = (id: string | undefined) => setView({ name: "read", id });

  return (
    <>
      <header className={master.header}>
        <div className={master.title}>
          <h1 className="screenTitle">공지</h1>
          <ActionButton
            variant="neutralWeak"
            size="medium"
            disabled={disconnected || view.name === "write"}
            onClick={() => leave(() => setView({ name: "write" }))}
          >
            공지 쓰기
          </ActionButton>
        </div>
      </header>
      <div className={master.content}>
        {disconnected && (
          <Disconnected
            what="공지"
            at={notices.data ? notices.dataUpdatedAt : undefined}
            now={now}
            retry={reconnect ?? (() => notices.refetch())}
          />
        )}
        {notices.error && !disconnected ? (
          <Alert tone="critical">{messageOf(notices.error)}</Alert>
        ) : null}
        <div className={styles.layout}>
          <section className={shared.card} aria-label="공지 목록">
            {notices.data?.length === 0 && (
              <p className={`t5Regular ${shared.empty}`}>이번 학기에 쓴 공지가 없어요.</p>
            )}
            {notices.data && (
              <NoticeList
                notices={notices.data}
                picked={selected?.id}
                isRead={isRead}
                now={now}
                onPick={(notice) => leave(() => read(notice.id))}
              />
            )}
          </section>
          <section
            className={shared.card}
            aria-label={view.name === "read" ? "공지 내용" : "공지 쓰기"}
          >
            {view.name === "write" && (
              <NoticeForm
                key="write"
                notice={undefined}
                onSaved={read}
                onCancel={() => read(undefined)}
              />
            )}
            {view.name === "edit" && selected && (
              <NoticeForm
                key={selected.id}
                notice={selected}
                onSaved={read}
                onCancel={() => read(selected.id)}
              />
            )}
            {view.name === "read" &&
              (selected ? (
                <>
                  <NoticeArticle notice={selected} now={now} onOpenLink={openLink} />
                  {!disconnected && (
                    <Actions
                      key={selected.id}
                      notice={selected}
                      onEdit={() => setView({ name: "edit", id: selected.id })}
                    />
                  )}
                </>
              ) : (
                <p className={`t5Regular ${shared.empty}`}>
                  왼쪽에서 공지를 고르면 내용을 볼 수 있어요.
                </p>
              ))}
          </section>
        </div>
      </div>
    </>
  );
}

/** 쓴 사람은 고치고 지울 수 있고, 관리자는 고정하고 지울 수 있다. */
function Actions({ notice, onEdit }: { notice: Notice; onEdit: () => void }) {
  const admin = useSession().me.role === "SCHOOL_ADMIN";
  const [deleting, setDeleting] = useState(false);
  const toast = useToast();
  const queries = useQueryClient();
  const pin = useMutation({
    mutationFn: () =>
      request<Notice>("PUT", `/admin/notices/${notice.id}/pin`, { pinned: !notice.pinned }),
    onSuccess: async (saved) => {
      await queries.invalidateQueries();
      toast(saved.pinned ? "공지를 위에 고정했어요" : "고정을 풀었어요");
    },
    onError: (error) => toast(messageOf(error), "critical"),
  });
  const remove = useMutation({
    mutationFn: () => request<null>("DELETE", `/teacher/notices/${notice.id}`),
    onSuccess: async () => {
      await queries.invalidateQueries();
      toast("공지를 삭제했어요");
    },
  });
  if (!admin && !notice.mine) return null;
  return (
    <div className={styles.buttons}>
      {admin && (
        <ActionButton
          variant="neutralWeak"
          size="medium"
          loading={pin.isPending}
          onClick={() => pin.mutate()}
        >
          {notice.pinned ? "고정 풀기" : "위에 고정하기"}
        </ActionButton>
      )}
      {notice.mine && (
        <ActionButton variant="neutralWeak" size="medium" onClick={onEdit}>
          고치기
        </ActionButton>
      )}
      <ActionButton variant="neutralWeak" size="medium" onClick={() => setDeleting(true)}>
        삭제
      </ActionButton>
      {deleting && (
        <ConfirmDialog
          title="공지를 삭제할까요?"
          confirm="삭제하기"
          cancel="취소"
          pending={remove.isPending}
          onConfirm={() => remove.mutate()}
          onCancel={() => {
            remove.reset();
            setDeleting(false);
          }}
        >
          {remove.error ? messageOf(remove.error) : "삭제하면 되돌릴 수 없어요."}
        </ConfirmDialog>
      )}
    </div>
  );
}
