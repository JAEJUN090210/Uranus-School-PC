import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ConfirmDialog } from "./ConfirmDialog";

interface Guard {
  /** 저장하지 않은 내용이 있으면 먼저 물어본 뒤 실행한다. */
  leave: (action: () => void) => void;
  setDirty: (dirty: boolean) => void;
}

const GuardContext = createContext<Guard | null>(null);

export function useGuard(): Guard {
  const guard = useContext(GuardContext);
  if (!guard) throw new Error("UnsavedGuard 안에서만 쓸 수 있습니다.");
  return guard;
}

/** 화면을 옮기거나 창을 닫을 때 입력하던 내용이 사라지지 않게 한다. */
export function UnsavedGuard({ children }: { children: ReactNode }) {
  const dirty = useRef(false);
  const [waiting, setWaiting] = useState<{ action: () => void }>();

  const leave = useCallback((action: () => void) => {
    if (dirty.current) setWaiting({ action });
    else action();
  }, []);
  const guard = useMemo<Guard>(
    () => ({
      leave,
      setDirty: (value) => {
        dirty.current = value;
      },
    }),
    [leave],
  );

  useEffect(() => {
    const window = getCurrentWindow();
    const unlisten = window.onCloseRequested((event) => {
      if (!dirty.current) return;
      event.preventDefault();
      leave(() => window.destroy());
    });
    return () => {
      unlisten.then((stop) => stop());
    };
  }, [leave]);

  return (
    <GuardContext.Provider value={guard}>
      {children}
      {waiting && (
        <ConfirmDialog
          title="저장하지 않은 내용이 있어요"
          confirm="저장하지 않고 나가기"
          cancel="계속 입력하기"
          onCancel={() => setWaiting(undefined)}
          onConfirm={() => {
            dirty.current = false;
            setWaiting(undefined);
            waiting.action();
          }}
        >
          나가면 입력한 내용이 사라져요.
        </ConfirmDialog>
      )}
    </GuardContext.Provider>
  );
}
