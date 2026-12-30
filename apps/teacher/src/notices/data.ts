import type { Notice, Target } from "@uranus/shared/notices";
import { useReadNotices } from "@uranus/shared/notices";
import { useMe } from "../session";
import { useSaved } from "../viewing/data";

/** 이번 학기의 모든 공지. 연결이 끊겨도 마지막으로 받은 것을 보여준다. */
export const useNotices = () => useSaved<Notice[]>("/teacher/notices");

export const useMyReadNotices = (notices: Notice[] | undefined) =>
  useReadNotices(`notices-read:${useMe().id}`, notices);

/** 읽지 않은 공지의 수. */
export const useUnreadNotices = () => useMyReadNotices(useNotices().data).unread;

export const isWholeGrade = (targets: Target[], grade: number) =>
  targets.some((target) => target.grade === grade && target.number === null);

/** 학년 전체를 골랐다가 한 반을 빼면 나머지 반을 고른 것으로 바꾼다. */
export function toggleClass(targets: Target[], members: Target[], picked: Target): Target[] {
  const others = targets.filter((target) => target.grade !== picked.grade);
  const current = isWholeGrade(targets, picked.grade)
    ? members
    : targets.filter((target) => target.grade === picked.grade);
  const has = current.some((target) => target.number === picked.number);
  return [
    ...others,
    ...(has ? current.filter((target) => target.number !== picked.number) : [...current, picked]),
  ];
}

export const toggleGrade = (targets: Target[], grade: number): Target[] => [
  ...targets.filter((target) => target.grade !== grade),
  ...(isWholeGrade(targets, grade) ? [] : [{ grade, number: null }]),
];
