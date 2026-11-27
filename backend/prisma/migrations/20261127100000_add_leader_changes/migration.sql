-- CreateTable
CREATE TABLE "leader_changes" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "city" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "leader_changes_city_createdAt_idx" ON "leader_changes"("city", "createdAt");
