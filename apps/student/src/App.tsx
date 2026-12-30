import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ToastProvider } from "@uranus/shared/components/Toast";
import { useState } from "react";
import type { School } from "./api";
import type { Choices, Group } from "./choices";
import { NewsWatcher } from "./NewsWatcher";
import { notices, type Profile, profileStore, weeks } from "./profile";
import { ChoiceStep } from "./screens/ChoiceStep";
import { ClassStep } from "./screens/ClassStep";
import { NoticesScreen } from "./screens/NoticesScreen";
import { SchoolStep } from "./screens/SchoolStep";
import { TimetableScreen } from "./screens/TimetableScreen";

type View =
  | { name: "school" }
  | { name: "class"; code: string; school: School }
  | { name: "choices"; profile: Profile; groups: Group[] }
  /** date가 있으면 그 주부터 보여준다. */
  | { name: "timetable"; date?: string }
  | { name: "notices"; id?: string };

/** 처음에는 학교 코드, 반, 이동수업을 차례로 정하고, 그다음부터는 바로 시간표를 보여준다. */
export function App() {
  const [profile, setProfile] = useState(profileStore.load);
  const [view, setView] = useState<View>(profile ? { name: "timetable" } : { name: "school" });
  const [queries] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );

  /** 알림을 눌러 이미 보던 화면을 열 때도 새로 연다. */
  const [visit, setVisit] = useState(0);

  const save = (next: Profile) => {
    profileStore.save(next);
    setProfile(next);
  };
  /** 정하던 것을 그만두고 보던 시간표로 돌아간다. 처음이면 돌아갈 곳이 없다. */
  const cancel = profile ? () => setView({ name: "timetable" }) : undefined;

  const enterCode = (code: string, school: School) => {
    const same =
      profile &&
      profile.school === school.name &&
      school.classes.some((item) => item.grade === profile.grade && item.number === profile.number);
    // 학교가 코드만 바꿨으면 반과 과목은 그대로 쓴다.
    if (same) {
      save({ ...profile, code });
      queries.clear();
      return setView({ name: "timetable" });
    }
    setView({ name: "class", code, school });
  };
  const pickClass = (next: Profile, groups: Group[]) => {
    weeks.clear();
    notices.clear();
    queries.clear();
    save(next);
    setView(groups.length > 0 ? { name: "choices", profile: next, groups } : { name: "timetable" });
  };
  const choose = (choices: Choices) => {
    if (profile) save({ ...profile, choices: { ...profile.choices, ...choices } });
    setView({ name: "timetable" });
  };

  return (
    <QueryClientProvider client={queries}>
      <ToastProvider>
        {profile && (
          <NewsWatcher
            profile={profile}
            onOpen={({ notice, date }) => {
              setVisit((count) => count + 1);
              setView(notice ? { name: "notices", id: notice } : { name: "timetable", date });
            }}
          />
        )}
        {view.name === "school" && (
          <SchoolStep initial={profile?.code ?? ""} onFound={enterCode} onCancel={cancel} />
        )}
        {view.name === "class" && (
          <ClassStep
            code={view.code}
            school={view.school}
            current={profile?.school === view.school.name ? profile : undefined}
            onPicked={pickClass}
            onBack={() => setView({ name: "school" })}
          />
        )}
        {view.name === "choices" && (
          <ChoiceStep
            groups={view.groups}
            choices={view.profile.choices}
            onDone={choose}
            onLater={() => setView({ name: "timetable" })}
          />
        )}
        {view.name === "timetable" && profile && (
          <TimetableScreen
            key={visit}
            profile={profile}
            start={view.date}
            onOpenNotices={() => setView({ name: "notices" })}
            onChangeSchool={() => setView({ name: "school" })}
            onChangeClass={(school) => setView({ name: "class", code: profile.code, school })}
            onChoose={(groups) => setView({ name: "choices", profile, groups })}
          />
        )}
        {view.name === "notices" && profile && (
          <NoticesScreen
            key={visit}
            profile={profile}
            start={view.id}
            onBack={() => setView({ name: "timetable" })}
          />
        )}
      </ToastProvider>
    </QueryClientProvider>
  );
}
