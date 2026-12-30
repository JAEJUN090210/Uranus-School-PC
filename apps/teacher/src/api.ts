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
  | { kind: "network" | "sessionExpired" | "unexpectedResponse" | "invalidAddress" }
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
