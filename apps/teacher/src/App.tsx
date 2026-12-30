import { ActionButton, ProgressCircle } from "@seed-design/react";
import { useCallback, useEffect, useState } from "react";
import { getMe, logout, type Me, restore, type Session } from "./api";
import { isSessionExpired, messageOf } from "./messages";
import { schoolCode } from "./schoolCode";
import { Admin } from "./screens/Admin";
import { ChangePassword } from "./screens/ChangePassword";
import { Home } from "./screens/Home";
import { Login } from "./screens/Login";
import { SessionProvider } from "./session";

type View =
  | { name: "loading" }
  | { name: "offline"; message: string }
  | { name: "login"; notice?: string }
  | { name: "changePassword" }
  | { name: "home"; me: Me };

export function App() {
  const [view, setView] = useState<View>({ name: "loading" });

  const enter = useCallback(async (session: Session) => {
    if (session.mustChangePassword) return setView({ name: "changePassword" });
    setView({ name: "loading" });
    const me = await getMe();
    // 학교 코드가 다시 발급됐으면 새 코드로 바꿔 둔다.
    schoolCode.save(me.school.code);
    setView({ name: "home", me });
  }, []);

  const fail = useCallback((reason: unknown) => {
    const message = messageOf(reason);
    setView(
      isSessionExpired(reason) ? { name: "login", notice: message } : { name: "offline", message },
    );
  }, []);

  /** 저장된 로그인을 이어 간다. 연결이 끊겨 있으면 로그인을 지우지 않고 다시 시도하게 한다. */
  const start = useCallback(async () => {
    setView({ name: "loading" });
    try {
      const session = await restore();
      if (session) await enter(session);
      else setView({ name: "login" });
    } catch (reason) {
      fail(reason);
    }
  }, [enter, fail]);

  useEffect(() => {
    start();
  }, [start]);

  const leave = async () => {
    setView({ name: "loading" });
    await logout();
    setView({ name: "login" });
  };
  const proceed = (session: Session) => enter(session).catch(fail);

  switch (view.name) {
    case "loading":
      return (
        <div className="center" role="status" aria-label="불러오는 중">
          <ProgressCircle.Root size="40" tone="neutral">
            <ProgressCircle.Track />
            <ProgressCircle.Range />
          </ProgressCircle.Root>
        </div>
      );
    case "offline":
      return (
        <div className="center">
          <p className="articleBody" role="alert">
            {view.message}
          </p>
          <ActionButton variant="neutralSolid" size="medium" onClick={start}>
            다시 연결하기
          </ActionButton>
        </div>
      );
    case "login":
      return <Login notice={view.notice} onLogin={proceed} />;
    case "changePassword":
      return <ChangePassword onChanged={proceed} onExpired={fail} onLogout={leave} />;
    case "home":
      return (
        <SessionProvider me={view.me} onExpired={fail}>
          {view.me.role === "SCHOOL_ADMIN" ? (
            <Admin onLogout={leave} />
          ) : (
            <Home me={view.me} onLogout={leave} />
          )}
        </SessionProvider>
      );
  }
}
