import { FormField } from "@uranus/shared/components/FormField";
import { SelectField } from "@uranus/shared/components/SelectField";
import { remove, save, type Term, termName, useTerms } from "./data";
import { type FormProps, RecordScreen } from "./RecordScreen";
import styles from "./RecordScreen.module.css";

const PATH = "/admin/terms";
const NO_COPY = "none";

interface Values {
  schoolYear: string;
  semester: string;
  startsOn: string;
  endsOn: string;
  copyFrom: string;
}

/** 가장 최근 학기의 다음 학기를 채워 둔다. 첫 학기면 지금 준비할 학기를 날짜로 짐작한다. */
export function nextTerm(terms: Term[], today: Date): Pick<Values, "schoolYear" | "semester"> {
  const last = [...terms].sort((a, b) => b.startsOn.localeCompare(a.startsOn))[0];
  if (last) {
    return last.semester === 1
      ? { schoolYear: String(last.schoolYear), semester: "2" }
      : { schoolYear: String(last.schoolYear + 1), semester: "1" };
  }
  const month = today.getMonth() + 1;
  if (month >= 11) return { schoolYear: String(today.getFullYear() + 1), semester: "1" };
  return { schoolYear: String(today.getFullYear()), semester: month >= 7 ? "2" : "1" };
}

function Form({ values, errors, change, isNew }: FormProps<Values>) {
  const terms = useTerms().data ?? [];
  return (
    <>
      <div className={styles.pair}>
        <FormField
          label="학년도"
          value={values.schoolYear}
          onValueChange={(schoolYear) => change({ schoolYear: schoolYear.replace(/\D/g, "") })}
          error={errors.schoolYear}
          inputMode="numeric"
          maxLength={4}
        />
        <SelectField
          label="학기"
          value={values.semester}
          options={[
            { value: "1", label: "1학기" },
            { value: "2", label: "2학기" },
          ]}
          onValueChange={(semester) => change({ semester })}
        />
      </div>
      <FormField
        label="시작일"
        type="date"
        value={values.startsOn}
        onValueChange={(startsOn) => change({ startsOn })}
        error={errors.startsOn}
      />
      <FormField
        label="종료일"
        type="date"
        value={values.endsOn}
        onValueChange={(endsOn) => change({ endsOn })}
        error={errors.endsOn}
      />
      {isNew && terms.length > 0 && (
        <SelectField
          label="일과, 학급, 교사 조건, 수업 가져오기"
          value={values.copyFrom}
          options={[
            { value: NO_COPY, label: "가져오지 않기" },
            ...terms.map((term) => ({ value: term.id, label: `${termName(term)}에서 가져오기` })),
          ]}
          onValueChange={(copyFrom) => change({ copyFrom })}
        />
      )}
    </>
  );
}

const dateText = (date: string) => date.replaceAll("-", ". ");

export function Terms() {
  const terms = useTerms();
  if (!terms.data && !terms.error) return null;
  return (
    <RecordScreen<Term, Values>
      // 추가한 뒤 다음 학기를 다시 계산해 채운다.
      key={terms.data?.length}
      kind="학기"
      items={terms.data}
      loadError={terms.error}
      columns={[
        { header: "학기", width: "40%", cell: termName },
        { header: "시작일", width: "30%", cell: (term) => dateText(term.startsOn) },
        { header: "종료일", width: "30%", cell: (term) => dateText(term.endsOn) },
      ]}
      nameOf={termName}
      searchText={termName}
      toValues={(term) => ({
        ...(term
          ? { schoolYear: String(term.schoolYear), semester: String(term.semester) }
          : nextTerm(terms.data ?? [], new Date())),
        startsOn: term?.startsOn ?? "",
        endsOn: term?.endsOn ?? "",
        copyFrom: NO_COPY,
      })}
      validate={(values) => ({
        schoolYear: /^20\d\d$/.test(values.schoolYear) ? undefined : "2027처럼 입력해 주세요.",
        startsOn: values.startsOn ? undefined : "시작일을 골라 주세요.",
        endsOn: !values.endsOn
          ? "종료일을 골라 주세요."
          : values.endsOn <= values.startsOn
            ? "시작일보다 뒤여야 해요."
            : undefined,
      })}
      Form={Form}
      save={async (values, term) => ({
        item: await save<Term>(PATH, term?.id, {
          schoolYear: Number(values.schoolYear),
          semester: Number(values.semester),
          startsOn: values.startsOn,
          endsOn: values.endsOn,
          copyFromTermId: values.copyFrom === NO_COPY ? null : values.copyFrom,
        }),
      })}
      remove={(term) => remove(PATH, term.id)}
      empty={
        <>
          아직 개설된 학기가 없어요.
          <br />
          오른쪽에서 첫 학기를 추가해 주세요.
        </>
      }
    />
  );
}
