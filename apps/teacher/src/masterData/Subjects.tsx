import { FormField } from "@uranus/shared/components/FormField";
import { remove, type Subject, save, useSubjects } from "./data";
import { type FormProps, RecordScreen } from "./RecordScreen";

const PATH = "/admin/subjects";

interface Values {
  name: string;
  shortName: string;
}

function Form({ values, errors, change }: FormProps<Values>) {
  return (
    <>
      <FormField
        label="과목 이름"
        value={values.name}
        onValueChange={(name) => change({ name })}
        error={errors.name}
        maxLength={50}
      />
      <FormField
        label="약칭"
        description="전체 교사 시간표처럼 좁은 칸에 보여요. 비워 두면 과목 이름을 써요."
        value={values.shortName}
        onValueChange={(shortName) => change({ shortName })}
        error={errors.shortName}
        maxLength={10}
      />
    </>
  );
}

export function Subjects() {
  const subjects = useSubjects();
  return (
    <RecordScreen<Subject, Values>
      kind="과목"
      items={subjects.data}
      loadError={subjects.error}
      columns={[
        { header: "과목 이름", width: "60%", cell: (subject) => subject.name },
        { header: "약칭", width: "40%", cell: (subject) => subject.shortName },
      ]}
      nameOf={(subject) => subject.name}
      searchText={(subject) => `${subject.name} ${subject.shortName}`}
      toValues={(subject) => ({ name: subject?.name ?? "", shortName: subject?.shortName ?? "" })}
      validate={(values) => ({
        name: values.name.trim() ? undefined : "과목 이름을 입력해 주세요.",
        shortName:
          values.shortName.trim() || values.name.trim().length <= 10
            ? undefined
            : "과목 이름이 길어서 10자 이하의 약칭이 필요해요.",
      })}
      Form={Form}
      save={async (values, subject) => ({
        item: await save<Subject>(PATH, subject?.id, {
          name: values.name.trim(),
          shortName: values.shortName.trim() || values.name.trim(),
        }),
      })}
      remove={(subject) => remove(PATH, subject.id)}
      empty="아직 과목이 없어요. 오른쪽에서 첫 과목을 추가해 주세요."
    />
  );
}
