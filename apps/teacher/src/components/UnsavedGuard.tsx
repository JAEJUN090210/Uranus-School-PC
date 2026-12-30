import { ConfirmDialog } from "@uranus/shared/components/ConfirmDialog";
import { onQuitRequested, quit, setUnsaved } from "@uranus/shared/desktop";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

interface Guard {
  /** 저장하지 않은 내용이 있으면 먼저 물어본 뒤 실행한다. */
  leave: (action: () => void) => void;
  /** id는 저장하지 않은 내용이 있는 화면을 구분한다. */
  mark: (id: string, dirty: boolean) => void;
}

const GuardContext = createContext<Guard | null>(null);

export function useGuard(): Guard {
  const guard = useContext(GuardContext);
  if (!guard) throw new Error("UnsavedGuard 안에서만 쓸 수 있습니다.");
  return guard;
}

/** 저장하지 않은 내용이 있는 동안 나가려 하면 묻게 한다. 화면이 사라지면 저절로 풀린다. */
export function useUnsaved(dirty: boolean) {
  const { mark } = useGuard();
  const id = useId();
  useEffect(() => {
    mark(id, dirty);
    return () => mark(id, false);
  }, [mark, id, dirty]);
}

/** 화면을 옮기거나 앱을 끝낼 때 입력하던 내용이 사라지지 않게 한다. */
export function UnsavedGuard({ children }: { children: ReactNode }) {
  const dirty = useRef(new Set<string>());
  const [waiting, setWaiting] = useState<{ action: () => void }>();

  const leave = useCallback((action: () => void) => {
    if (dirty.current.size > 0) setWaiting({ action });
    else action();
  }, []);
  const guard = useMemo<Guard>(
    () => ({
      leave,
      mark: (id, value) => {
        if (value) dirty.current.add(id);
        else dirty.current.delete(id);
        setUnsaved(dirty.current.size > 0);
      },
    }),
    [leave],
  );

  // 창을 닫으면 트레이에 숨을 뿐이라 입력하던 내용이 남는다. 앱을 끝낼 때만 묻는다.
  useEffect(() => onQuitRequested(() => leave(quit)), [leave]);
  useEffect(() => () => setUnsaved(false), []);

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
            dirty.current.clear();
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
