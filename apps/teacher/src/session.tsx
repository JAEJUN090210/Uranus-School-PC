import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useState } from "react";
import type { Me } from "./api";
import { isSessionExpired } from "./messages";

interface SessionInfo {
  me: Me;
  /** 연결이 끊긴 채로 앱을 켜서 저장해 둔 내용만 보여준다. 다시 연결할 때 부를 함수가 들어 있다. */
  reconnect: (() => Promise<void>) | undefined;
}

const SessionContext = createContext<SessionInfo | null>(null);

export function useSession(): SessionInfo {
  const session = useContext(SessionContext);
  if (!session) throw new Error("로그인한 화면에서만 쓸 수 있습니다.");
  return session;
}

export const useMe = (): Me => useSession().me;

/** 로그인한 동안만 서버에서 받은 자료를 보관한다. 로그아웃하면 함께 사라진다. */
export function SessionProvider(props: {
  me: Me;
  reconnect?: () => Promise<void>;
  onExpired: (reason: unknown) => void;
  children: ReactNode;
}) {
  const [client] = useState(() => {
    const onError = (error: unknown) => {
      if (isSessionExpired(error)) props.onExpired(error);
    };
    return new QueryClient({
      queryCache: new QueryCache({ onError }),
      mutationCache: new MutationCache({ onError }),
      defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
    });
  });
  return (
    <SessionContext.Provider value={{ me: props.me, reconnect: props.reconnect }}>
      <QueryClientProvider client={client}>{props.children}</QueryClientProvider>
    </SessionContext.Provider>
  );
}
