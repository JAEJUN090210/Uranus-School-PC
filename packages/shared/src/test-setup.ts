import { vi } from "vitest";

// jsdom에는 크기 변화를 알려주는 기능이 없다. SEED 버튼이 누르는 효과를 계산할 때 쓴다.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// 창, 트레이, 알림은 실제 앱에서만 움직인다.
vi.mock("./desktop", () => ({
  setResident: vi.fn(),
  setUnsaved: vi.fn(),
  hasUnsaved: vi.fn(() => false),
  checkUpdate: vi.fn(async () => null),
  installUpdate: vi.fn(async () => {}),
  quit: vi.fn(),
  notify: vi.fn(),
  autostart: vi.fn(async () => undefined),
  onQuitRequested: vi.fn(() => () => {}),
  onWindowHidden: vi.fn(() => () => {}),
  onNotificationOpened: vi.fn(() => () => {}),
}));
