-- CreateTable
CREATE TABLE "Automation" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "deviceId" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tuyaDeviceId" TEXT NOT NULL,
    "switchCode" TEXT NOT NULL DEFAULT 'switch_1',
    "onAbove" REAL NOT NULL,
    "offBelow" REAL NOT NULL,
    "sustainMs" INTEGER NOT NULL DEFAULT 300000,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "isOn" BOOLEAN,
    "lastCommandAt" DATETIME,
    "lastError" TEXT,
    "pendingOnSince" DATETIME,
    "pendingOffSince" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Automation_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "Device" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Automation_deviceId_idx" ON "Automation"("deviceId");
