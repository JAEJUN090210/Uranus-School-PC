import { IconMagnifyingglassLine, IconPlusLine } from "@karrotmarket/react-monochrome-icon";
import { ActionButton, PrefixIcon, SearchInput } from "@seed-design/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Notice } from "../components/Notice";
import { useToast } from "../components/Toast";
import { useGuard } from "../components/UnsavedGuard";
import { fieldErrorsOf, messageOf, usagesOf } from "../messages";
import styles from "./RecordScreen.module.css";

export type Errors<V> = Partial<Record<keyof V, string>>;

export interface FormProps<V> {
  values: V;
  errors: Errors<V>;
  change: (part: Partial<V>) => void;
  isNew: boolean;
}

interface Column<T> {
  header: string;
  width: string;
  cell: (item: T) => ReactNode;
}

interface Props<T extends { id: string }, V> {
  /** 과목, 교실처럼 자료를 부르는 이름. */
  kind: string;
  items: T[] | undefined;
  loadError?: unknown;
  /** 첫 번째 칸은 자료를 고르는 버튼이 된다. */
  columns: Column<T>[];
  nameOf: (item: T) => string;
  searchText: (item: T) => string;
  toValues: (item: T | undefined) => V;
  validate: (values: V) => Errors<V>;
  Form: (props: FormProps<V>) => ReactNode;
  /** warning은 일부만 저장됐을 때 알려줄 내용이다. */
  save: (values: V, item: T | undefined) => Promise<{ item: T; warning?: string }>;
  remove: (item: T) => Promise<unknown>;
  /** 자료가 하나도 없을 때의 안내. */
  empty: string;
}

/** 받침에 맞춰 "과목이", "교사가"처럼 붙인다. */
const withSubjectMarker = (word: string) =>
  word + ((word.charCodeAt(word.length - 1) - 0xac00) % 28 > 0 ? "이" : "가");

/** 창이 좁으면 칸을 찌그러뜨리지 않고 가로로 스크롤한다. */
const MIN_COLUMN_WIDTH = 108;

const compact = (text: string) => text.replace(/\s+/g, "").toLowerCase();

/** 왼쪽 목록에서 고르고 오른쪽에서 고치는 화면. 모든 기초 자료가 같은 방식으로 움직인다. */
export function RecordScreen<T extends { id: string }, V extends object>(props: Props<T, V>) {
  const { kind, items, columns, nameOf, toValues, Form } = props;
  const [selected, setSelected] = useState<T>();
  const [initial, setInitial] = useState(() => toValues(undefined));
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Errors<V>>({});
  const [search, setSearch] = useState("");
  const [deleting, setDeleting] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const { leave, setDirty } = useGuard();
  const toast = useToast();
  const queries = useQueryClient();

  const dirty = JSON.stringify(values) !== JSON.stringify(initial);
  useEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);

  const focusFirst = () => form.current?.querySelector<HTMLElement>("input, button")?.focus();

  const open = (item: T | undefined) => {
    const next = toValues(item);
    setSelected(item);
    setInitial(next);
    setValues(next);
    setErrors({});
    saving.reset();
    removing.reset();
  };

  const saving = useMutation({
    mutationFn: () => props.save(values, selected),
    onSuccess: async ({ item, warning }) => {
      await queries.invalidateQueries();
      // 새로 추가한 뒤에는 이어서 다음 자료를 입력할 수 있게 비운다.
      open(selected ? item : undefined);
      if (warning) toast(warning, "critical");
      else toast(selected ? "저장했어요" : `${nameOf(item)} 추가했어요`);
      if (!selected) focusFirst();
    },
    onError: (error) => setErrors(fieldErrorsOf(error) as Errors<V>),
  });

  const removing = useMutation({
    mutationFn: (item: T) => props.remove(item),
    onSuccess: async (_, item) => {
      await queries.invalidateQueries();
      setDeleting(false);
      open(undefined);
      toast(`${nameOf(item)} 삭제했어요`);
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (saving.isPending) return;
    const found = props.validate(values);
    setErrors(found);
    if (Object.values(found).every((message) => !message)) saving.mutate();
  };

  const keyword = compact(search);
  const shown = items?.filter((item) => compact(props.searchText(item)).includes(keyword));
  const usages = usagesOf(removing.error);

  return (
    <div className={styles.layout}>
      <section className={styles.card} aria-label={`${kind} 목록`}>
        <div className={styles.tools}>
          <SearchInput.Root value={search} onValueChange={setSearch} className={styles.search}>
            <PrefixIcon svg={<IconMagnifyingglassLine />} />
            <SearchInput.Input aria-label={`${kind} 찾기`} placeholder={`${kind} 찾기`} />
          </SearchInput.Root>
          <ActionButton
            variant="neutralWeak"
            size="medium"
            onClick={() =>
              leave(() => {
                open(undefined);
                focusFirst();
              })
            }
          >
            <PrefixIcon svg={<IconPlusLine />} />
            {kind} 추가
          </ActionButton>
        </div>
        {props.loadError ? <Notice tone="critical">{messageOf(props.loadError)}</Notice> : null}
        {items?.length === 0 && <p className={`t5Regular ${styles.empty}`}>{props.empty}</p>}
        {items && items.length > 0 && shown?.length === 0 && (
          <p className={`t5Regular ${styles.empty}`}>찾는 {withSubjectMarker(kind)} 없어요.</p>
        )}
        {shown && shown.length > 0 && (
          <div className={styles.scroll}>
            <table className={styles.table} style={{ minWidth: columns.length * MIN_COLUMN_WIDTH }}>
              <thead>
                <tr>
                  {columns.map((column) => (
                    <th
                      key={column.header}
                      scope="col"
                      className="t3Medium"
                      style={{ width: column.width }}
                    >
                      {column.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((item) => (
                  <tr key={item.id} data-selected={item.id === selected?.id || undefined}>
                    {columns.map((column, index) =>
                      index === 0 ? (
                        <th key={column.header} scope="row">
                          <button
                            type="button"
                            className={`t5Bold ${styles.pick}`}
                            aria-pressed={item.id === selected?.id}
                            onClick={() => item.id !== selected?.id && leave(() => open(item))}
                          >
                            {column.cell(item)}
                          </button>
                        </th>
                      ) : (
                        <td key={column.header} className="t4Regular">
                          {column.cell(item)}
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className={styles.card} aria-label={selected ? `${kind} 수정` : `${kind} 추가`}>
        <h2 className="t6Bold">{selected ? nameOf(selected) : `${kind} 추가`}</h2>
        <form ref={form} className={styles.form} onSubmit={submit} noValidate>
          {saving.error ? <Notice tone="critical">{messageOf(saving.error)}</Notice> : null}
          <Form
            values={values}
            errors={errors}
            change={(part) => setValues((current) => ({ ...current, ...part }))}
            isNew={!selected}
          />
          <div className={styles.actions}>
            {selected && (
              <ActionButton
                type="button"
                variant="neutralWeak"
                size="medium"
                onClick={() => setDeleting(true)}
              >
                삭제
              </ActionButton>
            )}
            <ActionButton
              type="submit"
              variant="neutralSolid"
              size="medium"
              loading={saving.isPending}
              disabled={!!selected && !dirty}
            >
              {selected ? "저장하기" : "추가하기"}
            </ActionButton>
          </div>
        </form>
      </section>
      {deleting && selected && (
        <ConfirmDialog
          title={
            removing.error
              ? `${nameOf(selected)}, 삭제할 수 없어요`
              : `${nameOf(selected)}, 삭제할까요?`
          }
          confirm="삭제하기"
          cancel={removing.error ? "닫기" : "취소"}
          pending={removing.isPending}
          onConfirm={removing.error ? undefined : () => removing.mutate(selected)}
          onCancel={() => {
            setDeleting(false);
            removing.reset();
          }}
        >
          {removing.error ? messageOf(removing.error) : "삭제하면 되돌릴 수 없어요."}
          {usages.length > 0 && (
            <ul className={styles.usages}>
              {usages.map((usage) => (
                <li key={usage}>{usage}</li>
              ))}
            </ul>
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}
