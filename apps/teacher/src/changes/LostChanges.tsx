import { Notice } from "@uranus/shared/components/Notice";
import styles from "./Changes.module.css";
import { type Makeup, placeOf, type Side, type Substitution } from "./data";

/** 시간표를 바꾸면 취소되는 변경. 셋 중 하나만 있다. */
export interface Lost {
  substitution: Substitution | null;
  swap: { id: string; requester: Side; peer: Side } | null;
  makeup?: Makeup | null;
}

/** 서버가 취소될 변경이 있다고 거절한 오류에서 목록을 꺼낸다. */
export function lostChangesOf(error: unknown): Lost[] {
  const { code, details } = (error ?? {}) as { code?: string; details?: { issues?: Lost[] } };
  return code === "CHANGES_WILL_BE_CANCELLED" ? (details?.issues ?? []) : [];
}

export function LostChanges({ items }: { items: Lost[] }) {
  if (items.length === 0) return null;
  return (
    <div className={styles.lost}>
      <Notice tone="warning">{`대강, 교체, 보강 ${items.length}건이 함께 취소돼요.`}</Notice>
      <ul className="t4Regular">
        {items.map(({ substitution, swap, makeup }) =>
          substitution ? (
            <li key={substitution.id}>
              대강 · {placeOf(substitution)} {substitution.classes.join(", ")} {substitution.lesson}{" "}
              ({substitution.teacher.name} → {substitution.substitute.name})
            </li>
          ) : swap ? (
            <li key={swap.id}>
              교체 · {placeOf(swap.requester)} {swap.requester.lesson} (
              {swap.requester.teacher.name}) ↔ {placeOf(swap.peer)} {swap.peer.lesson} (
              {swap.peer.teacher.name})
            </li>
          ) : makeup ? (
            <li key={makeup.id}>
              보강 · {placeOf(makeup)} {makeup.schoolClass} {makeup.lesson} ({makeup.teacher.name})
            </li>
          ) : null,
        )}
      </ul>
    </div>
  );
}
