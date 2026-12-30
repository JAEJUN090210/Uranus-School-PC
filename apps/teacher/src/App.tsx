import { ActionButton, ProgressCircle } from "@seed-design/react";
import { notify } from "@uranus/shared/desktop";
import { useCallback, useEffect, useState } from "react";
import { type ApiError, getMe, logout, type Me, restore, type Session } from "./api";
import { isSessionExpired, messageOf } from "./messages";
import { schoolCode } from "./schoolCode";
import { Admin } from "./screens/Admin";
import { ChangePassword } from "./screens/ChangePassword";
import { Login } from "./screens/Login";
import { Teacher } from "./screens/Teacher";
import { SessionProvider } from "./session";
import { saved } from "./viewing/saved";

type View =
  | { name: "loading" }
  | { name: "offline"; message: string }
  | { name: "login"; notice?: string }
  | { name: "changePassword" }
  | { name: "home"; me: Me }
  /** 연결이 끊긴 채로 켰을 때. 저장해 둔 시간표만 보여준다. */
  | { name: "saved"; me: Me };

export function App() {
  const [view, setView] = useState<View>({ name: "loading" });

  const enter = useCallback(async (session: Session) => {
    if (session.mustChangePassword) return setView({ name: "changePassword" });
    setView({ name: "loading" });
    const me = await getMe();
    // 학교 코드가 다시 발급됐으면 새 코드로 바꿔 둔다.
    schoolCode.save(me.school.code);
    saved.saveMe(me);
    setView({ name: "home", me });
  }, []);

  const fail = useCallback((reason: unknown) => {
    const message = messageOf(reason);
    if (isSessionExpired(reason)) {
      saved.clear();
      // 트레이에만 있으면 알림이 멈춘 것을 알 수 없다.
      notify({
        title: "로그아웃됐어요",
        body: "알림을 계속 받으려면 다시 로그인해 주세요.",
        onlyHidden: true,
      });
      return setView({ name: "login", notice: message });
    }
    const me = (reason as ApiError).kind === "network" ? saved.loadMe() : undefined;
    setView(me ? { name: "saved", me } : { name: "offline", message });
  }, []);

  /** 저장된 로그인을 이어 간다. 연결이 끊겨 있으면 로그인을 지우지 않고 다시 시도하게 한다. */
  const resume = useCallback(async () => {
    try {
      const session = await restore();
      if (session) return await enter(session);
      saved.clear();
      setView({ name: "login" });
    } catch (reason) {
      fail(reason);
    }
  }, [enter, fail]);
  const start = useCallback(() => {
    setView({ name: "loading" });
    return resume();
  }, [resume]);

  useEffect(() => {
    start();
  }, [start]);

  const leave = async () => {
    setView({ name: "loading" });
    saved.clear();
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
            <Teacher onLogout={leave} />
          )}
        </SessionProvider>
      );
    case "saved":
      return (
        <SessionProvider key="saved" me={view.me} reconnect={resume} onExpired={fail}>
          <Teacher onLogout={leave} />
        </SessionProvider>
      );
  }
}
