ALTER TABLE "quiz_questions" ADD COLUMN "got_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "quiz_questions" ADD COLUMN "confirmed_at" timestamp;--> statement-breakpoint
-- Questions already marked "Got it" rested 14 days: they start at that step.
UPDATE "quiz_questions" SET "got_count" = 3, "confirmed_at" = "rated_at" WHERE "rating" = 'got';
