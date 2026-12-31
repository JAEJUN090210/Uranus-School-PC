import { ToastProvider } from "@uranus/shared/components/Toast";
import { useState } from "react";
import { Requests } from "../changes/RequestList";
import { useAwaiting } from "../changes/requests";
import { type MenuItem, Shell } from "../components/Shell";
import { UnsavedGuard } from "../components/UnsavedGuard";
import { NewsWatcher } from "../news/NewsWatcher";
import { useUnreadNotices } from "../notices/data";
import { Notices } from "../notices/Notices";
import { useSession } from "../session";
import { useDirectory } from "../viewing/data";
import { MyTimetable } from "../viewing/MyTimetable";
import { SchoolTimetable } from "../viewing/SchoolTimetable";

type Menu = "mine" | "school" | "swap" | "notice";

/** 교사 화면. 연결이 끊긴 채로 앱을 켰을 때는 관리자에게도 저장해 둔 시간표를 이 화면으로 보여준다. */
export function Teacher({ onLogout }: { onLogout: () => void }) {
  const { me, reconnect } = useSession();
  const admin = me.role === "SCHOOL_ADMIN";
  const awaiting = useAwaiting();
  const [menu, setMenu] = useState<Menu>(admin ? "school" : "mine");
  /** 알림을 눌러서 열 때 보여줄 주. visit이 바뀌면 화면을 새로 연다. */
  const [start, setStart] = useState<{ week?: string; visit: number }>({ visit: 0 });
  const directory = useDirectory().data;
  const open = (next: Menu, week?: string) => {
    setMenu(next);
    setStart(({ visit }) => ({ week, visit: visit + 1 }));
  };
  const unread = useUnreadNotices();
  const menus: MenuItem<Menu>[] = [
    ...(admin ? [] : [["mine", "내 시간표"] as [Menu, string]]),
    ["school", "학교 시간표"],
    // 연결이 끊긴 채로 켰을 때는 저장해 둔 시간표와 공지만 볼 수 있다.
    ...(reconnect ? [] : [["swap", "교체·신청", awaiting, "답할 요청"] as MenuItem<Menu>]),
    ["notice", "공지", unread, "읽지 않은 공지"],
  ];
  return (
    <ToastProvider>
      <UnsavedGuard>
        <NewsWatcher
          teacherId={directory?.teacherId}
          onOpen={({ date, swap }) =>
            swap && !date ? open("swap") : open(admin ? "school" : "mine", date)
          }
        />
        <Shell menus={menus} current={menu} onOpen={open} onLogout={onLogout}>
          {menu === "mine" && <MyTimetable key={start.visit} start={start.week} />}
          {menu === "school" && <SchoolTimetable key={start.visit} start={start.week} />}
          {menu === "swap" && <Requests />}
          {menu === "notice" && <Notices />}
        </Shell>
      </UnsavedGuard>
    </ToastProvider>
  );
}
