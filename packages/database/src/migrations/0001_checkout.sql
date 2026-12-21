ALTER TABLE "order_confirmations" DROP CONSTRAINT "valid_confirmation";--> statement-breakpoint
ALTER TABLE "order_confirmations" DROP CONSTRAINT "order_confirmations_user_id_delivery_address_id_addresses_user_id_id_fk";
--> statement-breakpoint
ALTER TABLE "order_confirmations" ADD COLUMN "session_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "order_confirmations" ADD COLUMN "request_budget_rupees" integer;--> statement-breakpoint
ALTER TABLE "order_confirmations" ADD COLUMN "approvals_received" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "order_confirmations" ADD CONSTRAINT "order_confirmations_user_id_delivery_address_id_addresses_user_id_id_fk" FOREIGN KEY ("user_id","delivery_address_id") REFERENCES "public"."addresses"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_confirmations" ADD CONSTRAINT "valid_confirmation" CHECK (total_rupees>0 and cart_version>=0 and expires_at>created_at and approvals_received between 0 and 3 and (request_budget_rupees is null or request_budget_rupees >= total_rupees));