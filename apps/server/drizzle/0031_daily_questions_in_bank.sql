ALTER TABLE "quiz_questions" ADD COLUMN "daily_question_id" uuid;--> statement-breakpoint
ALTER TABLE "quiz_questions" ADD CONSTRAINT "quiz_questions_daily_question_id_daily_questions_id_fk" FOREIGN KEY ("daily_question_id") REFERENCES "public"."daily_questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "quiz_questions_daily_idx" ON "quiz_questions" USING btree ("daily_question_id");--> statement-breakpoint
-- Daily questions asked before this join the bank too (those whose page still exists), unrated and not yet shown.
INSERT INTO "quiz_questions" ("user_id", "page_id", "node_id", "section", "question", "answer", "daily_question_id", "created_at")
SELECT d."user_id", d."page_id", d."node_id", d."topic", d."question", d."answer", d."id", d."created_at"
  FROM "daily_questions" d
 WHERE d."page_id" IS NOT NULL;
