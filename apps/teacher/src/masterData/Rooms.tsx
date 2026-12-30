import { FormField } from "@uranus/shared/components/FormField";
import { type Room, remove, save, useRooms } from "./data";
import { type FormProps, RecordScreen } from "./RecordScreen";

const PATH = "/admin/rooms";

interface Values {
  name: string;
  type: string;
}

function Form({ values, errors, change }: FormProps<Values>) {
  return (
    <>
      <FormField
        label="교실 이름"
        value={values.name}
        onValueChange={(name) => change({ name })}
        error={errors.name}
        maxLength={50}
      />
      <FormField
        label="유형"
        description="일반 교실, 과학실, 체육관처럼 적어 주세요."
        value={values.type}
        onValueChange={(type) => change({ type })}
        error={errors.type}
        maxLength={30}
      />
    </>
  );
}

export function Rooms() {
  const rooms = useRooms();
  return (
    <RecordScreen<Room, Values>
      kind="교실"
      items={rooms.data}
      loadError={rooms.error}
      columns={[
        { header: "교실 이름", width: "60%", cell: (room) => room.name },
        { header: "유형", width: "40%", cell: (room) => room.type },
      ]}
      nameOf={(room) => room.name}
      searchText={(room) => `${room.name} ${room.type}`}
      toValues={(room) => ({ name: room?.name ?? "", type: room?.type ?? "일반 교실" })}
      validate={(values) => ({
        name: values.name.trim() ? undefined : "교실 이름을 입력해 주세요.",
        type: values.type.trim() ? undefined : "유형을 입력해 주세요.",
      })}
      Form={Form}
      save={async (values, room) => ({
        item: await save<Room>(PATH, room?.id, {
          name: values.name.trim(),
          type: values.type.trim(),
        }),
      })}
      remove={(room) => remove(PATH, room.id)}
      empty="아직 교실이 없어요. 오른쪽에서 첫 교실을 추가해 주세요."
    />
  );
}
