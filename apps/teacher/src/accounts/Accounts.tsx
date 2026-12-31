import { IconMagnifyingglassLine } from "@karrotmarket/react-monochrome-icon";
import { ActionButton, Badge, PrefixIcon, SearchInput } from "@seed-design/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ConfirmDialog } from "@uranus/shared/components/ConfirmDialog";
import { FormField } from "@uranus/shared/components/FormField";
import { Notice } from "@uranus/shared/components/Notice";
import { useToast } from "@uranus/shared/components/Toast";
import { type FormEvent, useState } from "react";
import { useGuard, useUnsaved } from "../components/UnsavedGuard";
import { teacherName, useTeachers } from "../masterData/data";
import master from "../masterData/MasterData.module.css";
import shared from "../masterData/RecordScreen.module.css";
import { fieldErrorsOf, messageOf } from "../messages";
import styles from "./Accounts.module.css";
import { BulkIssue } from "./BulkIssue";
import {
  type Issued,
  issue,
  loginIdError,
  type Row,
  resetPassword,
  rowsOf,
  type Status,
  setActive,
  statusOf,
  useAccounts,
} from "./data";
import { PasswordDialog } from "./PasswordDialog";

const STATUS: Record<
  Status,
  { label: string; tone: "neutral" | "warning" | "informative" | "positive" | "critical" }
> = {
  none: { label: "계정 없음", tone: "warning" },
  waiting: { label: "첫 로그인 전", tone: "informative" },
  active: { label: "사용 중", tone: "positive" },
  locked: { label: "잠김", tone: "critical" },
  inactive: { label: "사용 중지", tone: "neutral" },
};

const compact = (text: string) => text.replace(/\s+/g, "").toLowerCase();

/** 교사에게 로그인 계정을 발급하고 관리한다. */
export function Accounts() {
  const teachers = useTeachers();
  const accounts = useAccounts();
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<string>();
  const [issued, setIssued] = useState<Issued>();
  const { leave } = useGuard();

  const rows = teachers.data && accounts.data && rowsOf(teachers.data, accounts.data);
  const shown = rows?.filter(({ teacher, account }) =>
    compact(`${teacherName(teacher)} ${account?.loginId ?? ""}`).includes(compact(search)),
  );
  const selected = rows?.find(({ teacher }) => teacher.id === picked);
  const without = rows?.filter((row) => !row.account).length ?? 0;
  const error = teachers.error ?? accounts.error;

  return (
    <>
      <header className={master.header}>
        <div className={master.title}>
          <h1 className="screenTitle">교사 계정</h1>
          <BulkIssue disabled={without === 0} />
        </div>
      </header>
      <div className={master.content}>
        <div className={shared.layout}>
          <section className={shared.card} aria-label="교사 계정 목록">
            {error ? <Notice tone="critical">{messageOf(error)}</Notice> : null}
            <div className={shared.tools}>
              <SearchInput.Root value={search} onValueChange={setSearch} className={shared.search}>
                <PrefixIcon svg={<IconMagnifyingglassLine />} />
                <SearchInput.Input aria-label="교사 찾기" placeholder="이름이나 아이디로 찾기" />
              </SearchInput.Root>
              {rows && rows.length > 0 && (
                <span className="t4Regular muted">
                  {without > 0 ? `계정 없는 교사 ${without}명` : "모든 교사에게 계정이 있어요"}
                </span>
              )}
            </div>
            {rows?.length === 0 && (
              <p className={`t5Regular ${shared.empty}`}>
                기초 자료에서 교사를 추가하면 계정을 발급할 수 있어요.
              </p>
            )}
            {rows && rows.length > 0 && shown?.length === 0 && (
              <p className={`t5Regular ${shared.empty}`}>찾는 교사가 없어요.</p>
            )}
            {shown && shown.length > 0 && (
              <table className={shared.table}>
                <thead>
                  <tr>
                    {["교사", "아이디", "상태"].map((header) => (
                      <th key={header} scope="col" className="t3Medium">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shown.map(({ teacher, account }) => {
                    const { label, tone } = STATUS[statusOf(account)];
                    return (
                      <tr
                        key={teacher.id}
                        data-selected={teacher.id === selected?.teacher.id ? "" : undefined}
                      >
                        <th scope="row">
                          <button
                            type="button"
                            className={`t5Bold ${shared.pick}`}
                            onClick={() => leave(() => setPicked(teacher.id))}
                          >
                            {teacherName(teacher)}
                          </button>
                        </th>
                        <td className="t4Regular">
                          {account?.loginId ?? <span className="muted">없음</span>}
                        </td>
                        <td>
                          <Badge.Root variant="weak" size="large" tone={tone}>
                            <Badge.Label>{label}</Badge.Label>
                          </Badge.Root>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
          <section className={shared.card} aria-label="계정 관리">
            {!selected && (
              <>
                <h2 className="t6Bold">계정 관리</h2>
                <p className="t4Regular muted">
                  왼쪽에서 교사를 고르면 계정을 발급하거나 비밀번호를 초기화할 수 있어요.
                </p>
              </>
            )}
            {selected && !selected.account && (
              <IssueForm key={selected.teacher.id} row={selected} onIssued={setIssued} />
            )}
            {selected?.account && (
              <Manage key={selected.account.id} row={selected} onIssued={setIssued} />
            )}
          </section>
        </div>
      </div>
      {issued && selected && (
        <PasswordDialog
          name={teacherName(selected.teacher)}
          issued={issued}
          onClose={() => setIssued(undefined)}
        />
      )}
    </>
  );
}

function IssueForm({ row, onIssued }: { row: Row; onIssued: (issued: Issued) => void }) {
  const [loginId, setLoginId] = useState("");
  const [checked, setChecked] = useState(false);
  const queries = useQueryClient();
  const issuing = useMutation({
    mutationFn: () => issue(row.teacher.id, loginId),
    onSuccess: async (result) => {
      // 비밀번호는 다시 볼 수 없으므로 목록을 새로 고치기 전에 먼저 보여준다.
      onIssued(result);
      await queries.invalidateQueries();
    },
  });
  useUnsaved(loginId !== "");

  const invalid = loginIdError(loginId);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setChecked(true);
    if (!invalid && !issuing.isPending) issuing.mutate();
  };
  return (
    <form className={shared.form} onSubmit={submit} noValidate>
      <h2 className="t6Bold">{teacherName(row.teacher)} 선생님</h2>
      <FormField
        label="아이디"
        autoComplete="off"
        maxLength={30}
        value={loginId}
        onValueChange={(next) => {
          issuing.reset();
          setLoginId(next.trim());
        }}
        description="로그인할 때 써요. 발급한 뒤에는 바꿀 수 없어요."
        error={
          issuing.error
            ? (fieldErrorsOf(issuing.error).loginId ?? messageOf(issuing.error))
            : checked
              ? invalid
              : undefined
        }
      />
      <p className="t3Regular muted">
        발급하면 임시 비밀번호를 한 번만 보여 드려요.
        <br />
        선생님이 처음 로그인할 때 새 비밀번호로 바꿔요.
      </p>
      <div className={shared.actions}>
        <ActionButton
          type="submit"
          variant="neutralSolid"
          size="medium"
          loading={issuing.isPending}
        >
          계정 발급하기
        </ActionButton>
      </div>
    </form>
  );
}

const GUIDE: Record<Exclude<Status, "none">, string> = {
  waiting: "임시 비밀번호를 받았지만 아직 새 비밀번호로 바꾸지 않았어요.",
  active: "로그인해서 쓰고 있어요.",
  locked: "비밀번호를 여러 번 틀려서 30분 동안 로그인할 수 없어요. 초기화하면 바로 풀려요.",
  inactive: "로그인할 수 없어요. 지난 시간표 기록은 그대로 남아 있어요.",
};

function Manage({ row, onIssued }: { row: Row; onIssued: (issued: Issued) => void }) {
  const account = row.account as NonNullable<Row["account"]>;
  const [asking, setAsking] = useState<"reset" | "stop">();
  const queries = useQueryClient();
  const toast = useToast();
  const name = teacherName(row.teacher);
  const status = statusOf(account) as Exclude<Status, "none">;

  const resetting = useMutation({
    mutationFn: () => resetPassword(account),
    onSuccess: async (result) => {
      setAsking(undefined);
      onIssued(result);
      await queries.invalidateQueries();
    },
  });
  const changing = useMutation({
    mutationFn: (active: boolean) => setActive(account, active),
    onSuccess: async (result) => {
      await queries.invalidateQueries();
      setAsking(undefined);
      toast(result.active ? "다시 쓸 수 있게 했어요" : "사용을 중지했어요");
    },
    onError: (error) => !asking && toast(messageOf(error), "critical"),
  });

  return (
    <>
      <h2 className="t6Bold">{name} 선생님</h2>
      <dl className={`t5Regular ${styles.details}`}>
        <dt>아이디</dt>
        <dd>{account.loginId}</dd>
        <dt>상태</dt>
        <dd>{STATUS[status].label}</dd>
      </dl>
      <p className="t4Regular muted">{GUIDE[status]}</p>
      <div className={styles.buttons}>
        {account.active ? (
          <>
            <ActionButton variant="neutralWeak" size="medium" onClick={() => setAsking("reset")}>
              비밀번호 초기화
            </ActionButton>
            <ActionButton variant="neutralWeak" size="medium" onClick={() => setAsking("stop")}>
              사용 중지
            </ActionButton>
          </>
        ) : (
          <ActionButton
            variant="neutralSolid"
            size="medium"
            loading={changing.isPending}
            onClick={() => changing.mutate(true)}
          >
            다시 사용하기
          </ActionButton>
        )}
      </div>
      {asking === "reset" && (
        <ConfirmDialog
          title={`${name} 선생님의 비밀번호를 초기화할까요?`}
          confirm="초기화하기"
          cancel="취소"
          pending={resetting.isPending}
          onConfirm={() => resetting.mutate()}
          onCancel={() => setAsking(undefined)}
        >
          {resetting.error
            ? messageOf(resetting.error)
            : "지금 비밀번호는 쓸 수 없게 되고, 모든 기기에서 로그아웃돼요."}
        </ConfirmDialog>
      )}
      {asking === "stop" && (
        <ConfirmDialog
          title={`${name} 선생님의 계정 사용을 중지할까요?`}
          confirm="중지하기"
          cancel="취소"
          pending={changing.isPending}
          onConfirm={() => changing.mutate(false)}
          onCancel={() => setAsking(undefined)}
        >
          {changing.error
            ? messageOf(changing.error)
            : "모든 기기에서 로그아웃되고 로그인할 수 없어요. 나중에 다시 쓸 수 있게 할 수 있어요."}
        </ConfirmDialog>
      )}
    </>
  );
}
