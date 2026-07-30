/*
  Warnings:

  - You are about to drop the `Measurement` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[apiKeyHash]` on the table `Device` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "Device" ADD COLUMN "lastSeenAt" DATETIME;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "Measurement";
PRAGMA foreign_keys=on;

-- CreateTable
CREATE TABLE "Reading" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "deviceId" TEXT NOT NULL,
    "co2" REAL,
    "co2Temp" REAL,
    "co2Humidity" REAL,
    "mainTemp" REAL,
    "mainHumidity" REAL,
    "rssi" INTEGER,
    "recordedAt" DATETIME NOT NULL,
    "receivedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Reading_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "Device" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Threshold" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "deviceId" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "min" REAL,
    "max" REAL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Threshold_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "Device" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Alert" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "deviceId" TEXT NOT NULL,
    "thresholdId" INTEGER NOT NULL,
    "metric" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "limitValue" REAL NOT NULL,
    "triggerValue" REAL NOT NULL,
    "peakValue" REAL NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" DATETIME,
    "resolvedValue" REAL,
    CONSTRAINT "Alert_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "Device" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Alert_thresholdId_fkey" FOREIGN KEY ("thresholdId") REFERENCES "Threshold" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Reading_deviceId_recordedAt_key" ON "Reading"("deviceId", "recordedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Threshold_deviceId_metric_key" ON "Threshold"("deviceId", "metric");

-- CreateIndex
CREATE INDEX "Alert_deviceId_startedAt_idx" ON "Alert"("deviceId", "startedAt");

-- CreateIndex
CREATE INDEX "Alert_deviceId_metric_resolvedAt_idx" ON "Alert"("deviceId", "metric", "resolvedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Device_apiKeyHash_key" ON "Device"("apiKeyHash");
