import { readSaved, savedStore } from "@uranus/shared/saved";
import type { Me } from "../api";

const store = savedStore("viewing:");
const ME = "viewing-me";

/** 마지막으로 받은 시간표를 계정마다 저장한다. 다른 사람이 보지 못하게 로그아웃하면 모두 지운다. */
export const saved = {
  load: <T>(accountId: string, path: string) => store.load<T>(`${accountId}:${path}`),
  save: (accountId: string, path: string, data: unknown) =>
    store.save(`${accountId}:${path}`, data),

  saveMe: (me: Me) => localStorage.setItem(ME, JSON.stringify(me)),

  /** 저장해 둔 시간표가 있는 사람. 연결 없이 앱을 켰을 때 쓴다. */
  loadMe: () => {
    const me = readSaved<Me>(ME);
    return me && store.has(`${me.id}:`) ? me : undefined;
  },

  clear: () => {
    store.clear();
    localStorage.removeItem(ME);
  },
};
