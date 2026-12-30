const KEY = "schoolCode";

/** 다음에 로그인할 때 다시 입력하지 않도록 학교 코드를 이 컴퓨터에 저장한다. */
export const schoolCode = {
  load: () => localStorage.getItem(KEY) ?? "",
  save: (code: string) => localStorage.setItem(KEY, code.trim().toUpperCase()),
};
