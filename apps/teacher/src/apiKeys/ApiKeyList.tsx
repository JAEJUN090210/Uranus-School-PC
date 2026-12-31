import { Badge } from "@seed-design/react";
import { Notice } from "@uranus/shared/components/Notice";
import { useState } from "react";
import changes from "../changes/Changes.module.css";
import master from "../masterData/MasterData.module.css";
import shared from "../masterData/RecordScreen.module.css";
import { messageOf } from "../messages";
import { ApiKeyDetail } from "./ApiKeyDetail";
import styles from "./ApiKeys.module.css";
import { type ApiKey, isPending, permissionName, useApiKeys } from "./data";

/** 외부 개발자가 우리 학교의 자료를 조회하겠다고 신청한 키. */
export function ApiKeys() {
  const keys = useApiKeys();
  const [picked, setPicked] = useState<string>();
  const selected = keys.data?.find((key) => key.id === picked);
  const sections: [string, string, ApiKey[]][] = [
    ["승인할 신청", "승인할 신청이 없어요.", keys.data?.filter(isPending) ?? []],
    [
      "처리한 신청",
      "아직 처리한 신청이 없어요.",
      keys.data?.filter((key) => !isPending(key)) ?? [],
    ],
  ];
  return (
    <>
      <header className={master.header}>
        <div className={master.title}>
          <h1 className="screenTitle">API 승인</h1>
        </div>
      </header>
      <div className={master.content}>
        {keys.error ? <Notice tone="critical">{messageOf(keys.error)}</Notice> : null}
        <div className={shared.layout}>
          <div className={changes.lists}>
            {keys.data &&
              sections.map(([title, empty, items]) => (
                <section key={title} className={shared.card} aria-label={title}>
                  <h2 className="t6Bold">{title}</h2>
                  {items.length === 0 ? (
                    <p className="t4Regular muted">{empty}</p>
                  ) : (
                    <KeyTable items={items} picked={picked} onPick={setPicked} />
                  )}
                </section>
              ))}
          </div>
          <section className={shared.card} aria-label="신청 내용">
            {selected ? (
              <ApiKeyDetail key={selected.id} apiKey={selected} />
            ) : (
              <>
                <h2 className="t6Bold">신청 내용</h2>
                <p className="t4Regular muted">왼쪽에서 신청을 고르면 내용을 볼 수 있어요.</p>
              </>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

/** 승인할 신청이면 신청한 조회를, 아니면 쓸 수 있는 조회를 적는다. */
const viewsOf = (key: ApiKey) =>
  ((isPending(key) ? key.request?.permissions : key.permissions) ?? [])
    .map(permissionName)
    .join(", ") || "없음";

function KeyTable(props: {
  items: ApiKey[];
  picked: string | undefined;
  onPick: (id: string) => void;
}) {
  return (
    <table className={`${shared.table} ${styles.table}`}>
      <thead>
        <tr>
          {["이름", "조회", "상태"].map((header) => (
            <th key={header} scope="col" className="t3Medium">
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {props.items.map((key) => (
          <tr key={key.id} data-selected={key.id === props.picked ? "" : undefined}>
            <th scope="row">
              <button
                type="button"
                className={`${shared.pick} ${changes.side}`}
                onClick={() => props.onPick(key.id)}
              >
                <span className="t4Bold">{key.name}</span>
                <span className="t3Regular muted">{key.developer.name}</span>
              </button>
            </th>
            <td className={`t4Regular ${styles.long}`}>{viewsOf(key)}</td>
            <td>
              <KeyStatus apiKey={key} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** 쓸 수 없으면 그 이유부터, 아니면 승인할 신청이 있는지 보여준다. */
export function KeyStatus({ apiKey }: { apiKey: ApiKey }) {
  const { operatorStop, schoolStop, request, permissions } = apiKey;
  const [label, tone] = operatorStop
    ? (["운영자가 중지", "critical"] as const)
    : schoolStop
      ? (["학교가 중지", "critical"] as const)
      : request?.status === "PENDING"
        ? (["승인 대기", "informative"] as const)
        : request?.status === "REJECTED" && permissions.length === 0
          ? (["거절됨", "neutral"] as const)
          : (["사용 중", "positive"] as const);
  return (
    <Badge.Root variant="weak" size="large" tone={tone}>
      <Badge.Label>{label}</Badge.Label>
    </Badge.Root>
  );
}
