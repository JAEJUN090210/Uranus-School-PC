import { ToastProvider } from "@uranus/shared/components/Toast";
import { useState } from "react";
import { Accounts } from "../accounts/Accounts";
import { ApiKeys } from "../apiKeys/ApiKeyList";
import { usePendingKeys } from "../apiKeys/data";
import { Closures } from "../changes/Closures";
import { Makeups } from "../changes/Makeups";
import { Requests } from "../changes/RequestList";
import { useAwaiting } from "../changes/requests";
import { Substitutions } from "../changes/Substitutions";
import { type MenuItem, Shell } from "../components/Shell";
import { UnsavedGuard } from "../components/UnsavedGuard";
import { type Kind, MasterData } from "../masterData/MasterData";
import { TermProvider } from "../masterData/term";
import { NewsWatcher } from "../news/NewsWatcher";
import { useUnreadNotices } from "../notices/data";
import { Notices } from "../notices/Notices";
import { SchoolSettings } from "../settings/SchoolSettings";
import { GenerationNotice } from "../timetable/GenerationNotice";
import { Timetables } from "../timetable/Timetables";
import { useDirectory } from "../viewing/data";
import { MyTimetable } from "../viewing/MyTimetable";
import { SchoolTimetable } from "../viewing/SchoolTimetable";

type Menu =
  | "mine"
  | "school"
  | "substitution"
  | "makeup"
  | "closure"
  | "swap"
  | "notice"
  | "timetable"
  | "masterData"
  | "accounts"
  | "api"
  | "settings";

/** 학교 관리자 화면. 메뉴는 기능을 만들 때마다 추가한다. */
export function Admin({ onLogout }: { onLogout: () => void }) {
  const [menu, setMenu] = useState<Menu>("masterData");
  const [start, setStart] = useState<Kind>();
  // 편성 메뉴를 다시 누르면 시간표를 닫고 목록부터 보여준다.
  const [visit, setVisit] = useState(0);
  const directory = useDirectory().data;
  /** 알림을 눌러서 열 때 보여줄 주. */
  const [week, setWeek] = useState<string>();
  const open = (next: Menu, kind?: Kind, date?: string) => {
    setStart(kind);
    setWeek(date);
    setMenu(next);
    setVisit((count) => count + 1);
  };
  const awaiting = useAwaiting();
  const unread = useUnreadNotices();
  const pendingKeys = usePendingKeys();
  const menus: MenuItem<Menu>[] = [
    // 수업을 맡은 관리자는 교사 자료와 연결되어 있다.
    ...(directory?.teacherId ? [["mine", "내 시간표"] as [Menu, string]] : []),
    ["school", "학교 시간표"],
    ["substitution", "대강"],
    ["makeup", "보강"],
    ["closure", "수업 삭제"],
    ["swap", "교체·신청", awaiting, "답할 요청"],
    ["notice", "공지", unread, "읽지 않은 공지"],
    ["timetable", "시간표 편성"],
    ["masterData", "기초 자료"],
    ["accounts", "교사 계정"],
    ["api", "API 승인", pendingKeys, "승인할 신청"],
    ["settings", "학교 설정"],
  ];
  return (
    <ToastProvider>
      <UnsavedGuard>
        <TermProvider>
          <GenerationNotice />
          <NewsWatcher
            teacherId={directory?.teacherId}
            onOpen={({ date, swap }) => {
              if (swap && !(date && directory?.teacherId)) return open("swap");
              open(directory?.teacherId ? "mine" : "school", undefined, date);
            }}
          />
          <Shell menus={menus} current={menu} onOpen={open} reopen="timetable" onLogout={onLogout}>
            {menu === "mine" && <MyTimetable key={visit} start={week} />}
            {menu === "school" && <SchoolTimetable key={visit} start={week} />}
            {menu === "substitution" && <Substitutions />}
            {menu === "makeup" && <Makeups />}
            {menu === "closure" && <Closures />}
            {menu === "swap" && <Requests />}
            {menu === "notice" && <Notices />}
            {menu === "masterData" && <MasterData start={start} />}
            {menu === "timetable" && (
              <Timetables key={visit} onFix={() => open("masterData", "check")} />
            )}
            {menu === "accounts" && <Accounts />}
            {menu === "api" && <ApiKeys />}
            {menu === "settings" && <SchoolSettings />}
          </Shell>
        </TermProvider>
      </UnsavedGuard>
    </ToastProvider>
  );
}
