import { useQuery } from "@tanstack/react-query";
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
}

const CHECK_EVERY = 5 * 60 * 1000;

/** 저장해 둔 내용을 먼저 보여주고, 창으로 돌아올 때와 5분마다 바뀌었는지 확인한다. */
function useSaved<T>(path: string | undefined) {
  const { me, reconnect } = useSession();
  const last = useMemo(() => (path ? saved.load<T>(me.id, path) : undefined), [me.id, path]);
  return useQuery({
    queryKey: [path],
    queryFn: async () => {
      const data = await request<T>("GET", path as string);
      saved.save(me.id, path as string, data);
      return data;
    },
    enabled: path !== undefined && reconnect === undefined,
    initialData: last?.data,
    initialDataUpdatedAt: last?.at,
    refetchInterval: CHECK_EVERY,
    refetchOnWindowFocus: "always",
    // 끊긴 것을 브라우저가 짐작하게 두지 않고 직접 보내 본다.
    networkMode: "always",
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
