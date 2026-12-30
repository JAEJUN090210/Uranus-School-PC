import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@uranus/shared/components/Toast";
import { useEffect, useRef } from "react";
import { useCurrentTerm } from "../masterData/term";
import { isGenerating, useTimetables } from "./data";

/** 어느 메뉴에 있든 편성이 끝나면 알려준다. */
export function GenerationNotice() {
  const { term } = useCurrentTerm();
  const { data } = useTimetables(term?.id);
  const running = useRef<string[]>([]);
  const toast = useToast();
  const queries = useQueryClient();

  useEffect(() => {
    if (!data) return;
    for (const timetable of data) {
      if (isGenerating(timetable) || !running.current.includes(timetable.id)) continue;
      queries.invalidateQueries({ queryKey: [`/admin/timetables/${timetable.id}`] });
      if (timetable.status === "DONE") toast(`${timetable.name} 편성이 끝났어요`);
      if (timetable.status === "CANCELLED") toast(`${timetable.name} 편성을 취소했어요`);
      if (timetable.status === "FAILED")
        toast(`${timetable.name} 편성에 실패했어요. 다시 시도해 주세요.`, "critical");
    }
    running.current = data.filter(isGenerating).map((timetable) => timetable.id);
  }, [data, queries, toast]);
  return null;
}
