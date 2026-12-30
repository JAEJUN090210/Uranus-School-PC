import { ActionButton, Dialog, Portal, ResponsivePair } from "@seed-design/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Notice } from "@uranus/shared/components/Notice";
import { useToast } from "@uranus/shared/components/Toast";
import { useState } from "react";
import { exchangeFile, saveFile, saveReceived } from "../api";
import { useGuard, useUnsaved } from "../components/UnsavedGuard";
import { ErrorTable, excelErrorsOf } from "../masterData/ExcelButtons";
import { messageOf } from "../messages";
import styles from "./Accounts.module.css";

const PATH = "/admin/accounts/excel";
const RESULT_NAME = "교사 임시 비밀번호.xlsx";

/** 엑셀로 여러 교사의 계정을 한 번에 발급하고, 임시 비밀번호가 담긴 파일을 저장한다. */
export function BulkIssue({ disabled }: { disabled: boolean }) {
  /** 발급은 끝났고 비밀번호 파일을 아직 저장하지 않았다. */
  const [unsaved, setUnsaved] = useState(false);
  const { leave } = useGuard();
  const toast = useToast();
  const queries = useQueryClient();

  const template = useMutation({
    mutationFn: () => saveFile(PATH, "교사 계정 발급.xlsx"),
    onSuccess: (saved) => saved && toast("양식을 저장했어요. 아이디를 채워서 올려 주세요"),
    onError: (error) => toast(messageOf(error), "critical"),
  });
  const saving = useMutation({
    mutationFn: () => saveReceived(RESULT_NAME),
    onSuccess: (saved) => {
      if (!saved) return;
      setUnsaved(false);
      toast("임시 비밀번호 파일을 저장했어요");
    },
  });
  const issuing = useMutation({
    mutationFn: (again: boolean) => exchangeFile(PATH, again),
    onSuccess: async (issued) => {
      if (!issued) return;
      setUnsaved(true);
      saving.mutate();
      await queries.invalidateQueries();
    },
  });

  // 저장하기 전에 다른 화면으로 가거나 앱을 닫으려 하면 물어본다.
  useUnsaved(unsaved);

  const errors = excelErrorsOf(issuing.error);
  return (
    <div className={styles.bulk}>
      <ActionButton
        variant="neutralWeak"
        size="medium"
        loading={template.isPending}
        disabled={disabled}
        onClick={() => template.mutate()}
      >
        발급 양식 받기
      </ActionButton>
      <ActionButton
        variant="neutralWeak"
        size="medium"
        loading={issuing.isPending && !issuing.error}
        disabled={disabled}
        onClick={() => leave(() => issuing.mutate(false))}
      >
        엑셀로 발급하기
      </ActionButton>
      {issuing.error && (
        <Dialog.Root open onOpenChange={(open) => !open && issuing.reset()}>
          <Portal>
            <Dialog.Positioner>
              <Dialog.Backdrop />
              <Dialog.Content className={styles.wide}>
                <Dialog.Header>
                  <Dialog.Title>계정을 발급하지 못했어요</Dialog.Title>
                  {errors.length > 0 && (
                    <Dialog.Description>
                      {errors.length}곳을 고쳐야 해요. 아직 아무 계정도 만들지 않았어요. 엑셀에서
                      고치고 저장한 뒤 다시 올려 주세요.
                    </Dialog.Description>
                  )}
                </Dialog.Header>
                <Dialog.Body className={styles.body}>
                  {errors.length > 0 ? (
                    <ErrorTable errors={errors} />
                  ) : (
                    <Notice tone="critical">{messageOf(issuing.error)}</Notice>
                  )}
                </Dialog.Body>
                <Dialog.Footer>
                  <ResponsivePair gap="x2">
                    <ActionButton
                      variant="neutralWeak"
                      size="medium"
                      onClick={() => issuing.reset()}
                    >
                      닫기
                    </ActionButton>
                    <ActionButton
                      variant="neutralSolid"
                      size="medium"
                      onClick={() => issuing.mutate(true)}
                    >
                      같은 파일 다시 올리기
                    </ActionButton>
                  </ResponsivePair>
                </Dialog.Footer>
              </Dialog.Content>
            </Dialog.Positioner>
          </Portal>
        </Dialog.Root>
      )}
      {unsaved && !saving.isPending && (
        <Dialog.Root open closeOnEscape={false} closeOnInteractOutside={false}>
          <Portal>
            <Dialog.Positioner>
              <Dialog.Backdrop />
              <Dialog.Content className={styles.dialog}>
                <Dialog.Header>
                  <Dialog.Title>임시 비밀번호 파일을 저장해 주세요</Dialog.Title>
                  <Dialog.Description>
                    계정은 발급했어요. 임시 비밀번호는 이 파일에만 있고 다시 받을 수 없으니 꼭
                    저장해 주세요.
                  </Dialog.Description>
                </Dialog.Header>
                {saving.error && (
                  <Dialog.Body>
                    <Notice tone="critical">{messageOf(saving.error)}</Notice>
                  </Dialog.Body>
                )}
                <Dialog.Footer>
                  <ActionButton
                    variant="neutralSolid"
                    size="medium"
                    onClick={() => saving.mutate()}
                  >
                    다시 저장하기
                  </ActionButton>
                </Dialog.Footer>
              </Dialog.Content>
            </Dialog.Positioner>
          </Portal>
        </Dialog.Root>
      )}
    </div>
  );
}
