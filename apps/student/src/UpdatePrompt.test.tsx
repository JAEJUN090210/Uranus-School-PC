import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { UpdatePrompt } from "@uranus/shared/components/UpdatePrompt";
import { checkUpdate, hasUnsaved, installUpdate } from "@uranus/shared/desktop";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

beforeEach(() => {
  vi.mocked(checkUpdate).mockReset().mockResolvedValue("0.2.0");
  vi.mocked(installUpdate).mockReset().mockResolvedValue();
  vi.mocked(hasUnsaved).mockReset().mockReturnValue(false);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const button = (name: string) => screen.findByRole("button", { name });

test("새 버전이 있으면 묻고 설치한다", async () => {
  vi.mocked(installUpdate).mockRejectedValueOnce("끊김");
  const user = userEvent.setup();
  render(<UpdatePrompt />);
  await user.click(await button("업데이트하기"));
  expect(await screen.findByText(/^업데이트하지 못했어요/)).toBeTruthy();
  await user.click(await button("업데이트하기"));
  expect(installUpdate).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(/^업데이트하지 못했어요/)).toBeNull();
});

test("새 버전이 없거나 확인하지 못하면 아무것도 묻지 않는다", async () => {
  vi.mocked(checkUpdate).mockResolvedValueOnce(null).mockRejectedValueOnce("끊김");
  render(<UpdatePrompt />);
  render(<UpdatePrompt />);
  await waitFor(() => expect(checkUpdate).toHaveBeenCalledTimes(2));
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("나중에 하기로 하면 더 새로운 버전이 나올 때까지 묻지 않는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  render(<UpdatePrompt />);
  await user.click(await button("나중에"));
  await vi.advanceTimersByTimeAsync(6 * 60 * 60 * 1000);
  expect(checkUpdate).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("alertdialog")).toBeNull();
  vi.mocked(checkUpdate).mockResolvedValue("0.3.0");
  await vi.advanceTimersByTimeAsync(6 * 60 * 60 * 1000);
  expect(await button("업데이트하기")).toBeTruthy();
});

test("저장하지 않은 내용이 있으면 사라진다고 알려준다", async () => {
  vi.mocked(hasUnsaved).mockReturnValue(true);
  render(<UpdatePrompt />);
  expect(await button("저장하지 않고 업데이트하기")).toBeTruthy();
  expect(screen.getByText("저장하지 않은 내용은 사라져요.")).toBeTruthy();
});
