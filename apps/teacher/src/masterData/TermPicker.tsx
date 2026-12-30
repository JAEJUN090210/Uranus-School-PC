import { Picker } from "@uranus/shared/components/SelectField";
import { useGuard } from "../components/UnsavedGuard";
import { termName } from "./data";
import { useCurrentTerm } from "./term";

export function TermPicker() {
  const { terms, term, changeTerm } = useCurrentTerm();
  const { leave } = useGuard();
  if (!term || !terms.data) return null;
  return (
    <Picker
      size="medium"
      aria-label="학기 바꾸기"
      value={term.id}
      options={terms.data.map((item) => ({ value: item.id, label: termName(item) }))}
      onValueChange={(id) => leave(() => changeTerm(id))}
    />
  );
}
