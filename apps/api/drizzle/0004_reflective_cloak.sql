CREATE TABLE "registration_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"attempt_id" uuid NOT NULL,
	"email" text NOT NULL,
	"code_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"failed_attempts" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "registration_codes_email_lowercase_check" CHECK ("registration_codes"."email" = lower("registration_codes"."email"))
);
--> statement-breakpoint
CREATE INDEX "registration_codes_attempt_id_created_at_idx" ON "registration_codes" USING btree ("attempt_id","created_at");--> statement-breakpoint
CREATE INDEX "registration_codes_created_at_idx" ON "registration_codes" USING btree ("created_at");