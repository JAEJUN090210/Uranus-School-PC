import { AutostartPrompt } from "@uranus/shared/components/NewsSettings";
import { type News, type NewsTarget, useNews } from "@uranus/shared/news";
import { isCodeRejected, request } from "./api";
import type { Profile } from "./profile";

/** 우리 반에 온 소식을 알린다. 서버에는 학교 코드와 반만 보낸다. */
export function NewsWatcher({
  profile,
  onOpen,
}: {
  profile: Profile;
  onOpen: (target: NewsTarget) => void;
}) {
  const path = `/news?grade=${profile.grade}&number=${profile.number}`;
  useNews({
    name: `${profile.school}|${profile.grade}-${profile.number}`,
    fetch: () => request<News[]>(profile.code, path),
    enabled: true,
    isFinal: isCodeRejected,
    onOpen,
  });
  return <AutostartPrompt />;
}
