import { MySubstitutions } from "../changes/MySubstitutions";
import { useMe } from "../session";
import { WeekView } from "./WeekView";

/** 로그인한 교사 본인의 시간표. */
export function MyTimetable() {
  return (
    <WeekView
      heading="내 시간표"
      name={`${useMe().name} 선생님`}
      view="teacher"
      query=""
      below={(monday) => <MySubstitutions monday={monday} />}
    />
  );
}
