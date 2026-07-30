-- AlterTable
ALTER TABLE "Alert" ADD COLUMN "notifiedAt" DATETIME;

-- AlterTable
ALTER TABLE "Device" ADD COLUMN "offlineNotifiedAt" DATETIME;
