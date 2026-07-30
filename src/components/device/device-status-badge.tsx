import { Badge } from "@/components/ui/badge";
import { formatAge } from "@/lib/format";

export function DeviceStatusBadge({
  online,
  secondsSinceLastSeen,
}: {
  online: boolean;
  secondsSinceLastSeen: number | null;
}) {
  return (
    <Badge variant={online ? "secondary" : "outline"} className="gap-1.5">
      <span
        aria-hidden
        className={
          online
            ? "size-1.5 rounded-full bg-success"
            : "size-1.5 rounded-full bg-muted-foreground"
        }
      />
      {online ? "Đang kết nối" : `Mất kết nối · ${formatAge(secondsSinceLastSeen)}`}
    </Badge>
  );
}
