CREATE TABLE "fee_settlements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seller_id" uuid NOT NULL,
	"amount_uqor" numeric(39, 0) NOT NULL,
	"fee_bps" integer NOT NULL,
	"earned_uqor" numeric(39, 0) NOT NULL,
	"nonce" numeric(20, 0) NOT NULL,
	"l1_tx" text NOT NULL,
	"to_account" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fee_settlements_l1_tx_unique" UNIQUE("l1_tx")
);
--> statement-breakpoint
ALTER TABLE "fee_settlements" ADD CONSTRAINT "fee_settlements_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fee_settlements_seller" ON "fee_settlements" USING btree ("seller_id","created_at" DESC NULLS LAST);