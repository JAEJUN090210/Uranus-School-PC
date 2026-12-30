import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@uranus/shared/components/Toast";
import { useEffect, useState } from "react";
import { request } from "../api";
import type { Slot } from "../masterData/data";
import { messageOf } from "../messages";
import type { Detail } from "./data";
import { blockOf, type Option, type Placement, placementsFor, placementsOf } from "./moving";

export interface Moving {
  /** 고른 수업. */
  selected: string | undefined;
  select: (blockId: string | undefined) => void;
  /** 고른 수업을 놓을 수 있는 자리. 불러오는 중이면 undefined이다. */
  options: Option[] | undefined;
  moveTo: (slot: Slot) => void;
  togglePin: () => void;
  undo: () => void;
  canUndo: boolean;
  saving: boolean;
}

/** 수업을 골라 옮기고 되돌린다. 옮길 때마다 바로 저장한다. */
export function useMoving(id: string, detail: Detail | undefined): Moving {
  const [selected, select] = useState<string>();
  const [history, setHistory] = useState<Placement[][]>([]);
  const queries = useQueryClient();
  const toast = useToast();
  const lessons = detail?.lessons ?? [];
  const path = `/admin/timetables/${id}`;

  const movable = selected !== undefined && blockOf(lessons, selected)?.block.fixed === false;
  // 다른 수업을 옮기면 놓을 수 있는 자리도 달라진다.
  const optionsOf = (blockId: string) => ({
    queryKey: [`${path}/blocks/${blockId}/options`, history.length, detail],
    queryFn: () => request<Option[]>("GET", `${path}/blocks/${blockId}/options`),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
  const options = useQuery({ ...optionsOf(selected ?? ""), enabled: movable });
  useEffect(() => {
    if (options.error) toast(messageOf(options.error), "critical");
  }, [options.error, toast]);

  const save = async (placements: Placement[]) =>
    queries.setQueryData(
      [path],
      await request<Detail>("PUT", `${path}/blocks`, { moves: placements }),
    );
  const onError = (error: unknown) => {
    toast(messageOf(error), "critical");
    // 다른 곳에서 바뀌었을 수 있으니 저장된 내용을 다시 보여준다.
    queries.invalidateQueries({ queryKey: [path] });
  };

  const saving = useMutation({
    mutationFn: async (change: { slot: Slot } | { pinned: boolean }) => {
      if (!selected) return;
      let next: Placement[];
      if ("slot" in change) {
        // 끌어서 바로 놓으면 자리를 불러오기 전일 수 있다.
        const { slot } = change;
        const option = (await queries.fetchQuery(optionsOf(selected))).find(
          (item) => item.slot.day === slot.day && item.slot.period === slot.period,
        );
        if (!option) return;
        next = placementsFor(lessons, option);
      } else {
        next = placementsOf(lessons, [selected]).map((item) => ({ ...item, ...change }));
      }
      const before = placementsOf(
        lessons,
        next.map((item) => item.blockId),
      );
      await save(next);
      setHistory((current) => [...current, before]);
      if ("slot" in change) select(undefined);
    },
    onError,
  });
  const undoing = useMutation({
    mutationFn: async () => {
      const last = history.at(-1);
      if (!last) return;
      await save(last);
      setHistory((current) => current.slice(0, -1));
      select(undefined);
    },
    onError,
  });
  const busy = saving.isPending || undoing.isPending;

  useEffect(() => {
    if (!selected) return;
    const cancel = (event: KeyboardEvent) => event.key === "Escape" && select(undefined);
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, [selected]);

  return {
    selected,
    select,
    options: movable ? options.data : undefined,
    moveTo: (slot) => !busy && saving.mutate({ slot }),
    togglePin: () => {
      const block = selected && blockOf(lessons, selected)?.block;
      if (block && !busy) saving.mutate({ pinned: !block.pinned });
    },
    undo: () => !busy && undoing.mutate(),
    canUndo: history.length > 0,
    saving: busy,
  };
}
