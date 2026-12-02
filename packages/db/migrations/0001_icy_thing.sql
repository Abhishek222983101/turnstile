CREATE TABLE "buyer_links" (
	"account_id" "bytea" PRIMARY KEY NOT NULL,
	"address" text NOT NULL,
	"link_sig" jsonb NOT NULL,
	"verified_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "buyer_links_address" ON "buyer_links" USING btree ("address");