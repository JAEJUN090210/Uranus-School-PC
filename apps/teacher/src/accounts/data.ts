import { useQuery } from "@tanstack/react-query";
import { request } from "../api";
import type { Teacher } from "../masterData/data";

export interface Account {
  id: string;
  role: "TEACHER" | "SCHOOL_ADMIN";
  loginId: string;
  name: string;
  active: boolean;
  /** 임시 비밀번호를 아직 바꾸지 않았다. */
  mustChangePassword: boolean;
  /** 비밀번호를 여러 번 틀려서 잠시 로그인할 수 없다. */
  locked: boolean;
}

/** 임시 비밀번호는 발급할 때 한 번만 받는다. */
export interface Issued {
  account: Account;
  temporaryPassword: string;
}

const PATH = "/admin/accounts";

export const useAccounts = () =>
  useQuery({ queryKey: [PATH], queryFn: () => request<Account[]>("GET", PATH) });

export const issue = (teacherId: string, loginId: string) =>
  request<Issued>("POST", PATH, { teacherId, loginId });

export const resetPassword = (account: Account) =>
  request<Issued>("POST", `${PATH}/${account.id}/password-reset`);

export const setActive = (account: Account, active: boolean) =>
  request<Account>("PUT", `${PATH}/${account.id}/active`, { active });

export interface Row {
  teacher: Teacher;
  account: Account | undefined;
}

export const rowsOf = (teachers: Teacher[], accounts: Account[]): Row[] =>
  teachers.map((teacher) => ({
    teacher,
    account: accounts.find((account) => account.id === teacher.accountId),
  }));

export type Status = "none" | "inactive" | "locked" | "waiting" | "active";

export function statusOf(account: Account | undefined): Status {
  if (!account) return "none";
  if (!account.active) return "inactive";
  if (account.locked) return "locked";
  return account.mustChangePassword ? "waiting" : "active";
}

const LOGIN_ID = /^[A-Za-z0-9._-]{4,30}$/;

export const loginIdError = (loginId: string) =>
  LOGIN_ID.test(loginId) ? undefined : "영문, 숫자, 점, 밑줄, 하이픈으로 4~30자까지 쓸 수 있어요.";
