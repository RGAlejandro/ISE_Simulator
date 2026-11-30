-- CreateTable
CREATE TABLE "LearnerReport" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "level" "ExamLevel",
    "locale" TEXT NOT NULL,
    "evidence" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LearnerReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LearnerReport_userId_createdAt_idx" ON "LearnerReport"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "LearnerReport" ADD CONSTRAINT "LearnerReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
