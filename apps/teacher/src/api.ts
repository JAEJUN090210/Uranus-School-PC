import { invoke } from "@tauri-apps/api/core";

export type Role = "SCHOOL_ADMIN" | "TEACHER";

export interface Session {
  mustChangePassword: boolean;
}

export interface Me {
  id: string;
  loginId: string;
  name: string;
  role: Role;
  school: { id: string; name: string; code: string };
}

/** Rust 쪽 uranus-client의 Error와 같은 모양이다. */
export type ApiError =
  | { kind: "network" | "sessionExpired" | "unexpectedResponse" | "invalidAddress" | "file" }
  | { kind: "api"; status: number; code: string; message: string; details: unknown };

export const login = (schoolCode: string, loginId: string, password: string) =>
  invoke<Session>("login", { schoolCode, loginId, password });

/** 저장된 로그인이 없거나 끝났으면 null이다. */
export const restore = () => invoke<Session | null>("restore");

export const changePassword = (currentPassword: string, newPassword: string) =>
  invoke<Session>("change_password", { currentPassword, newPassword });

export const logout = () => invoke<void>("logout");

export const getMe = () => request<Me>("GET", "/auth/me");

export function request<T>(
  method: "GET" | "POST" | "PUT" | "DELETE",
  path: string,
  body?: unknown,
) {
  return invoke<T>("request", { method, path, body });
}

/** 저장할 곳을 물어본 뒤 파일을 받는다. 취소하면 false이다. */
export const saveFile = (path: string, name: string) =>
  invoke<boolean>("save_file", { path, name });

/** 엑셀 파일을 골라 올린다. again이면 마지막에 고른 파일을 다시 올린다. 취소하면 null이다. */
export const uploadFile = <T>(path: string, again: boolean) =>
  invoke<T | null>("upload_file", { path, again });

/**
 * 엑셀 파일을 골라 올리고 결과 파일을 받아 둔다. 취소하면 false이다.
 * 결과는 비밀번호처럼 다시 받을 수 없는 내용이라 화면에 넘어오지 않는다. saveReceived로 저장한다.
 */
export const exchangeFile = (path: string, again: boolean) =>
  invoke<boolean>("exchange_file", { path, again });

/** 받아 둔 결과를 저장할 곳을 묻는다. 취소하면 false이고, 다시 저장할 수 있다. */
export const saveReceived = (name: string) => invoke<boolean>("save_received", { name });
