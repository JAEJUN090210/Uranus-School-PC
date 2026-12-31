import { ActionButton } from "@seed-design/react";
import { NewsSettingsDialog } from "@uranus/shared/components/NewsSettings";
import { type ReactNode, useState } from "react";
import { useMe } from "../session";
import styles from "./Shell.module.css";
import { useGuard } from "./UnsavedGuard";

/** 메뉴, 이름, 이름 옆에 적을 수와 그 뜻. 예: ["swap", "교체·신청", 2, "답할 요청"] */
export type MenuItem<Menu> = [Menu, string, number?, string?];

/** 왼쪽 메뉴와 오른쪽 화면으로 나눈 틀. */
export function Shell<Menu extends string>(props: {
  menus: MenuItem<Menu>[];
  current: Menu;
  /** 저장하지 않은 내용이 있으면 먼저 물은 뒤 부른다. */
  onOpen: (menu: Menu) => void;
  /** 다시 누르면 처음 화면으로 돌아가는 메뉴. 다른 메뉴는 다시 눌러도 보던 곳에 머문다. */
  reopen?: Menu;
  onLogout: () => void;
  children: ReactNode;
}) {
  const me = useMe();
  const { leave } = useGuard();
  const [setting, setSetting] = useState(false);
  return (
    <div className={styles.layout}>
      <nav className={styles.navigation} aria-label="주 메뉴">
        <div className={styles.brand}>
          <strong className="t7Bold">Uranus School</strong>
          <span className="t3Regular muted">{me.school.name}</span>
        </div>
        {props.menus.map(([menu, label, count, unit]) => {
          const current = menu === props.current;
          return (
            <button
              key={menu}
              type="button"
              className={`${current ? "t5Bold" : "t5Regular"} ${styles.item}`}
              aria-current={current ? "page" : undefined}
              aria-label={count ? `${label} ${unit} ${count}건` : undefined}
              onClick={() => {
                if (!current || menu === props.reopen) leave(() => props.onOpen(menu));
              }}
            >
              {label}
              {count ? <span className={`t3Bold ${styles.count}`}>{count}</span> : null}
            </button>
          );
        })}
        <button
          type="button"
          className={`t4Regular ${styles.item} ${styles.settings}`}
          onClick={() => setSetting(true)}
        >
          알림 설정
        </button>
        {setting && (
          <NewsSettingsDialog
            kinds={[["timetable", "시간표 변경과 교체·신청 알림 받기"]]}
            onClose={() => setSetting(false)}
          />
        )}
        <div className={styles.account}>
          <span>
            <strong className="t4Bold">{me.name}</strong>
            <span className="t3Regular muted">
              {me.role === "SCHOOL_ADMIN" ? "학교 관리자" : "교사"}
            </span>
          </span>
          <ActionButton variant="neutralWeak" size="small" onClick={() => leave(props.onLogout)}>
            로그아웃
          </ActionButton>
        </div>
      </nav>
      <main className={styles.main}>{props.children}</main>
    </div>
  );
}
