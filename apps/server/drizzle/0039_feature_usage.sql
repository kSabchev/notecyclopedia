CREATE TABLE "feature_usage" (
	"day" text NOT NULL,
	"feature" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "feature_usage_day_feature_pk" PRIMARY KEY("day","feature")
);
