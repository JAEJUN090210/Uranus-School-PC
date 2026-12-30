import { createContext, type ReactNode, useContext, useState } from "react";
import { useMe } from "../session";
import { pickTerm, type Term, useTerms } from "./data";

interface CurrentTerm {
  terms: ReturnType<typeof useTerms>;
  /** 학기가 없거나 아직 불러오지 못했으면 undefined이다. */
  term: Term | undefined;
  changeTerm: (id: string) => void;
}

const TermContext = createContext<CurrentTerm | null>(null);

/** 오늘 날짜를 학기 날짜와 비교할 수 있는 2027-03-02 형식으로 적는다. */
const today = () => new Date().toLocaleDateString("sv-SE");

/** 고른 학기를 모든 메뉴가 함께 쓰고, 다음에 앱을 켤 때도 이어서 보여준다. */
export function TermProvider({ children }: { children: ReactNode }) {
  const storageKey = `term:${useMe().school.id}`;
  const [lastTerm, setLastTerm] = useState(() => localStorage.getItem(storageKey));
  const terms = useTerms();
  const changeTerm = (id: string) => {
    localStorage.setItem(storageKey, id);
    setLastTerm(id);
  };
  return (
    <TermContext.Provider
      value={{ terms, term: pickTerm(terms.data ?? [], lastTerm, today()), changeTerm }}
    >
      {children}
    </TermContext.Provider>
  );
}

export function useCurrentTerm(): CurrentTerm {
  const current = useContext(TermContext);
  if (!current) throw new Error("TermProvider 안에서만 쓸 수 있습니다.");
  return current;
}
