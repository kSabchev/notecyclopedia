ALTER TABLE "past_exam_problems" ADD COLUMN "question" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "past_exam_problems" ADD COLUMN "answer" text DEFAULT '' NOT NULL;