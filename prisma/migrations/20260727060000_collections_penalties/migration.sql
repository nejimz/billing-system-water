-- CreateEnum
CREATE TYPE "DisconnectEventType" AS ENUM ('DISCONNECT', 'RECONNECT');

-- AlterTable OrgSettings
ALTER TABLE "OrgSettings" ADD COLUMN     "penaltyEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "OrgSettings" ADD COLUMN     "penaltyRateBps" INTEGER NOT NULL DEFAULT 200;
ALTER TABLE "OrgSettings" ADD COLUMN     "penaltyFixedCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "OrgSettings" ADD COLUMN     "penaltyGraceDays" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "OrgSettings" ADD COLUMN     "disconnectDaysPastDue" INTEGER NOT NULL DEFAULT 60;
ALTER TABLE "OrgSettings" ADD COLUMN     "disconnectMinBalanceCents" INTEGER NOT NULL DEFAULT 0;

-- AlterTable Bill
ALTER TABLE "Bill" ADD COLUMN     "penaltyCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Bill" ADD COLUMN     "penaltyAppliedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "DisconnectEvent" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "type" "DisconnectEventType" NOT NULL,
    "reason" TEXT,
    "feeCents" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DisconnectEvent_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "DisconnectEvent" ADD CONSTRAINT "DisconnectEvent_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DisconnectEvent" ADD CONSTRAINT "DisconnectEvent_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
