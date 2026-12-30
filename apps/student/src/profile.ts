import { readSaved, savedStore } from "@uranus/shared/saved";
import type { Choices } from "./choices";

/** 이 컴퓨터에 저장하는 전부. 이름이나 학번은 받지 않는다. */
export interface Profile {
  code: string;
  school: string;
  grade: number;
  number: number;
  choices: Choices;
}

const KEY = "student-profile";

/** 마지막으로 받은 시간표. 반을 바꾸면 지운다. */
export const weeks = savedStore("student-week:");

/** 마지막으로 받은 공지. 반을 바꾸면 지운다. */
export const notices = savedStore("student-notice:");

export const profileStore = {
  load: () => readSaved<Profile>(KEY),
  save: (profile: Profile) => localStorage.setItem(KEY, JSON.stringify(profile)),
};

export const className = ({ grade, number }: Pick<Profile, "grade" | "number">) =>
  `${grade}학년 ${number}반`;
