"use client";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { METRIC_INFO } from "@/lib/metrics";
import { formatDateTime, formatDuration, formatMetric } from "@/lib/format";
import type { AlertDto } from "@/lib/api-types";

export function AlertTable({
  alerts,
  title = "Cảnh báo",
}: {
  alerts: AlertDto[];
  title?: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {alerts.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Chưa có cảnh báo nào.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Chỉ số</TableHead>
                <TableHead>Loại</TableHead>
                <TableHead className="text-right">Ngưỡng</TableHead>
                <TableHead className="text-right">Đỉnh</TableHead>
                <TableHead>Bắt đầu</TableHead>
                <TableHead>Kéo dài</TableHead>
                <TableHead>Trạng thái</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {alerts.map((alert) => {
                const info = METRIC_INFO[alert.metric];
                return (
                  <TableRow key={alert.id}>
                    <TableCell className="font-medium">{info.label}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {alert.kind === "ABOVE_MAX" ? "Vượt trần" : "Dưới sàn"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMetric(alert.metric, alert.limitValue)} {info.unit}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMetric(alert.metric, alert.peakValue)} {info.unit}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {formatDateTime(alert.startedAt)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {formatDuration(alert.startedAt, alert.resolvedAt)}
                    </TableCell>
                    <TableCell>
                      {alert.resolvedAt ? (
                        <Badge variant="outline">Đã hết</Badge>
                      ) : (
                        <Badge variant="destructive">Đang mở</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
