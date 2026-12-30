import { ActionButton } from "@seed-design/react";
import { useState } from "react";
import { Accounts } from "../accounts/Accounts";
import { ToastProvider } from "../components/Toast";
import { UnsavedGuard, useGuard } from "../components/UnsavedGuard";
import { type Kind, MasterData } from "../masterData/MasterData";
import { TermProvider } from "../masterData/term";
import { useMe } from "../session";
import { SchoolSettings } from "../settings/SchoolSettings";
import { GenerationNotice } from "../timetable/GenerationNotice";
import { Timetables } from "../timetable/Timetables";
import styles from "./Admin.module.css";

type Menu = "timetable" | "masterData" | "accounts" | "settings";

const MENUS: [Menu, string][] = [
  ["timetable", "시간표"],
  ["masterData", "기초 자료"],
  ["accounts", "교사 계정"],
  ["settings", "학교 설정"],
];

/** 학교 관리자 화면의 틀. 메뉴는 기능을 만들 때마다 추가한다. */
export function Admin({ onLogout }: { onLogout: () => void }) {
  const [menu, setMenu] = useState<Menu>("masterData");
  const [start, setStart] = useState<Kind>();
  // 메뉴를 다시 누르면 시간표를 닫고 목록부터 보여준다.
  const [visit, setVisit] = useState(0);
  const open = (next: Menu, kind?: Kind) => {
    setStart(kind);
    setMenu(next);
    setVisit((count) => count + 1);
  };
  return (
    <ToastProvider>
      <UnsavedGuard>
        <TermProvider>
          <GenerationNotice />
          <div className={styles.layout}>
            <Navigation menu={menu} onOpen={open} onLogout={onLogout} />
            <main className={styles.main}>
              {menu === "masterData" && <MasterData start={start} />}
              {menu === "timetable" && (
                <Timetables key={visit} onFix={() => open("masterData", "check")} />
              )}
              {menu === "accounts" && <Accounts />}
              {menu === "settings" && <SchoolSettings />}
            </main>
          </div>
        </TermProvider>
      </UnsavedGuard>
    </ToastProvider>
  );
}

function Navigation(props: { menu: Menu; onOpen: (menu: Menu) => void; onLogout: () => void }) {
  const me = useMe();
  const { leave } = useGuard();
  return (
    <nav className={styles.navigation} aria-label="주 메뉴">
      <div className={styles.brand}>
        <strong className="t7Bold">Uranus School</strong>
        <span className="t3Regular muted">{me.school.name}</span>
      </div>
      {MENUS.map(([menu, label]) => {
        const current = menu === props.menu;
        return (
          <button
            key={menu}
            type="button"
            className={`${current ? "t5Bold" : "t5Regular"} ${styles.item}`}
            aria-current={current ? "page" : undefined}
            onClick={() => {
              if (!current || menu === "timetable") leave(() => props.onOpen(menu));
            }}
          >
            {label}
          </button>
        );
      })}
      <div className={styles.account}>
        <span>
          <strong className="t4Bold">{me.name}</strong>
          <span className="t3Regular muted">학교 관리자</span>
        </span>
        <ActionButton variant="neutralWeak" size="small" onClick={() => leave(props.onLogout)}>
          로그아웃
        </ActionButton>
      </div>
    </nav>
  );
}
