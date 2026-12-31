import { useQuery } from "@tanstack/react-query";
import { request } from "../api";
import { useSession } from "../session";

/** 학교 관리자가 승인하는 조회. 순서대로 보여준다. */
export const PERMISSIONS = {
  TIMETABLES: ["교사·교실 시간표", "교사와 교실의 주간 시간표 (교사 이름 포함)"],
  MASTER_DATA: ["기초 자료", "학기, 일과, 학급, 과목, 교실, 교사, 수업"],
  CHANGES: ["바뀐 수업", "대강, 보강, 교체, 수업 삭제"],
  CHANGE_REASONS: ["바뀐 수업의 사유", "대강, 보강, 교체, 수업 삭제의 이유"],
  SETTINGS: ["학교 설정", "교사 이름 공개와 교체 승인 방식"],
  DRAFTS: ["공개 전 시간표", "초안을 포함한 모든 시간표"],
} as const;

export type Permission = keyof typeof PERMISSIONS;

export const permissionName = (permission: Permission) => PERMISSIONS[permission][0];

interface Stop {
  at: string;
  reason: string | null;
}

/** 외부 프로그램이 우리 학교의 자료를 조회할 때 쓰는 키. */
export interface ApiKey {
  id: string;
  name: string;
  developer: { id: string; githubLogin: string; name: string };
  /** 승인한 조회. */
  permissions: Permission[];
  /** 가장 최근의 신청. */
  request: {
    id: string;
    permissions: Permission[];
    purpose: string;
    status: "PENDING" | "APPROVED" | "REJECTED";
    /** 거절한 이유. */
    reason: string | null;
    createdAt: string;
  } | null;
  calls: { today: number; recent: number };
  /** 학교 관리자가 중지하지 않았으면 null이다. */
  schoolStop: Stop | null;
  /** 서비스 운영자가 중지하지 않았으면 null이다. */
  operatorStop: Stop | null;
}

const KEYS = "/admin/api-keys";

/** 조회를 신청한 적이 있는 키. 새 신청이 왔는지 창으로 돌아올 때와 5분마다 확인한다. */
export function useApiKeys() {
  const { me, reconnect } = useSession();
  return useQuery({
    queryKey: [KEYS],
    queryFn: () => request<ApiKey[]>("GET", KEYS),
    enabled: me.role === "SCHOOL_ADMIN" && reconnect === undefined,
    refetchInterval: 5 * 60 * 1000,
    refetchOnWindowFocus: "always",
  });
}

export const isPending = (key: ApiKey) => key.request?.status === "PENDING";

/** 승인을 기다리는 신청의 수. */
export const usePendingKeys = () => (useApiKeys().data ?? []).filter(isPending).length;

export const approve = (requestId: string) =>
  request<ApiKey>("POST", `/admin/api-key-requests/${requestId}/approval`);

export const reject = (requestId: string, reason: string) =>
  request<ApiKey>("POST", `/admin/api-key-requests/${requestId}/rejection`, { reason });

export const stop = (keyId: string, reason: string) =>
  request<ApiKey>("POST", `${KEYS}/${keyId}/stop`, { reason });

export const resume = (keyId: string) => request<ApiKey>("DELETE", `${KEYS}/${keyId}/stop`);

/** 서울의 날짜. */
export const dayOf = (time: string) =>
  new Date(time).toLocaleDateString("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
