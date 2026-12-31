import { Checkbox, Chip } from "@seed-design/react";
import type { Target } from "@uranus/shared/notices";
import fields from "../masterData/LessonFields.module.css";
import { isWholeGrade, toggleClass, toggleGrade } from "../notices/data";
import { useDirectory } from "../viewing/data";

/** 학년 전체나 반을 여러 개 고른다. */
export function TargetChips(props: {
  value: Target[];
  onValueChange: (targets: Target[]) => void;
}) {
  const { value, onValueChange } = props;
  const classes = useDirectory().data?.classes ?? [];
  const grades = [...new Set(classes.map((item) => item.grade))];
  return grades.map((grade) => {
    const members = classes.filter((item) => item.grade === grade);
    const whole = isWholeGrade(value, grade);
    return (
      <div key={grade} className={fields.chips}>
        <Chip.Toggle
          size="small"
          variant="solid"
          checked={whole}
          onCheckedChange={() => onValueChange(toggleGrade(value, grade))}
        >
          <Checkbox.HiddenInput />
          <Chip.Label>{grade}학년 전체</Chip.Label>
        </Chip.Toggle>
        {members.map((item) => (
          <Chip.Toggle
            key={item.number}
            size="small"
            variant="outlineStrong"
            checked={
              whole ||
              value.some((target) => target.grade === grade && target.number === item.number)
            }
            onCheckedChange={() => onValueChange(toggleClass(value, members, item))}
          >
            <Checkbox.HiddenInput />
            <Chip.Label>
              {grade}-{item.number}
            </Chip.Label>
          </Chip.Toggle>
        ))}
      </div>
    );
  });
}
