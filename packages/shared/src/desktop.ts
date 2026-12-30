import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

/** Rust 쪽 uranus-desktop의 명령. 실패해도 화면은 계속 쓸 수 있으므로 오류를 넘긴다. */
const send = (command: string, args?: Record<string, unknown>) => {
  invoke<void>(command, args).catch(() => {});
};

/** 알림을 받을 수 있는 동안에는 창을 닫아도 트레이에 남는다. */
export const setResident = (resident: boolean) => send("set_resident", { resident });

/** 저장하지 않은 내용이 있으면 끝내기 전에 onQuitRequested로 묻는다. */
export const setUnsaved = (unsaved: boolean) => send("set_unsaved", { unsaved });

export const quit = () => send("quit");

/** 운영체제 알림. 누르면 창이 열리고 target이 onNotificationOpened로 돌아온다. */
export const notify = (message: {
  title: string;
  body: string;
  target?: string;
  /** 창이 보이지 않을 때만 알린다. */
  onlyHidden?: boolean;
}) =>
  send("notify", {
    title: message.title,
    body: message.body,
    target: message.target ?? "",
    onlyHidden: message.onlyHidden ?? false,
  });

/** 컴퓨터를 켤 때 저절로 시작할지 확인하거나 바꾼다. */
export const autostart = (enabled?: boolean) => invoke<boolean>("autostart", { enabled });

/** 멈추는 함수를 돌려준다. */
const on = <T>(event: string, handle: (payload: T) => void) => {
  const listening = listen<T>(event, ({ payload }) => handle(payload));
  return () => {
    listening.then((stop) => stop());
  };
};

export const onQuitRequested = (handle: () => void) => on("quit-requested", handle);
export const onWindowHidden = (handle: () => void) => on("window-hidden", handle);
export const onNotificationOpened = (handle: (target: string) => void) =>
  on("notification-opened", handle);
