import { type ApiError, describeError } from "@uranus/shared/errors";

const MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: "학교 코드, 아이디, 비밀번호를 다시 확인해 주세요.",
  ACCOUNT_LOCKED:
    "여러 번 틀려서 30분 동안 로그인할 수 없어요. 급하면 학교 관리자에게 비밀번호 초기화를 요청해 주세요.",
  CURRENT_PASSWORD_MISMATCH: "지금 비밀번호가 맞지 않아요.",
  PASSWORD_POLICY: "영문, 숫자, 특수문자를 모두 넣어 8자 이상으로 정해 주세요.",
  PASSWORD_TOO_LONG: "비밀번호가 너무 길어요.",
  DUPLICATE: "같은 이름으로 이미 등록되어 있어요.",
  TERM_OVERLAP: "다른 학기와 기간이 겹쳐요. 날짜를 확인해 주세요.",
  EXCEL_INVALID: "고칠 내용이 있어서 아무것도 저장하지 않았어요.",
  GENERATION_IN_PROGRESS: "이미 편성하고 있는 시간표가 있어요. 끝난 뒤에 다시 시도해 주세요.",
  NOT_SCHEDULABLE: "기초 자료에 고칠 곳이 있어서 편성할 수 없어요.",
  NOT_PUBLISHABLE: "꼭 고칠 곳이 남아 있어서 공개할 수 없어요.",
  TIMETABLE_PUBLISHED: "공개한 시간표는 바꾸거나 삭제할 수 없어요.",
  LOGIN_ID_TAKEN: "이미 쓰고 있는 아이디예요. 다른 아이디로 정해 주세요.",
  ACCOUNT_ALREADY_LINKED: "이미 계정이 있는 교사예요. 목록을 다시 확인해 주세요.",
  IN_USE: "다른 곳에서 쓰고 있어서 삭제할 수 없어요.",
  REFERENCE_CONFLICT: "연결된 자료가 그사이 바뀌었어요. 화면을 새로 연 뒤 다시 시도해 주세요.",
  NOT_FOUND: "그사이 삭제된 자료예요. 목록을 다시 확인해 주세요.",
  FORBIDDEN: "학교 관리자만 할 수 있어요.",
  CHANGES_WILL_BE_CANCELLED: "시간표를 바꾸면 취소되는 대강, 교체, 보강이 있어요.",
  CLASS_BUSY: "같은 시간에 수업이 있는 반이에요. 그 수업을 먼저 삭제해 주세요.",
  ROOM_BUSY: "같은 시간에 다른 수업이 쓰는 교실이에요. 다른 교실을 골라 주세요.",
  ALREADY_SUBSTITUTED: "이미 대강을 배정한 수업이에요.",
  NOT_SWAPPABLE: "그사이 시간표가 바뀌어서 교체할 수 없어요. 다시 확인해 주세요.",
  SWAP_CLOSED: "이미 처리됐거나 기한이 지난 요청이에요.",
  REQUEST_CLOSED: "이미 처리됐거나 기한이 지난 요청이에요.",
  REQUEST_IN_PROGRESS: "이미 신청하고 답을 기다리는 수업이에요.",
  NO_ACCOUNT: "로그인 계정이 없는 선생님이에요. 다른 선생님을 골라 주세요.",
  PIN_LIMIT: "공지는 3개까지 고정할 수 있어요. 다른 공지의 고정을 먼저 풀어 주세요.",
  NO_TERM: "학기를 먼저 추가해야 공지를 쓸 수 있어요.",
  LESSON_STARTED: "이미 시작한 수업이라 바꿀 수 없어요.",
  TEACHER_BUSY: "같은 시간에 다른 수업이 있는 교사예요. 다른 교사를 골라 주세요.",
  TEACHER_UNAVAILABLE: "그 시간에 수업할 수 없는 교사예요. 다른 교사를 골라 주세요.",
  PASSWORD_UNCHANGED: "지금 비밀번호와 다른 비밀번호로 정해 주세요.",
};

export const messageOf = (error: unknown) => describeError(error, MESSAGES);

/** 서버가 알려준 입력 칸별 오류. */
export function fieldErrorsOf(error: unknown): Record<string, string> {
  const details = (error as { details?: { fields?: Record<string, string> } } | null)?.details;
  return details?.fields ?? {};
}

/** 삭제하려는 자료를 쓰고 있는 곳. */
export function usagesOf(error: unknown): string[] {
  const details = (error as { details?: { usages?: string[] } } | null)?.details;
  return details?.usages ?? [];
}

export const isSessionExpired = (error: unknown) => (error as ApiError).kind === "sessionExpired";
