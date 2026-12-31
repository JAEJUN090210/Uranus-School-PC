import { ActionButton, Dialog, Portal, ResponsivePair } from "@seed-design/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Notice } from "@uranus/shared/components/Notice";
import { useToast } from "@uranus/shared/components/Toast";
import { useState } from "react";
import { type ApiError, saveFile, uploadFile } from "../api";
import { useGuard } from "../components/UnsavedGuard";
import { messageOf } from "../messages";
import styles from "./ExcelButtons.module.css";
import shared from "./RecordScreen.module.css";

interface Count {
  created: number;
  updated: number;
  unchanged: number;
}

type Result = Record<"subjects" | "rooms" | "teachers" | "classes" | "lessons", Count>;

/** row는 엑셀에 보이는 행 번호이고, 시트 전체의 문제면 null이다. */
export interface ExcelError {
  sheet: string;
  row: number | null;
  column: string | null;
  message: string;
}

const KINDS: [keyof Result, string][] = [
  ["teachers", "교사"],
  ["subjects", "과목"],
  ["rooms", "교실"],
  ["classes", "학급"],
  ["lessons", "수업"],
];

export const excelErrorsOf = (error: unknown): ExcelError[] => {
  const failure = error as ApiError | null;
  if (failure?.kind !== "api" || failure.code !== "EXCEL_INVALID") return [];
  return (failure.details as { issues?: ExcelError[] } | null)?.issues ?? [];
};

/** 기초 자료를 엑셀로 받고 올린다. 올린 결과나 고칠 곳은 창으로 보여준다. */
export function ExcelButtons({ termId, termName }: { termId: string; termName: string }) {
  const path = `/admin/terms/${termId}/excel`;
  const [open, setOpen] = useState(false);
  const { leave } = useGuard();
  const toast = useToast();
  const queries = useQueryClient();

  const saving = useMutation({
    mutationFn: () => saveFile(path, `기초 자료 ${termName}.xlsx`),
    onSuccess: (saved) => saved && toast("엑셀 파일을 저장했어요"),
    onError: (error) => toast(messageOf(error), "critical"),
  });

  const uploading = useMutation({
    mutationFn: (again: boolean) => uploadFile<Result>(path, again),
    onSuccess: async (result) => {
      if (!result) return;
      await queries.invalidateQueries();
      setOpen(true);
    },
    onError: () => setOpen(true),
  });

  const errors = excelErrorsOf(uploading.error);
  const close = (
    <ActionButton
      variant="neutralWeak"
      size="medium"
      disabled={uploading.isPending}
      onClick={() => setOpen(false)}
    >
      닫기
    </ActionButton>
  );

  return (
    <>
      <ActionButton
        variant="neutralWeak"
        size="medium"
        loading={saving.isPending}
        onClick={() => saving.mutate()}
      >
        엑셀로 받기
      </ActionButton>
      <ActionButton
        variant="neutralWeak"
        size="medium"
        loading={uploading.isPending && !open}
        onClick={() => leave(() => uploading.mutate(false))}
      >
        엑셀로 올리기
      </ActionButton>
      {open && (
        <Dialog.Root open onOpenChange={(next) => !uploading.isPending && setOpen(next)}>
          <Portal>
            <Dialog.Positioner>
              <Dialog.Backdrop />
              <Dialog.Content className={styles.dialog}>
                <Dialog.Header>
                  <Dialog.Title>
                    {uploading.error ? "엑셀을 올리지 못했어요" : "엑셀을 올렸어요"}
                  </Dialog.Title>
                  {uploading.error && errors.length > 0 && (
                    <Dialog.Description>
                      {errors.length}곳을 고쳐야 해요. 아직 아무것도 저장하지 않았어요.
                      <br />
                      엑셀에서 고치고 저장한 뒤 다시 올려 주세요.
                    </Dialog.Description>
                  )}
                </Dialog.Header>
                <Dialog.Body className={styles.body}>
                  {uploading.error && errors.length === 0 && (
                    <Notice tone="critical">{messageOf(uploading.error)}</Notice>
                  )}
                  {errors.length > 0 && <ErrorTable errors={errors} />}
                  {uploading.data && <ResultTable result={uploading.data} />}
                </Dialog.Body>
                <Dialog.Footer>
                  {uploading.error ? (
                    <ResponsivePair gap="x2">
                      {close}
                      <ActionButton
                        variant="neutralSolid"
                        size="medium"
                        loading={uploading.isPending}
                        onClick={() => uploading.mutate(true)}
                      >
                        같은 파일 다시 올리기
                      </ActionButton>
                    </ResponsivePair>
                  ) : (
                    close
                  )}
                </Dialog.Footer>
              </Dialog.Content>
            </Dialog.Positioner>
          </Portal>
        </Dialog.Root>
      )}
    </>
  );
}

export function ErrorTable({ errors }: { errors: ExcelError[] }) {
  return (
    <table className={shared.table}>
      <thead>
        <tr>
          <th scope="col" className="t3Medium" style={{ width: "28%" }}>
            위치
          </th>
          <th scope="col" className="t3Medium">
            고칠 내용
          </th>
        </tr>
      </thead>
      <tbody>
        {errors.map((error) => (
          <tr key={`${error.sheet}-${error.row}-${error.column}-${error.message}`}>
            <th scope="row" className="t4Bold">
              {error.sheet}
              {error.row !== null && ` ${error.row}행`}
              {error.column && <span className="t4Regular muted"> {error.column}</span>}
            </th>
            <td className={`t4Regular ${styles.message}`}>{error.message}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ResultTable({ result }: { result: Result }) {
  return (
    <table className={shared.table}>
      <thead>
        <tr>
          {["자료", "추가", "수정", "그대로"].map((header) => (
            <th key={header} scope="col" className="t3Medium">
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {KINDS.map(([kind, label]) => (
          <tr key={kind}>
            <th scope="row" className="t4Bold">
              {label}
            </th>
            {[result[kind].created, result[kind].updated, result[kind].unchanged].map(
              (count, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: 칸의 순서가 정해져 있다.
                <td key={index} className="t4Regular">
                  {count}
                </td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
