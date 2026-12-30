import type { ApiError } from "./api";

const MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: "학교 코드, 아이디, 비밀번호를 다시 확인해 주세요.",
  ACCOUNT_LOCKED:
    "여러 번 틀려서 30분 동안 로그인할 수 없어요. 급하면 학교 관리자에게 비밀번호 초기화를 요청해 주세요.",
  CURRENT_PASSWORD_MISMATCH: "지금 비밀번호가 맞지 않아요.",
  PASSWORD_POLICY: "영문, 숫자, 특수문자를 모두 넣어 8자 이상으로 정해 주세요.",
  PASSWORD_TOO_LONG: "비밀번호가 너무 길어요.",
  PASSWORD_UNCHANGED: "지금 비밀번호와 다른 비밀번호로 정해 주세요.",
};

/** 오류를 사용자가 다음에 할 일을 알 수 있는 문장으로 바꾼다. */
export function messageOf(error: unknown): string {
  const { kind, ...rest } = error as ApiError;
  switch (kind) {
    case "network":
      return "서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.";
    case "sessionExpired":
      return "로그인한 지 오래되어 로그아웃됐어요. 다시 로그인해 주세요.";
    case "api": {
      const { code, message } = rest as { code: string; message: string };
      return MESSAGES[code] ?? (message || "잠시 후 다시 시도해 주세요.");
    }
    default:
      return "문제가 생겼어요. 잠시 후 다시 시도해 주세요.";
  }
}

export const isSessionExpired = (error: unknown) => (error as ApiError).kind === "sessionExpired";
