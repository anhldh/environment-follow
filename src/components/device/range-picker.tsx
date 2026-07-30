"use client";

import { Button } from "@/components/ui/button";
import { RANGE_PRESETS, type RangeId } from "@/lib/ranges";

export function RangePicker({
  value,
  onChange,
}: {
  value: RangeId;
  onChange: (next: RangeId) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label="Khoảng thời gian">
      {RANGE_PRESETS.map((preset) => (
        <Button
          key={preset.id}
          size="sm"
          variant={preset.id === value ? "secondary" : "ghost"}
          aria-pressed={preset.id === value}
          onClick={() => onChange(preset.id)}
        >
          {preset.label}
        </Button>
      ))}
    </div>
  );
}
