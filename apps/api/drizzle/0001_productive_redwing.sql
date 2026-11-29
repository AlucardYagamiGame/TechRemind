ALTER TABLE "questions" DROP CONSTRAINT "questions_public_has_no_owner_check";--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "retired_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "topics" ADD COLUMN "retired_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_public_has_slug_and_topic_check" CHECK ("questions"."visibility" <> 'public' or ("questions"."slug" is not null and "questions"."topic_id" is not null));--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_email_lowercase_check" CHECK ("users"."email" = lower("users"."email"));