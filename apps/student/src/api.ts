import { invoke } from "@tauri-apps/api/core";
import { type ApiError, describeError } from "@uranus/shared/errors";

export interface School {
  name: string;
  classes: { grade: number; number: number }[];
}

/** 학교 코드로 조회한다. path는 /student 다음 부분이다. */
export const request = <T>(code: string, path: string) => invoke<T>("request", { code, path });

/** 글에 있는 주소를 브라우저로 연다. http와 https 주소만 열린다. */
export const openLink = (url: string) => {
  invoke<void>("open_link", { url }).catch(() => {});
};

const MESSAGES: Record<string, string> = {
  SCHOOL_CODE_NOT_FOUND: "없는 학교 코드예요. 선생님께 받은 코드를 다시 확인해 주세요.",
  TOO_MANY_ATTEMPTS: "학교 코드를 여러 번 틀려서 잠시 막혔어요. 5분 뒤에 다시 해 주세요.",
  NOT_FOUND: "이 반의 시간표가 없어요. 반을 다시 골라 주세요.",
};

export const messageOf = (error: unknown) => describeError(error, MESSAGES);

/** 학교가 코드를 바꿔서 저장해 둔 코드를 더 이상 쓸 수 없다. */
export const isCodeRejected = (error: unknown) =>
  (error as (ApiError & { code?: string }) | null)?.code === "SCHOOL_CODE_NOT_FOUND";
