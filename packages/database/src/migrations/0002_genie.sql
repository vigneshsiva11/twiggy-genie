CREATE TABLE "genie_conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"state" jsonb NOT NULL,
	"active_message" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "genie_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"message_id" uuid NOT NULL,
	"fingerprint" text NOT NULL,
	"events" jsonb,
	"duration_ms" integer,
	"tokens" integer DEFAULT 0 NOT NULL,
	"tool_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "genie_messages_conversation_id_message_id_unique" UNIQUE("conversation_id","message_id")
);
--> statement-breakpoint
ALTER TABLE "genie_conversations" ADD CONSTRAINT "genie_conversations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "genie_messages" ADD CONSTRAINT "genie_messages_conversation_id_genie_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."genie_conversations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "conversation_owner" ON "genie_conversations" USING btree ("user_id","session_id");