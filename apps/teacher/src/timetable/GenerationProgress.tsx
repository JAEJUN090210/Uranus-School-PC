import { ActionButton, ProgressCircle } from "@seed-design/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@uranus/shared/components/Toast";
import { useEffect, useState } from "react";
import { request } from "../api";
import { messageOf } from "../messages";
import type { Timetable } from "./data";
import styles from "./GenerationProgress.module.css";
import { progressText, timeLeft } from "./progress";

/** 편성이 얼마나 진행됐는지 보여주고 멈출 수 있게 한다. */
export function GenerationProgress({ timetable }: { timetable: Timetable }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const toast = useToast();
  const queries = useQueryClient();
  const stopping = useMutation({
    mutationFn: () => request<Timetable>("POST", `/admin/timetables/${timetable.id}/stop`),
    onSuccess: () => queries.invalidateQueries(),
    onError: (error) => toast(messageOf(error), "critical"),
  });
  const waiting = timetable.status === "QUEUED";
  const { ratio, text } = timeLeft(timetable, now);
  // 멈추라고 한 뒤 서버가 지금까지의 결과를 저장할 때까지 잠깐 걸린다.
  const stopped = stopping.isPending || stopping.isSuccess;

  return (
    <section className={styles.progress} aria-label={`${timetable.name} 편성 상태`}>
      <ProgressCircle.Root
        size="40"
        tone="brand"
        {...(waiting ? {} : { value: ratio * 100, minValue: 0, maxValue: 100 })}
        aria-label="편성 진행"
      >
        <ProgressCircle.Track />
        <ProgressCircle.Range />
      </ProgressCircle.Root>
      <div className={styles.text}>
        <strong className="t5Bold">{timetable.name} 편성 중</strong>
        <span className="t4Regular" aria-live="polite">
          {progressText(timetable)}
        </span>
        <span className="t3Regular muted">{text}. 앱을 꺼도 편성은 계속돼요.</span>
      </div>
      <ActionButton
        variant="neutralWeak"
        size="medium"
        loading={stopped}
        onClick={() => stopping.mutate()}
      >
        {waiting ? "취소하기" : "여기서 멈추기"}
      </ActionButton>
    </section>
  );
}
