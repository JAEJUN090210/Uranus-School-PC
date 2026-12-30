/** Rust 쪽 uranus-client의 Error와 같은 모양이다. */
export type ApiError =
  | { kind: "network" | "sessionExpired" | "unexpectedResponse" | "invalidAddress" | "file" }
  | { kind: "api"; status: number; code: string; message: string; details: unknown };

/** 오류를 사용자가 다음에 할 일을 알 수 있는 문장으로 바꾼다. codes는 서버의 오류 코드별 문장이다. */
export function describeError(error: unknown, codes: Record<string, string>): string {
  const { kind, ...rest } = error as ApiError;
  switch (kind) {
    case "network":
      return "서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.";
    case "file":
      return "파일을 읽거나 저장할 수 없어요. 엑셀에서 파일을 닫은 뒤 다시 시도해 주세요.";
    case "sessionExpired":
      return "로그인한 지 오래되어 로그아웃됐어요. 다시 로그인해 주세요.";
    case "api": {
      const { code, message } = rest as { code: string; message: string };
      return codes[code] ?? (message || "잠시 후 다시 시도해 주세요.");
    }
    default:
      return "문제가 생겼어요. 잠시 후 다시 시도해 주세요.";
  }
}

export const isNetworkError = (error: unknown) => (error as ApiError | null)?.kind === "network";
