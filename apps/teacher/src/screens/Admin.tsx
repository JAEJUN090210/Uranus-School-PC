import { ActionButton } from "@seed-design/react";
import { ToastProvider } from "../components/Toast";
import { UnsavedGuard, useGuard } from "../components/UnsavedGuard";
import { MasterData } from "../masterData/MasterData";
import { useMe } from "../session";
import styles from "./Admin.module.css";

/** 학교 관리자 화면의 틀. 메뉴는 기능을 만들 때마다 추가한다. */
export function Admin({ onLogout }: { onLogout: () => void }) {
  return (
    <ToastProvider>
      <UnsavedGuard>
        <div className={styles.layout}>
          <Navigation onLogout={onLogout} />
          <main className={styles.main}>
            <MasterData />
          </main>
        </div>
      </UnsavedGuard>
    </ToastProvider>
  );
}

function Navigation({ onLogout }: { onLogout: () => void }) {
  const me = useMe();
  const { leave } = useGuard();
  return (
    <nav className={styles.navigation} aria-label="주 메뉴">
      <div className={styles.brand}>
        <strong className="t7Bold">Uranus School</strong>
        <span className="t3Regular muted">{me.school.name}</span>
      </div>
      <button type="button" className={`t5Bold ${styles.item}`} aria-current="page">
        기초 자료
      </button>
      <div className={styles.account}>
        <span>
          <strong className="t4Bold">{me.name}</strong>
          <span className="t3Regular muted">학교 관리자</span>
        </span>
        <ActionButton variant="neutralWeak" size="small" onClick={() => leave(onLogout)}>
          로그아웃
        </ActionButton>
      </div>
    </nav>
  );
}
