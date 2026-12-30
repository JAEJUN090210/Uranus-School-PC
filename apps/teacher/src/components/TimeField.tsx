import { TextField } from "@seed-design/react";

/** 24시간으로 적는 시각. */
export function TimeField(props: {
  label: string;
  value: string;
  invalid?: boolean;
  onValueChange: (value: string) => void;
}) {
  return (
    <TextField.Root
      size="medium"
      invalid={props.invalid}
      value={props.value}
      onValueChange={props.onValueChange}
    >
      <TextField.Input type="time" aria-label={props.label} />
    </TextField.Root>
  );
}
