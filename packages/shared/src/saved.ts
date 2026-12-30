/**
 * 연결이 끊겨도 볼 수 있게 마지막으로 받은 자료를 이 컴퓨터에 저장한다.
 * 주마다 하나씩 쌓이므로 max개를 넘으면 오래된 것부터 지운다.
 */
export interface Entry<T> {
  /** 서버에서 받은 시각. */
  at: number;
  data: T;
}

/** 저장한 내용이 없거나 망가졌으면 undefined이다. */
export const readSaved = <T>(key: string): T | undefined => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? undefined;
  } catch {
    return undefined;
  }
};

export function savedStore(prefix: string, max = 40) {
  const keys = () => Object.keys(localStorage).filter((key) => key.startsWith(prefix));
  return {
    load: <T>(name: string) => readSaved<Entry<T>>(prefix + name),

    save: (name: string, data: unknown) => {
      try {
        localStorage.setItem(prefix + name, JSON.stringify({ at: Date.now(), data }));
        const old = keys()
          .map((key) => ({ key, at: readSaved<Entry<unknown>>(key)?.at ?? 0 }))
          .sort((a, b) => b.at - a.at)
          .slice(max);
        for (const { key } of old) localStorage.removeItem(key);
      } catch {
        // 저장 공간이 가득 차도 화면은 계속 쓸 수 있다.
      }
    },

    /** start로 시작하는 자료가 있는지. */
    has: (start: string) => keys().some((key) => key.startsWith(prefix + start)),

    clear: () => {
      for (const key of keys()) localStorage.removeItem(key);
    },
  };
}
