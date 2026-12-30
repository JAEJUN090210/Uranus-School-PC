import { ToastProvider } from "@uranus/shared/components/Toast";
import { useState } from "react";
import { Shell } from "../components/Shell";
import { UnsavedGuard } from "../components/UnsavedGuard";
import { useMe } from "../session";
import { MyTimetable } from "../viewing/MyTimetable";
import { SchoolTimetable } from "../viewing/SchoolTimetable";

type Menu = "mine" | "school";

/** 교사 화면. 연결이 끊긴 채로 앱을 켰을 때는 관리자에게도 저장해 둔 시간표를 이 화면으로 보여준다. */
export function Teacher({ onLogout }: { onLogout: () => void }) {
  const admin = useMe().role === "SCHOOL_ADMIN";
  const [menu, setMenu] = useState<Menu>(admin ? "school" : "mine");
  const menus: [Menu, string][] = [
    ...(admin ? [] : [["mine", "내 시간표"] as [Menu, string]]),
    ["school", "학교 시간표"],
  ];
  return (
    <ToastProvider>
      <UnsavedGuard>
        <Shell menus={menus} current={menu} onOpen={setMenu} onLogout={onLogout}>
          {menu === "mine" ? <MyTimetable /> : <SchoolTimetable />}
        </Shell>
      </UnsavedGuard>
    </ToastProvider>
  );
}
