ALTER TABLE "pages" ADD COLUMN "source_file_id" uuid;--> statement-breakpoint
ALTER TABLE "pages" ADD CONSTRAINT "pages_source_file_id_files_id_fk" FOREIGN KEY ("source_file_id") REFERENCES "public"."files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pages_source_file_idx" ON "pages" USING btree ("source_file_id");--> statement-breakpoint
-- Articles made before this column: Create wiki article links the upload to the new page, which is newer than the
-- upload. A file uploaded on a page is newer than the page, so it is not counted.
UPDATE "pages" SET "source_file_id" = "files"."id" FROM "files" WHERE "files"."page_id" = "pages"."id" AND "pages"."created_at" > "files"."created_at";
