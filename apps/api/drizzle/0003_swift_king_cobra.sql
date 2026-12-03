CREATE TABLE "training_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"mode" text NOT NULL,
	"topic_ids" uuid[] NOT NULL,
	"known_count" integer NOT NULL,
	"unknown_count" integer NOT NULL,
	"for_review_count" integer NOT NULL,
	"skipped_count" integer NOT NULL,
	"finished_at" timestamp with time zone NOT NULL,
	CONSTRAINT "training_sessions_mode_check" CHECK ("training_sessions"."mode" in ('self_check', 'quiz'))
);
--> statement-breakpoint
ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "training_sessions_user_id_finished_at_idx" ON "training_sessions" USING btree ("user_id","finished_at");