import { useEffect, useState } from "react";
import { checkUpdate, hasUnsaved, installUpdate } from "../desktop";
import { ConfirmDialog } from "./ConfirmDialog";
import { Notice } from "./Notice";

const CHECK_EVERY = 6 * 60 * 60 * 1000;

/** 앱을 켤 때와 6시간마다 새 버전을 확인해 업데이트할지 묻는다. 나중에 하기로 한 버전은 다시 켤 때까지 묻지 않는다. */
export function UpdatePrompt() {
  const [found, setFound] = useState<string>();
  const [skipped, setSkipped] = useState<string>();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    // 연결이 끊겼으면 다음에 다시 확인한다.
    const check = () =>
      checkUpdate().then(
        (version) => setFound(version ?? undefined),
        () => {},
      );
    check();
    const timer = setInterval(check, CHECK_EVERY);
    return () => clearInterval(timer);
  }, []);

  if (!found || found === skipped) return null;
  const install = async () => {
    setPending(true);
    setFailed(false);
    try {
      await installUpdate();
    } catch {
      setPending(false);
      setFailed(true);
    }
  };
  const unsaved = hasUnsaved();
  return (
    <ConfirmDialog
      title="새 버전이 있어요"
      confirm={unsaved ? "저장하지 않고 업데이트하기" : "업데이트하기"}
      cancel="나중에"
      tone={unsaved ? "critical" : "neutral"}
      pending={pending}
      onConfirm={install}
      onCancel={() => setSkipped(found)}
    >
      <p>업데이트하면 앱이 다시 켜져요.</p>
      {unsaved && <p>저장하지 않은 내용은 사라져요.</p>}
      {failed && (
        <Notice tone="critical">
          업데이트하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.
        </Notice>
      )}
    </ConfirmDialog>
  );
}
