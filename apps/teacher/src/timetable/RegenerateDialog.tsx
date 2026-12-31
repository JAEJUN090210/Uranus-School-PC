import { Dialog, Portal } from "@seed-design/react";
import styles from "./Dialogs.module.css";
import type { Detail } from "./data";
import { GenerateFields } from "./GenerateFields";

/** 고정한 수업만 두고 나머지를 새 초안으로 편성한다. 지금 시간표는 그대로 남는다. */
export function RegenerateDialog(props: {
  detail: Detail;
  onClose: () => void;
  onFix: () => void;
  onStarted: () => void;
}) {
  const { timetable, lessons } = props.detail;
  const pinned = lessons.flatMap((lesson) => lesson.blocks).filter((block) => block.pinned).length;
  return (
    <Dialog.Root open onOpenChange={(open) => !open && props.onClose()}>
      <Portal>
        <Dialog.Positioner>
          <Dialog.Backdrop />
          <Dialog.Content className={styles.dialog}>
            <Dialog.Header>
              <Dialog.Title>다시 편성하기</Dialog.Title>
              <Dialog.Description>
                {pinned > 0
                  ? `고정한 수업 ${pinned}개는 그대로 두고 나머지를 새로 편성해요.`
                  : "고정한 수업이 없어서 모두 새로 편성해요."}
                <br />
                지금 시간표는 그대로 남아요.
              </Dialog.Description>
            </Dialog.Header>
            <Dialog.Body className={styles.body}>
              <GenerateFields
                termId={timetable.termId}
                from={timetable}
                onFix={props.onFix}
                onStarted={props.onStarted}
                onCancel={props.onClose}
              />
            </Dialog.Body>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
