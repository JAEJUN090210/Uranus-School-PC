import { useSavedQuery } from "@uranus/shared/useSavedQuery";
import type { Week } from "@uranus/shared/week";
import { useMemo } from "react";
import { request } from "../api";
import { useSession } from "../session";
import { saved } from "./saved";

export interface Directory {
  /** 로그인한 사람의 교사 자료. 수업을 맡지 않은 관리자면 null이다. */
  teacherId: string | null;
  classes: { grade: number; number: number }[];
  teachers: { id: string; name: string }[];
  rooms: { id: string; name: string }[];
  /** 보강을 신청할 때 고를 과목. 예전에 저장해 둔 자료에는 없다. */
  subjects?: { id: string; name: string }[];
}

/** 마지막으로 받은 자료를 저장해 두고, 연결이 끊긴 채로 켰을 때도 보여준다. */
export function useSaved<T>(path: string | undefined) {
  const { me, reconnect } = useSession();
  const store = useMemo(
    () => ({
      load: <D>(name: string) => saved.load<D>(me.id, name),
      save: (name: string, data: unknown) => saved.save(me.id, name, data),
    }),
    [me.id],
  );
  return useSavedQuery<T>({
    name: path,
    store,
    fetch: () => request<T>("GET", path as string),
    enabled: reconnect === undefined,
  });
}

export const useDirectory = () => useSaved<Directory>("/teacher/directory");

/** query는 "grade=1&number=2"처럼 누구의 시간표인지 정한다. 비어 있으면 본인이다. */
export const useWeek = (query: string | undefined, monday: string) =>
  useSaved<Week>(
    query === undefined
      ? undefined
      : `/teacher/timetable?${query}${query === "" ? "" : "&"}date=${monday}`,
  );
