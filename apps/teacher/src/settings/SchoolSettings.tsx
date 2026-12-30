import { ActionButton, SegmentedControl } from "@seed-design/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ConfirmDialog } from "@uranus/shared/components/ConfirmDialog";
import { Notice } from "@uranus/shared/components/Notice";
import { SelectField } from "@uranus/shared/components/SelectField";
import { useToast } from "@uranus/shared/components/Toast";
import { type FormEvent, useId, useState } from "react";
import { request } from "../api";
import { useUnsaved } from "../components/UnsavedGuard";
import { type Settings, useSchool, useSettings } from "../masterData/data";
import master from "../masterData/MasterData.module.css";
import shared from "../masterData/RecordScreen.module.css";
import { messageOf } from "../messages";
import styles from "./SchoolSettings.module.css";

const HOURS = Array.from({ length: 10 }, (_, index) => ({
  value: String(index + 1),
  label: `${index + 1}시간`,
}));

export function SchoolSettings() {
  const settings = useSettings();
  return (
    <>
      <header className={master.header}>
        <div className={master.title}>
          <h1 className="screenTitle">학교 설정</h1>
        </div>
      </header>
      <div className={`${master.content} ${styles.content}`}>
        {settings.error ? <Notice tone="critical">{messageOf(settings.error)}</Notice> : null}
        {settings.data && <Editor saved={settings.data} />}
        <SchoolCode />
      </div>
    </>
  );
}

function Editor({ saved }: { saved: Settings }) {
  const [value, setValue] = useState(saved);
  const change = (part: Partial<Settings>) => setValue((current) => ({ ...current, ...part }));
  const toast = useToast();
  const queries = useQueryClient();
  const saving = useMutation({
    mutationFn: () => request<Settings>("PUT", "/admin/settings", value),
    onSuccess: async (result) => {
      setValue(result);
      await queries.invalidateQueries();
      toast("저장했어요");
    },
  });
  const dirty = JSON.stringify(value) !== JSON.stringify(saved);
  useUnsaved(dirty);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (dirty && !saving.isPending) saving.mutate();
  };
  return (
    <form className={shared.card} onSubmit={submit} aria-label="학교 설정">
      {saving.error ? <Notice tone="critical">{messageOf(saving.error)}</Notice> : null}
      <Choice
        label="학생에게 보이는 교사 이름"
        description="학생 앱의 시간표에서 교사 이름을 어떻게 보여줄지 정해요."
        value={value.teacherNameVisibility}
        options={[
          ["FULL", "모두 보이기"],
          ["MASKED", "일부 가리기"],
          ["HIDDEN", "숨기기"],
        ]}
        onValueChange={(teacherNameVisibility) => change({ teacherNameVisibility })}
      />
      <Choice
        label="수업 교체 승인"
        description={
          value.swapApproval === "PEER_AND_ADMIN"
            ? "상대 교사가 수락한 뒤 학교 관리자가 승인해야 시간표에 반영돼요."
            : "상대 교사가 수락하면 바로 시간표에 반영되고, 학교 관리자는 알림을 받아요."
        }
        value={value.swapApproval}
        options={[
          ["PEER_AND_ADMIN", "상대 교사와 관리자"],
          ["PEER_ONLY", "상대 교사만"],
        ]}
        onValueChange={(swapApproval) => change({ swapApproval })}
      />
      <div className={styles.group}>
        <h2 className="t5Bold">교사 수업 제한의 기본값</h2>
        <p className="t4Regular muted">
          기초 자료에서 따로 정하지 않은 교사에게 적용해요. 편성할 때와 공개 전에 확인할 때 써요.
        </p>
        <div className={shared.pair}>
          <SelectField
            label="하루 최대 수업"
            value={String(value.maxDailyLessons)}
            options={HOURS}
            onValueChange={(next) => change({ maxDailyLessons: Number(next) })}
          />
          <SelectField
            label="최대 연속 수업"
            value={String(value.maxConsecutiveLessons)}
            options={HOURS}
            onValueChange={(next) => change({ maxConsecutiveLessons: Number(next) })}
          />
        </div>
      </div>
      <div className={shared.actions}>
        <ActionButton
          type="submit"
          variant="brandSolid"
          size="medium"
          loading={saving.isPending}
          disabled={!dirty}
        >
          저장하기
        </ActionButton>
      </div>
    </form>
  );
}

function Choice<T extends string>(props: {
  label: string;
  description: string;
  value: T;
  options: [T, string][];
  onValueChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className={styles.group}>
      <h2 id={id} className="t5Bold">
        {props.label}
      </h2>
      <SegmentedControl.Root
        aria-labelledby={id}
        value={props.value}
        onValueChange={(value) => props.onValueChange(value as T)}
      >
        <SegmentedControl.Indicator />
        {props.options.map(([value, label]) => (
          <SegmentedControl.Item key={value} value={value}>
            <SegmentedControl.ItemHiddenInput />
            {label}
          </SegmentedControl.Item>
        ))}
      </SegmentedControl.Root>
      <p className="t4Regular muted">{props.description}</p>
    </div>
  );
}

/** 학교 코드가 새어 나갔을 때 바꾼다. 되돌릴 수 없어서 두 번 묻는다. */
function SchoolCode() {
  const school = useSchool();
  const [step, setStep] = useState(0);
  const toast = useToast();
  const queries = useQueryClient();
  const close = () => {
    reissuing.reset();
    setStep(0);
  };
  const reissuing = useMutation({
    mutationFn: () => request("POST", "/admin/school/code"),
    onSuccess: async () => {
      await queries.invalidateQueries();
      setStep(0);
      toast("학교 코드를 바꿨어요. 새 코드를 알려 주세요");
    },
  });
  const code = school.data?.code;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code ?? "");
      toast("학교 코드를 복사했어요");
    } catch {
      toast("복사하지 못했어요. 코드를 직접 적어 주세요", "critical");
    }
  };
  return (
    <section className={shared.card} aria-label="학교 코드">
      <div className={styles.group}>
        <h2 className="t5Bold">학교 코드</h2>
        <p className="t4Regular muted">
          교사가 로그인하고 학생이 시간표를 볼 때 입력하는 코드예요.
        </p>
      </div>
      {school.error ? <Notice tone="critical">{messageOf(school.error)}</Notice> : null}
      <div className={styles.code}>
        <strong className="t7Bold">{code}</strong>
        <ActionButton variant="neutralWeak" size="medium" disabled={!code} onClick={copy}>
          복사하기
        </ActionButton>
        <ActionButton
          variant="neutralWeak"
          size="medium"
          disabled={!code}
          onClick={() => setStep(1)}
        >
          새 코드로 바꾸기
        </ActionButton>
      </div>
      {step === 1 && (
        <ConfirmDialog
          title="학교 코드를 새로 만들까요?"
          confirm="계속하기"
          cancel="취소"
          onConfirm={() => setStep(2)}
          onCancel={close}
        >
          지금 코드 {code}는 더 이상 쓸 수 없어요. 코드가 다른 사람에게 알려졌을 때만 바꿔 주세요.
        </ConfirmDialog>
      )}
      {step === 2 && (
        <ConfirmDialog
          title="정말 바꿀까요?"
          confirm="새 코드로 바꾸기"
          cancel="취소"
          pending={reissuing.isPending}
          onConfirm={() => reissuing.mutate()}
          onCancel={close}
        >
          {reissuing.error
            ? messageOf(reissuing.error)
            : "모든 교사와 학생에게 새 코드를 다시 알려야 해요. 이미 로그인한 교사는 그대로 쓸 수 있어요. 바꾼 뒤에는 되돌릴 수 없어요."}
        </ConfirmDialog>
      )}
    </section>
  );
}
