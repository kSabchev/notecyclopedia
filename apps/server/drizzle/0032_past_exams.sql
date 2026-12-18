CREATE TABLE "past_exam_calculators" (
	"problem_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"calculator_id" uuid NOT NULL,
	CONSTRAINT "past_exam_calculators_problem_id_user_id_pk" PRIMARY KEY("problem_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "past_exam_problems" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"exam_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"label" text NOT NULL,
	"lecture_number" integer,
	"page_id" uuid
);
--> statement-breakpoint
CREATE TABLE "past_exams" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid NOT NULL,
	"title" text NOT NULL,
	"taken_on" text,
	"file_id" uuid,
	"created_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "past_exam_calculators" ADD CONSTRAINT "past_exam_calculators_problem_id_past_exam_problems_id_fk" FOREIGN KEY ("problem_id") REFERENCES "public"."past_exam_problems"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "past_exam_calculators" ADD CONSTRAINT "past_exam_calculators_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "past_exam_calculators" ADD CONSTRAINT "past_exam_calculators_calculator_id_calculators_id_fk" FOREIGN KEY ("calculator_id") REFERENCES "public"."calculators"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "past_exam_problems" ADD CONSTRAINT "past_exam_problems_exam_id_past_exams_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."past_exams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "past_exam_problems" ADD CONSTRAINT "past_exam_problems_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "past_exams" ADD CONSTRAINT "past_exams_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "past_exams" ADD CONSTRAINT "past_exams_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "past_exams" ADD CONSTRAINT "past_exams_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "past_exam_problems_exam_idx" ON "past_exam_problems" USING btree ("exam_id");--> statement-breakpoint
CREATE INDEX "past_exams_course_idx" ON "past_exams" USING btree ("course_id");