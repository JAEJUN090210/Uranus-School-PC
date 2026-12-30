import { ActionButton } from "@seed-design/react";
import type { Me } from "../api";
import styles from "./Home.module.css";

/** 메뉴와 화면은 기능을 추가하면서 채운다. */
export function Home({ me, onLogout }: { me: Me; onLogout: () => void }) {
  return (
    <main className={styles.layout}>
      <section className={styles.card}>
        <div>
          <p className="t4Regular muted">{me.school.name}</p>
          <h1 className="screenTitle">{me.name} 선생님, 반가워요</h1>
        </div>
        <dl className={`t5Regular ${styles.details}`}>
          <dt>아이디</dt>
          <dd>{me.loginId}</dd>
          <dt>역할</dt>
          <dd>{me.role === "SCHOOL_ADMIN" ? "학교 관리자" : "교사"}</dd>
          <dt>학교 코드</dt>
          <dd>{me.school.code}</dd>
        </dl>
        <ActionButton variant="neutralWeak" size="medium" onClick={onLogout}>
          로그아웃
        </ActionButton>
      </section>
    </main>
  );
}
