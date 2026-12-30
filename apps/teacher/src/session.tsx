import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useState } from "react";
import type { Me } from "./api";
import { isSessionExpired } from "./messages";

const MeContext = createContext<Me | null>(null);

export function useMe(): Me {
  const me = useContext(MeContext);
  if (!me) throw new Error("로그인한 화면에서만 쓸 수 있습니다.");
  return me;
}

/** 로그인한 동안만 서버에서 받은 자료를 보관한다. 로그아웃하면 함께 사라진다. */
export function SessionProvider(props: {
  me: Me;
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
    <MeContext.Provider value={props.me}>
      <QueryClientProvider client={client}>{props.children}</QueryClientProvider>
    </MeContext.Provider>
  );
}
