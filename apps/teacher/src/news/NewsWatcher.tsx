import { AutostartPrompt } from "@uranus/shared/components/NewsSettings";
import { type News, type NewsTarget, useNews } from "@uranus/shared/news";
import { request } from "../api";
import { useGuard } from "../components/UnsavedGuard";
import { useSession } from "../session";

/** 로그인한 동안 나에게 온 소식을 알린다. 알림을 누르면 저장하지 않은 내용이 있는지 먼저 묻는다. */
export function NewsWatcher(props: {
  teacherId: string | null | undefined;
  onOpen: (target: NewsTarget) => void;
}) {
  const { me, reconnect } = useSession();
  const { leave } = useGuard();
  useNews({
    name: me.id,
    fetch: () => request<News[]>("GET", "/teacher/news"),
    enabled: reconnect === undefined && props.teacherId !== undefined,
    teacherId: props.teacherId,
    onOpen: (target) => leave(() => props.onOpen(target)),
  });
  return <AutostartPrompt />;
}
