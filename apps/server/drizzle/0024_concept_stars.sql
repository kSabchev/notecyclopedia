CREATE TABLE "concept_stars" (
	"user_id" text NOT NULL,
	"page_id" uuid NOT NULL,
	"node_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "concept_stars_user_id_page_id_node_id_pk" PRIMARY KEY("user_id","page_id","node_id")
);
--> statement-breakpoint
ALTER TABLE "concept_stars" ADD CONSTRAINT "concept_stars_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concept_stars" ADD CONSTRAINT "concept_stars_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;