import { SegmentedControl } from "@seed-design/react";
import { CheckField } from "@uranus/shared/components/CheckField";
import { FormField } from "@uranus/shared/components/FormField";
import { SelectField } from "@uranus/shared/components/SelectField";
import { request } from "../api";
import { messageOf } from "../messages";
import { className, type Room, remove, type SchoolClass, save, useClasses, useRooms } from "./data";
import { type FormProps, RecordScreen } from "./RecordScreen";
import styles from "./RecordScreen.module.css";

const NO_ROOM = "none";

interface Values {
  /** many는 한 학년의 여러 반을 1반부터 만든다. */
  mode: "many" | "one";
  grade: string;
  number: string;
  count: string;
  withRooms: boolean;
  homeRoomId: string;
}

function Form({ values, errors, change, isNew }: FormProps<Values>) {
  const many = isNew && values.mode === "many";
  return (
    <>
      {isNew && (
        <SegmentedControl.Root
          value={values.mode}
          onValueChange={(mode) => change({ mode: mode as Values["mode"] })}
          aria-label="추가하는 방법"
        >
          <SegmentedControl.Indicator />
          <SegmentedControl.Item value="many">
            <SegmentedControl.ItemHiddenInput />
            한꺼번에
          </SegmentedControl.Item>
          <SegmentedControl.Item value="one">
            <SegmentedControl.ItemHiddenInput />
            하나씩
          </SegmentedControl.Item>
        </SegmentedControl.Root>
      )}
      <div className={styles.pair}>
        <SelectField
          label="학년"
          value={values.grade}
          options={["1", "2", "3", "4", "5", "6"].map((grade) => ({
            value: grade,
            label: `${grade}학년`,
          }))}
          onValueChange={(grade) => change({ grade })}
        />
        {many ? (
          <FormField
            label="반 수"
            inputMode="numeric"
            maxLength={2}
            value={values.count}
            onValueChange={(count) => change({ count: count.replace(/\D/g, "") })}
            error={errors.count}
          />
        ) : (
          <FormField
            label="반"
            inputMode="numeric"
            maxLength={2}
            value={values.number}
            onValueChange={(number) => change({ number: number.replace(/\D/g, "") })}
            error={errors.number}
          />
        )}
      </div>
      {many ? (
        <>
          <CheckField
            label="학급 교실도 함께 만들기"
            checked={values.withRooms}
            onCheckedChange={(withRooms) => change({ withRooms })}
          />
          <p className="t3Regular muted">
            1반부터 만들고, 이미 있는 반은 그대로 둬요. 교실 이름은 '{values.grade}-1 교실'처럼
            정해요.
          </p>
        </>
      ) : (
        <HomeRoom
          value={values.homeRoomId}
          onValueChange={(homeRoomId) => change({ homeRoomId })}
        />
      )}
    </>
  );
}

function HomeRoom(props: { value: string; onValueChange: (value: string) => void }) {
  const rooms = useRooms().data ?? [];
  return (
    <SelectField
      label="학급 교실"
      value={props.value}
      options={[
        { value: NO_ROOM, label: "정하지 않음" },
        ...rooms.map((room) => ({ value: room.id, label: room.name })),
      ]}
      onValueChange={props.onValueChange}
    />
  );
}

const inRange = (text: string) => Number(text) >= 1 && Number(text) <= 50;

export function Classes({ termId }: { termId: string }) {
  const path = `/admin/terms/${termId}/classes`;
  const classes = useClasses(termId);
  const rooms = useRooms();
  const roomName = new Map(rooms.data?.map((room) => [room.id, room.name]));

  /** 도중에 실패해도 다시 누르면 남은 반만 만든다. */
  const addMany = async (values: Values) => {
    const grade = Number(values.grade);
    const existing = new Set(classes.data?.map(className));
    const used = new Set(classes.data?.map((item) => item.homeRoomId));
    const created: SchoolClass[] = [];
    try {
      for (let number = 1; number <= Number(values.count); number++) {
        if (existing.has(`${grade}-${number}`)) continue;
        let homeRoomId: string | null = null;
        if (values.withRooms) {
          const name = `${grade}-${number} 교실`;
          const found = rooms.data?.find((room) => room.name === name);
          const room =
            found ?? (await request<Room>("POST", "/admin/rooms", { name, type: "일반 교실" }));
          homeRoomId = used.has(room.id) ? null : room.id;
        }
        created.push(await request<SchoolClass>("POST", path, { grade, number, homeRoomId }));
      }
    } catch (error) {
      if (created.length === 0) throw error;
      const last = created.at(-1) as SchoolClass;
      return {
        item: last,
        warning: `${className(last)}까지만 추가했어요. 다시 추가하면 남은 반을 이어서 만들어요. ${messageOf(error)}`,
      };
    }
    const item = created.at(-1) ?? classes.data?.find((schoolClass) => schoolClass.grade === grade);
    return {
      item: item as SchoolClass,
      message:
        created.length > 0
          ? `${grade}학년에 ${created.length}개 반을 추가했어요`
          : "이미 모두 있는 반이에요",
    };
  };

  return (
    <RecordScreen<SchoolClass, Values>
      kind="학급"
      items={rooms.data && classes.data}
      loadError={classes.error ?? rooms.error}
      columns={[
        { header: "학급", width: "40%", cell: className },
        {
          header: "학급 교실",
          width: "60%",
          cell: (item) =>
            (item.homeRoomId && roomName.get(item.homeRoomId)) || (
              <span className="muted">정하지 않음</span>
            ),
        },
      ]}
      nameOf={className}
      searchText={(item) => `${className(item)} ${item.grade}학년 ${item.number}반`}
      toValues={(item) => ({
        mode: "many",
        grade: String(item?.grade ?? 1),
        number: String(item?.number ?? ""),
        count: "",
        withRooms: true,
        homeRoomId: item?.homeRoomId ?? NO_ROOM,
      })}
      validate={(values, item) =>
        !item && values.mode === "many"
          ? { count: inRange(values.count) ? undefined : "1~50으로 입력해 주세요." }
          : { number: inRange(values.number) ? undefined : "1~50으로 입력해 주세요." }
      }
      Form={Form}
      save={async (values, item) =>
        !item && values.mode === "many"
          ? addMany(values)
          : {
              item: await save<SchoolClass>(path, item?.id, {
                grade: Number(values.grade),
                number: Number(values.number),
                homeRoomId: values.homeRoomId === NO_ROOM ? null : values.homeRoomId,
              }),
            }
      }
      remove={(item) => remove(path, item.id)}
      empty="아직 학급이 없어요. 오른쪽에서 학년과 반 수를 정해 추가해 주세요."
    />
  );
}
