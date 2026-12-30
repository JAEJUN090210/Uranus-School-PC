import { ActionButton, Dialog, Portal, ResponsivePair } from "@seed-design/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormField } from "@uranus/shared/components/FormField";
import { useToast } from "@uranus/shared/components/Toast";
import { type FormEvent, useState } from "react";
import { request } from "../api";
import type { Term } from "../masterData/data";
import { messageOf } from "../messages";
import styles from "./Dialogs.module.css";
import { shortDate, type Timetable, useTimetables } from "./data";

/** 오늘을 2027-03-02 형식으로 적는다. */
export const today = () => new Date().toLocaleDateString("sv-SE");

/** 학기가 시작하기 전이면 시작일부터, 시작한 뒤면 오늘부터 적용한다. */
export const firstDate = (term: Pick<Term, "startsOn">, now: string) =>
  now > term.startsOn ? now : term.startsOn;

export function PublishDialog(props: { timetable: Timetable; term: Term; onClose: () => void }) {
  const { timetable, term, onClose } = props;
  const [date, setDate] = useState(() => firstDate(term, today()));
  const toast = useToast();
  const queries = useQueryClient();
  const published = useTimetables(term.id).data ?? [];
  const replaced = published.find((item) => item.effectiveFrom === date);
  const inTerm = date >= term.startsOn && date <= term.endsOn;

  const publishing = useMutation({
    mutationFn: () =>
      request<Timetable>("POST", `/admin/timetables/${timetable.id}/publication`, {
        effectiveFrom: date,
      }),
    onSuccess: async () => {
      await queries.invalidateQueries();
      onClose();
      toast(`${timetable.name}, ${shortDate(date)}부터 적용돼요`);
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (inTerm && !publishing.isPending) publishing.mutate();
  };
  const error = publishing.error
    ? messageOf(publishing.error)
    : inTerm
      ? undefined
      : `${shortDate(term.startsOn)}부터 ${shortDate(term.endsOn)} 사이로 정해 주세요.`;

  return (
    <Dialog.Root open onOpenChange={(open) => !open && !publishing.isPending && onClose()}>
      <Portal>
        <Dialog.Positioner>
          <Dialog.Backdrop />
          <Dialog.Content asChild>
            <form className={styles.dialog} onSubmit={submit} noValidate>
              <Dialog.Header>
                <Dialog.Title>{timetable.name}, 공개할까요?</Dialog.Title>
                <Dialog.Description>
                  공개한 시간표는 고칠 수 없어요. 고치려면 복사해서 다시 공개해야 해요.
                </Dialog.Description>
              </Dialog.Header>
              <Dialog.Body>
                <FormField
                  label="적용 시작일"
                  type="date"
                  min={term.startsOn}
                  max={term.endsOn}
                  value={date}
                  onValueChange={(next) => {
                    publishing.reset();
                    setDate(next);
                  }}
                  error={error}
                />
                {replaced && (
                  <p className={`t4Regular muted ${styles.text}`}>
                    같은 날부터 공개한 {replaced.name} 시간표는 초안으로 돌아가요.
                  </p>
                )}
              </Dialog.Body>
              <Dialog.Footer>
                <ResponsivePair gap="x2">
                  <ActionButton
                    type="button"
                    variant="neutralWeak"
                    size="medium"
                    disabled={publishing.isPending}
                    onClick={onClose}
                  >
                    취소
                  </ActionButton>
                  <ActionButton
                    type="submit"
                    variant="neutralSolid"
                    size="medium"
                    loading={publishing.isPending}
                    disabled={!inTerm}
                  >
                    공개하기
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
