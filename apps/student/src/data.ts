import { useSavedQuery } from "@uranus/shared/useSavedQuery";
import type { Week } from "@uranus/shared/week";
import { isCodeRejected, request } from "./api";
import { type Profile, weeks } from "./profile";

const pathOf = ({ grade, number }: Pick<Profile, "grade" | "number">, monday: string) =>
  `/timetable?grade=${grade}&number=${number}&date=${monday}`;

export const fetchWeek = (
  code: string,
  schoolClass: Pick<Profile, "grade" | "number">,
  monday: string,
) => request<Week>(code, pathOf(schoolClass, monday));

/** 학교 코드가 바뀌었으면 새 코드를 넣을 때까지 다시 묻지 않는다. */
export const useWeek = (profile: Profile, monday: string) =>
  useSavedQuery<Week>({
    name: pathOf(profile, monday),
    store: weeks,
    fetch: () => fetchWeek(profile.code, profile, monday),
    isFinal: isCodeRejected,
  });
