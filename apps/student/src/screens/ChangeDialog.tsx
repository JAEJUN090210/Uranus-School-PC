import { ActionButton, Dialog, Portal } from "@seed-design/react";
import { useMutation } from "@tanstack/react-query";
import { Notice } from "@uranus/shared/components/Notice";
import { messageOf, request, type School } from "../api";
import type { Group } from "../choices";
import { className, type Profile } from "../profile";
import styles from "./ChangeDialog.module.css";

/** 학교, 반, 이동수업 과목 중 바꿀 것을 고른다. */
export function ChangeDialog(props: {
  profile: Profile;
  /** 지금 보고 있는 주의 이동수업. */
  groups: Group[];
  onClose: () => void;
  onChangeSchool: () => void;
  onChangeNews: () => void;
  onChangeClass: (school: School) => void;
  onChoose: (groups: Group[]) => void;
}) {
  const { profile, groups, onClose } = props;
  const loading = useMutation({
    mutationFn: () => request<School>(profile.code, "/school"),
    onSuccess: props.onChangeClass,
  });
  const labels = groups.map((group) => profile.choices[group.lessonId]?.label ?? group.name);
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Portal>
        <Dialog.Positioner>
          <Dialog.Backdrop />
          <Dialog.Content className={styles.dialog}>
            <Dialog.Header>
              <Dialog.Title>무엇을 바꿀까요?</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body className={styles.body}>
              {loading.error ? <Notice tone="critical">{messageOf(loading.error)}</Notice> : null}
              <Row
                label="반"
                value={className(profile)}
                loading={loading.isPending}
                onClick={() => loading.mutate()}
              />
              {groups.length > 0 && (
                <Row
                  label="이동수업 과목"
                  value={labels.join(", ")}
                  onClick={() => props.onChoose(groups)}
                />
              )}
              <Row label="학교" value={profile.school} onClick={props.onChangeSchool} />
              <Row label="알림과 자동 실행" value="알림 설정" onClick={props.onChangeNews} />
            </Dialog.Body>
            <Dialog.Footer>
              <ActionButton variant="neutralWeak" size="medium" onClick={onClose}>
                닫기
              </ActionButton>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}

function Row(props: { label: string; value: string; loading?: boolean; onClick: () => void }) {
  return (
    <div className={styles.row}>
      <span>
        <span className="t3Regular muted">{props.label}</span>
        <strong className="t5Bold">{props.value}</strong>
      </span>
      <ActionButton
        variant="neutralWeak"
        size="small"
        aria-label={`${props.label} 바꾸기`}
        loading={props.loading}
        onClick={props.onClick}
      >
        바꾸기
      </ActionButton>
    </div>
  );
}
