import type { Me } from "../api";

/**
 * 연결이 끊겨도 볼 수 있게 마지막으로 받은 시간표를 이 컴퓨터에 저장한다.
 * 다른 사람이 보지 못하게 로그아웃하면 모두 지운다.
 */
const PREFIX = "viewing:";
const ME = "viewing-me";
/** 주마다 하나씩 쌓이므로 오래된 것부터 지운다. */
const MAX_ENTRIES = 40;

interface Entry<T> {
  /** 서버에서 받은 시각. */
  at: number;
  data: T;
}

const read = <T>(key: string): T | undefined => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? undefined;
  } catch {
    return undefined;
  }
};
const keys = () => Object.keys(localStorage).filter((key) => key.startsWith(PREFIX));

export const saved = {
  load: <T>(accountId: string, path: string) => read<Entry<T>>(`${PREFIX}${accountId}:${path}`),

  save: (accountId: string, path: string, data: unknown) => {
    try {
      localStorage.setItem(
        `${PREFIX}${accountId}:${path}`,
        JSON.stringify({ at: Date.now(), data }),
      );
      const old = keys()
        .map((key) => ({ key, at: read<Entry<unknown>>(key)?.at ?? 0 }))
        .sort((a, b) => b.at - a.at)
        .slice(MAX_ENTRIES);
      for (const { key } of old) localStorage.removeItem(key);
    } catch {
      // 저장 공간이 가득 차도 화면은 계속 쓸 수 있다.
    }
  },

  saveMe: (me: Me) => localStorage.setItem(ME, JSON.stringify(me)),

  /** 저장해 둔 시간표가 있는 사람. 연결 없이 앱을 켰을 때 쓴다. */
  loadMe: () => {
    const me = read<Me>(ME);
    return me && keys().some((key) => key.startsWith(`${PREFIX}${me.id}:`)) ? me : undefined;
  },

  clear: () => {
    for (const key of keys()) localStorage.removeItem(key);
    localStorage.removeItem(ME);
  },
};
