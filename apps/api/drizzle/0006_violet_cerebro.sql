CREATE TABLE "collections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"title" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "collection_id" uuid;--> statement-breakpoint
ALTER TABLE "collections" ADD CONSTRAINT "collections_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "collections_owner_id_lower_title_unique" ON "collections" USING btree ("owner_id",lower("title"));--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_collection_id_collections_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."collections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "questions_collection_id_sort_order_idx" ON "questions" USING btree ("collection_id","sort_order");--> statement-breakpoint
CREATE INDEX "questions_owner_id_idx" ON "questions" USING btree ("owner_id");--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_private_shape_check" CHECK (("questions"."visibility" <> 'private' or ("questions"."owner_id" is not null and "questions"."collection_id" is not null and "questions"."topic_id" is null)) and ("questions"."visibility" <> 'public' or "questions"."collection_id" is null));--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_private_has_language_check" CHECK ("questions"."visibility" <> 'private' or ("questions"."prompt_uk" <> '' and "questions"."answer_uk" <> '') or ("questions"."prompt_en" <> '' and "questions"."answer_en" <> ''));