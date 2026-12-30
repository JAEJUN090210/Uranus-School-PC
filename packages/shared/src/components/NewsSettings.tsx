import { ActionButton, Dialog, Portal, ResponsivePair } from "@seed-design/react";
import { type FormEvent, useEffect, useState } from "react";
import { autostart } from "../desktop";
import { type NewsSettings, newsSettings } from "../news";
import { CheckField } from "./CheckField";
import { ConfirmDialog } from "./ConfirmDialog";
import styles from "./NewsSettings.module.css";
import { Notice } from "./Notice";
import { useToast } from "./Toast";

/** 받을 알림과 자동 실행을 정한다. */
export function NewsSettingsDialog(props: {
  /** 이 앱에서 고를 수 있는 알림과 이름. */
  kinds: [keyof NewsSettings, string][];
  onClose: () => void;
}) {
  const toast = useToast();
  const [settings, setSettings] = useState(newsSettings.load);
  /** 확인하기 전이면 undefined이다. */
  const [starts, setStarts] = useState<boolean>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    autostart().then(setStarts, () => {});
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      if (starts !== undefined) await autostart(starts);
    } catch {
      return setFailed(true);
    }
    newsSettings.save(settings);
    toast("알림 설정을 저장했어요");
    props.onClose();
  };
  return (
    <Dialog.Root open onOpenChange={(open) => !open && props.onClose()}>
      <Portal>
        <Dialog.Positioner>
          <Dialog.Backdrop />
          <Dialog.Content asChild>
            <form className={styles.dialog} onSubmit={submit}>
              <Dialog.Header>
                <Dialog.Title>알림 설정</Dialog.Title>
                <Dialog.Description>이 컴퓨터에만 적용돼요.</Dialog.Description>
              </Dialog.Header>
              <Dialog.Body className={styles.body}>
                {props.kinds.map(([kind, label]) => (
                  <CheckField
                    key={kind}
                    label={label}
                    checked={settings[kind]}
                    onCheckedChange={(checked) => setSettings({ ...settings, [kind]: checked })}
                  />
                ))}
                <CheckField
                  label="컴퓨터를 켤 때 함께 시작하기"
                  checked={starts ?? false}
                  onCheckedChange={setStarts}
                />
                {failed && (
                  <Notice tone="critical">
                    자동 실행을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.
                  </Notice>
                )}
              </Dialog.Body>
              <Dialog.Footer>
                <ResponsivePair gap="x2">
                  <ActionButton
                    type="button"
                    variant="neutralWeak"
                    size="medium"
                    onClick={props.onClose}
                  >
                    취소
                  </ActionButton>
                  <ActionButton type="submit" variant="neutralSolid" size="medium">
                    저장하기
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

const ASKED = "autostart-asked";

/** 컴퓨터를 켤 때 함께 시작할지 처음에 한 번만 묻는다. */
export function AutostartPrompt() {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (localStorage.getItem(ASKED)) return;
    autostart().then(
      (enabled) => setAsking(enabled === false),
      () => {},
    );
  }, []);
  if (!asking) return null;
  const answer = (enabled: boolean) => {
    localStorage.setItem(ASKED, "1");
    setAsking(false);
    if (enabled) autostart(true).catch(() => {});
  };
  return (
    <ConfirmDialog
      title="컴퓨터와 함께 시작할까요?"
      confirm="함께 시작하기"
      cancel="괜찮아요"
      tone="neutral"
      onConfirm={() => answer(true)}
      onCancel={() => answer(false)}
    >
      컴퓨터를 켤 때 창은 띄우지 않고 새 소식만 알려 드려요. 알림 설정에서 언제든 바꿀 수 있어요.
    </ConfirmDialog>
  );
}
