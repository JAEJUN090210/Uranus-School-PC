import { ActionButton } from "@seed-design/react";
import { Entrance } from "@uranus/shared/components/Entrance";
import { FormField } from "@uranus/shared/components/FormField";
import { Notice } from "@uranus/shared/components/Notice";
import { useState } from "react";
import { login, type Session } from "../api";
import { messageOf } from "../messages";
import { schoolCode as savedCode } from "../schoolCode";

interface Props {
  /** 로그아웃된 이유처럼 화면을 열 때 보여줄 안내. */
  notice?: string;
  onLogin: (session: Session) => void;
}

export function Login({ notice, onLogin }: Props) {
  const [code, setCode] = useState(savedCode.load);
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(notice);
  // 비어 있는 칸은 로그인을 누른 뒤에만 알려준다.
  const [checked, setChecked] = useState(false);

  const missing = (value: string, message: string) =>
    checked && !value.trim() ? message : undefined;

  const submit = async () => {
    if (pending) return;
    setChecked(true);
    if (!code.trim() || !loginId.trim() || !password) return;
    setPending(true);
    setError(undefined);
    try {
      const session = await login(code.trim(), loginId.trim(), password);
      savedCode.save(code);
      onLogin(session);
    } catch (reason) {
      setPassword("");
      setChecked(false);
      setError(messageOf(reason));
      setPending(false);
    }
  };

  return (
    <Entrance
      title="선생님, 안녕하세요"
      description="학교에서 받은 정보로 로그인해 주세요."
      onSubmit={submit}
    >
      {error && <Notice tone="critical">{error}</Notice>}
      <FormField
        label="학교 코드"
        description="한 번 로그인하면 이 컴퓨터에 저장돼요."
        error={missing(code, "학교 코드를 입력해 주세요.")}
        value={code}
        onValueChange={(value) => setCode(value.toUpperCase())}
        autoComplete="off"
        spellCheck={false}
        maxLength={20}
        autoFocus={!code}
      />
      <FormField
        label="아이디"
        error={missing(loginId, "아이디를 입력해 주세요.")}
        value={loginId}
        onValueChange={setLoginId}
        autoComplete="username"
        spellCheck={false}
        maxLength={50}
        autoFocus={!!code}
      />
      <FormField
        label="비밀번호"
        error={missing(password, "비밀번호를 입력해 주세요.")}
        type="password"
        value={password}
        onValueChange={setPassword}
        autoComplete="current-password"
        maxLength={200}
      />
      <ActionButton type="submit" variant="brandSolid" size="large" loading={pending}>
        로그인
      </ActionButton>
      <p className="t4Regular muted">비밀번호를 잊었다면 학교 관리자에게 초기화를 요청해 주세요.</p>
    </Entrance>
  );
}
