ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "buyer" text;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "price_uqor" numeric(39, 0) DEFAULT '0' NOT NULL;