import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticateDevice } from "@/lib/api-key";
import { parseIngestPayload } from "@/lib/validation";
import { evaluateThresholds } from "@/lib/alerts";
import { evaluateAutomations } from "@/lib/automation";
import { notifyDueAlerts } from "@/lib/notify";
import { METRICS } from "@/lib/metrics";

/**
 * POST /api/ingest
 * Header: x-api-key: <api key cua device>
 * Body:   { recordedAt?, co2?, co2Temp?, co2Humidity?, mainTemp?, mainHumidity?, rssi? }
 *
 * Idempotent theo (deviceId, recordedAt): ESP32 retry cung moc thoi gian
 * se ghi de ban ghi cu thay vi tao ban trung.
 */
export async function POST(request: Request) {
  const device = await authenticateDevice(request);
  if (!device) {
    return NextResponse.json({ error: "API key khong hop le" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body khong phai JSON" }, { status: 400 });
  }

  const parsed = parseIngestPayload(body);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: "Không có giá trị nào dùng được", details: parsed.errors },
      { status: 422 },
    );
  }

  const { recordedAt, rssi, ...values } = parsed.data;
  const fields = { ...values, rssi };

  const reading = await prisma.reading.upsert({
    where: { deviceId_recordedAt: { deviceId: device.id, recordedAt } },
    create: { deviceId: device.id, recordedAt, ...fields },
    update: { ...fields, receivedAt: new Date() },
  });

  await prisma.device.update({
    where: { id: device.id },
    data: {
      lastSeenAt: new Date(),
      // Thiet bi da gui lai -> mo lai quyen bao cho lan mat ket noi tiep theo.
      offlineNotifiedAt: null,
    },
  });

  const alerts = await evaluateThresholds(device.id, values, recordedAt);

  // Hanh dong thong minh chi chay o day, khong chay trong cron: cron khong co
  // so lieu moi, ma dieu khien theo so lieu cu thi te hon la khong dieu khien.
  // He qua: thiet bi mat ket noi thi cong tac dong bang o trang thai hien tai
  // (canh bao Telegram "mat ket noi" van bao cho ban biet).
  const automations = await evaluateAutomations(device.id, values, recordedAt);

  // ESP32 gui moi phut nen buoc nay dong luon vai scheduler cho canh bao nguong:
  // khong can cron van gui duoc tin. sendTelegram khong throw va co timeout rieng,
  // nen Telegram sap cung khong lam hong phan ghi so lieu o tren.
  const notified = await notifyDueAlerts();

  if (parsed.rejected.length > 0) {
    console.warn(`[ingest] ${device.id} bo qua: ${parsed.rejected.join("; ")}`);
  }

  return NextResponse.json(
    {
      id: reading.id,
      recordedAt: reading.recordedAt,
      // Field bi bo vi khong kha di. Firmware nen log cai nay -- day la dau
      // hieu cam bien dang loi, du server van tra 201.
      rejected: parsed.rejected,
      alerts,
      notified,
      automations,
    },
    { status: 201 },
  );
}

/** Cho ESP32 kiem tra API key va dong ho truoc khi bat dau gui. */
export async function GET(request: Request) {
  const device = await authenticateDevice(request);
  if (!device) {
    return NextResponse.json({ error: "API key khong hop le" }, { status: 401 });
  }
  return NextResponse.json({
    deviceId: device.id,
    name: device.name,
    serverTime: new Date().toISOString(),
    acceptedMetrics: METRICS,
  });
}
