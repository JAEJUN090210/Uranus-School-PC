import { ActionButton, Dialog, Portal, ResponsivePair } from "@seed-design/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormField } from "@uranus/shared/components/FormField";
import { useToast } from "@uranus/shared/components/Toast";
import { type FormEvent, useState } from "react";
import { request } from "../api";
import { messageOf } from "../messages";
import type { Timetable } from "./data";

export function RenameDialog(props: { timetable: Timetable; onClose: () => void }) {
  const { timetable, onClose } = props;
  const [name, setName] = useState(timetable.name);
  const toast = useToast();
  const queries = useQueryClient();
  const saving = useMutation({
    mutationFn: () =>
      request<Timetable>("PUT", `/admin/timetables/${timetable.id}`, { name: name.trim() }),
    onSuccess: async () => {
      await queries.invalidateQueries();
      onClose();
      toast("이름을 바꿨어요");
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim() && !saving.isPending) saving.mutate();
  };
  return (
    <Dialog.Root open onOpenChange={(open) => !open && !saving.isPending && onClose()}>
      <Portal>
        <Dialog.Positioner>
          <Dialog.Backdrop />
          <Dialog.Content asChild>
            <form onSubmit={submit} noValidate>
              <Dialog.Header>
                <Dialog.Title>시간표 이름 바꾸기</Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                <FormField
                  label="시간표 이름"
                  value={name}
                  onValueChange={setName}
                  maxLength={50}
                  error={
                    saving.error
                      ? messageOf(saving.error)
                      : name.trim()
                        ? undefined
                        : "시간표 이름을 입력해 주세요."
                  }
                />
              </Dialog.Body>
              <Dialog.Footer>
                <ResponsivePair gap="x2">
                  <ActionButton
                    type="button"
                    variant="neutralWeak"
                    size="medium"
                    disabled={saving.isPending}
                    onClick={onClose}
                  >
                    취소
                  </ActionButton>
                  <ActionButton
                    type="submit"
                    variant="neutralSolid"
                    size="medium"
                    loading={saving.isPending}
                    disabled={!name.trim()}
                  >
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
