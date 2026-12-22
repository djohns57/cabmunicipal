-- Motions and votes heard in meeting transcripts (AI-read, verbatim quotes).
CREATE TABLE "TranscriptMotion" (
    "id" TEXT NOT NULL,
    "transcriptId" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "agendaItemId" TEXT,
    "seq" INTEGER NOT NULL,
    "startSec" INTEGER NOT NULL,
    "motionText" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "resultText" TEXT,
    "voteText" TEXT,
    "aiModel" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TranscriptMotion_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TranscriptMotion_transcriptId_promptVersion_seq_key" ON "TranscriptMotion"("transcriptId", "promptVersion", "seq");
CREATE INDEX "TranscriptMotion_meetingId_idx" ON "TranscriptMotion"("meetingId");
ALTER TABLE "TranscriptMotion" ADD CONSTRAINT "TranscriptMotion_transcriptId_fkey" FOREIGN KEY ("transcriptId") REFERENCES "Transcript"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TranscriptMotion" ADD CONSTRAINT "TranscriptMotion_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TranscriptMotion" ADD CONSTRAINT "TranscriptMotion_agendaItemId_fkey" FOREIGN KEY ("agendaItemId") REFERENCES "AgendaItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
