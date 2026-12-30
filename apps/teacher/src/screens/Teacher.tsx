import { ToastProvider } from "@uranus/shared/components/Toast";
import { useState } from "react";
import { Swaps } from "../changes/SwapList";
import { useAwaiting } from "../changes/swaps";
import { type MenuItem, Shell } from "../components/Shell";
import { UnsavedGuard } from "../components/UnsavedGuard";
import { useUnreadNotices } from "../notices/data";
import { Notices } from "../notices/Notices";
import { useSession } from "../session";
import { MyTimetable } from "../viewing/MyTimetable";
import { SchoolTimetable } from "../viewing/SchoolTimetable";

type Menu = "mine" | "school" | "swap" | "notice";

/** 교사 화면. 연결이 끊긴 채로 앱을 켰을 때는 관리자에게도 저장해 둔 시간표를 이 화면으로 보여준다. */
export function Teacher({ onLogout }: { onLogout: () => void }) {
  const { me, reconnect } = useSession();
  const admin = me.role === "SCHOOL_ADMIN";
  const awaiting = useAwaiting();
  const [menu, setMenu] = useState<Menu>(admin ? "school" : "mine");
  const unread = useUnreadNotices();
  const menus: MenuItem<Menu>[] = [
    ...(admin ? [] : [["mine", "내 시간표"] as [Menu, string]]),
    ["school", "학교 시간표"],
    // 연결이 끊긴 채로 켰을 때는 저장해 둔 시간표와 공지만 볼 수 있다.
    ...(reconnect ? [] : [["swap", "수업 교체", awaiting, "답할 요청"] as MenuItem<Menu>]),
    ["notice", "공지", unread, "읽지 않은 공지"],
  ];
  return (
    <ToastProvider>
      <UnsavedGuard>
        <Shell menus={menus} current={menu} onOpen={setMenu} onLogout={onLogout}>
          {menu === "mine" && <MyTimetable />}
          {menu === "school" && <SchoolTimetable />}
          {menu === "swap" && <Swaps />}
          {menu === "notice" && <Notices />}
        </Shell>
      </UnsavedGuard>
    </ToastProvider>
  );
}
