CREATE TABLE "overview_summaries" (
	"course_id" uuid NOT NULL,
	"key" text NOT NULL,
	"gist" text NOT NULL,
	"points" jsonb NOT NULL,
	"fingerprint" text NOT NULL,
	"usage" jsonb,
	"created_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "overview_summaries_course_id_key_pk" PRIMARY KEY("course_id","key")
);
--> statement-breakpoint
ALTER TABLE "overview_summaries" ADD CONSTRAINT "overview_summaries_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "overview_summaries" ADD CONSTRAINT "overview_summaries_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;