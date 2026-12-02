CREATE TYPE "public"."batch_status" AS ENUM('submitted', 'challenged', 'final', 'reverted');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('verified', 'queued', 'posted', 'batched', 'final', 'skipped', 'voided', 'refunded', 'failed');--> statement-breakpoint
CREATE TYPE "public"."post_kind" AS ENUM('exact_payment', 'voucher_redeem', 'session_fund', 'deposit', 'withdraw', 'other');--> statement-breakpoint
CREATE TYPE "public"."scheme" AS ENUM('exact', 'batch_settlement');--> statement-breakpoint
CREATE TYPE "public"."session_status" AS ENUM('opening', 'open', 'redeeming', 'closed', 'blocked');--> statement-breakpoint
CREATE TYPE "public"."watch_kind" AS ENUM('batch_seen', 'replay_ok', 'replay_mismatch', 'challenge_sent', 'challenge_won', 'challenge_lost', 'lag');--> statement-breakpoint
CREATE TYPE "public"."withdrawal_status" AS ENUM('committed', 'claimable', 'executed');--> statement-breakpoint
CREATE TABLE "batches" (
	"rollup_id" text NOT NULL,
	"batch_index" bigint NOT NULL,
	"submitter" text NOT NULL,
	"state_root" "bytea" NOT NULL,
	"withdrawals_root" "bytea" NOT NULL,
	"inbox_from" bigint NOT NULL,
	"inbox_to" bigint NOT NULL,
	"entries" integer NOT NULL,
	"l1_tx" text NOT NULL,
	"l1_height" bigint NOT NULL,
	"window_ends_at" timestamp with time zone NOT NULL,
	"anchor_sig" "bytea",
	"status" "batch_status" DEFAULT 'submitted' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "batches_rollup_id_batch_index_pk" PRIMARY KEY("rollup_id","batch_index"),
	CONSTRAINT "batches_l1_tx_unique" UNIQUE("l1_tx"),
	CONSTRAINT "batch_entries" CHECK ("batches"."entries" <= 64)
);
--> statement-breakpoint
CREATE TABLE "chain_cursor" (
	"name" text PRIMARY KEY NOT NULL,
	"height" bigint NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "challenges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rollup_id" text NOT NULL,
	"batch_index" bigint NOT NULL,
	"challenger" text NOT NULL,
	"proof_hash" "bytea" NOT NULL,
	"l1_tx" text NOT NULL,
	"outcome" text,
	"reward_uqor" numeric(39, 0),
	"drill" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "challenges_l1_tx_unique" UNIQUE("l1_tx")
);
--> statement-breakpoint
CREATE TABLE "idempotency_keys" (
	"key" text PRIMARY KEY NOT NULL,
	"scope" text NOT NULL,
	"request_hash" "bytea" NOT NULL,
	"response" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inbox_posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rollup_id" text DEFAULT 'turnstile-1' NOT NULL,
	"kind" "post_kind" NOT NULL,
	"poster" text NOT NULL,
	"payload_hash" "bytea" NOT NULL,
	"bytes" integer NOT NULL,
	"l1_tx" text,
	"l1_height" bigint,
	"inbox_seq" bigint,
	"batch_index" bigint,
	"applied" boolean,
	"fee_uqor" numeric(39, 0),
	"status" text DEFAULT 'queued' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inbox_posts_l1_tx_unique" UNIQUE("l1_tx")
);
--> statement-breakpoint
CREATE TABLE "kem_keys" (
	"address" text PRIMARY KEY NOT NULL,
	"algorithm_id" integer DEFAULT 2 NOT NULL,
	"public_key" "bytea" NOT NULL,
	"fingerprint" "bytea" NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" "bytea" PRIMARY KEY NOT NULL,
	"quote_id" uuid NOT NULL,
	"payer" "bytea" NOT NULL,
	"pay_to" "bytea" NOT NULL,
	"nonce" numeric(20, 0) NOT NULL,
	"amount_uqor" numeric(39, 0) NOT NULL,
	"tx_bytes" "bytea" NOT NULL,
	"status" "payment_status" DEFAULT 'verified' NOT NULL,
	"post_id" uuid,
	"answer_hash" "bytea",
	"response_sig" text,
	"refund_tx" "bytea",
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payments_quote_id_unique" UNIQUE("quote_id")
);
--> statement-breakpoint
CREATE TABLE "quotes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"resource_id" uuid NOT NULL,
	"scheme" "scheme" NOT NULL,
	"request_hash" "bytea" NOT NULL,
	"payer" "bytea",
	"expected_nonce" numeric(20, 0),
	"amount_uqor" numeric(39, 0) NOT NULL,
	"requirements" jsonb NOT NULL,
	"quote_sig" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"bucket" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"spent_uqor" numeric(39, 0) DEFAULT '0' NOT NULL,
	CONSTRAINT "rate_limits_bucket_window_start_pk" PRIMARY KEY("bucket","window_start")
);
--> statement-breakpoint
CREATE TABLE "receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rollup_id" text NOT NULL,
	"batch_index" bigint NOT NULL,
	"payment_id" "bytea",
	"redemption_id" uuid,
	"settlement_receipt" jsonb NOT NULL,
	"payment_receipt" jsonb,
	"verified_chain_at" timestamp with time zone,
	"verified_evm_tx" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "redemptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"epoch" integer NOT NULL,
	"voucher_id" "bytea" NOT NULL,
	"amount_uqor" numeric(39, 0) NOT NULL,
	"post_id" uuid,
	"status" "payment_status" DEFAULT 'queued' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "resources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seller_id" uuid NOT NULL,
	"method" text DEFAULT 'GET' NOT NULL,
	"path" text NOT NULL,
	"price_uqor" numeric(39, 0) NOT NULL,
	"schemes" "scheme"[] DEFAULT '{exact,batch_settlement}' NOT NULL,
	"description" text NOT NULL,
	"mime_type" text DEFAULT 'application/json' NOT NULL,
	"output_schema" jsonb,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "price_pos" CHECK ("resources"."price_uqor" > 0)
);
--> statement-breakpoint
CREATE TABLE "rollups_watched" (
	"rollup_id" text PRIMARY KEY NOT NULL,
	"owner" text,
	"execution_vm" text NOT NULL,
	"ours" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"last_batch_index" bigint
);
--> statement-breakpoint
CREATE TABLE "sellers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"address" text NOT NULL,
	"pay_to" "bytea" NOT NULL,
	"kem_fingerprint" "bytea",
	"base_url" text NOT NULL,
	"registered_sig" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sellers_slug_unique" UNIQUE("slug"),
	CONSTRAINT "sellers_pay_to_unique" UNIQUE("pay_to")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seller_id" uuid NOT NULL,
	"payer" "bytea" NOT NULL,
	"session_account" "bytea" NOT NULL,
	"pay_to" "bytea" NOT NULL,
	"credit_limit_uqor" numeric(39, 0) NOT NULL,
	"redeem_every_uqor" numeric(39, 0) NOT NULL,
	"epoch" integer DEFAULT 0 NOT NULL,
	"epoch_nonce" numeric(20, 0) NOT NULL,
	"cumulative_uqor" numeric(39, 0) DEFAULT '0' NOT NULL,
	"redeemed_uqor" numeric(39, 0) DEFAULT '0' NOT NULL,
	"calls" integer DEFAULT 0 NOT NULL,
	"status" "session_status" DEFAULT 'opening' NOT NULL,
	"fund_post_id" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_session_account_unique" UNIQUE("session_account"),
	CONSTRAINT "session_credit" CHECK ("sessions"."cumulative_uqor" <= "sessions"."credit_limit_uqor" + "sessions"."redeem_every_uqor")
);
--> statement-breakpoint
CREATE TABLE "vouchers" (
	"id" "bytea" PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"epoch" integer NOT NULL,
	"nonce" numeric(20, 0) NOT NULL,
	"cumulative_uqor" numeric(39, 0) NOT NULL,
	"call_index" integer NOT NULL,
	"request_hash" "bytea" NOT NULL,
	"answer_hash" "bytea",
	"tx_bytes" "bytea" NOT NULL,
	"equivocation_of" "bytea",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "watch_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"rollup_id" text NOT NULL,
	"batch_index" bigint,
	"kind" "watch_kind" NOT NULL,
	"expected_root" "bytea",
	"posted_root" "bytea",
	"lag_ms" integer,
	"detail" jsonb,
	"l1_height" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "withdrawals" (
	"rollup_id" text NOT NULL,
	"batch_index" bigint NOT NULL,
	"w_index" bigint NOT NULL,
	"recipient" text NOT NULL,
	"amount_uqor" numeric(39, 0) NOT NULL,
	"proof" jsonb,
	"status" "withdrawal_status" DEFAULT 'committed' NOT NULL,
	"exec_tx" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "withdrawals_rollup_id_w_index_pk" PRIMARY KEY("rollup_id","w_index"),
	CONSTRAINT "withdrawals_exec_tx_unique" UNIQUE("exec_tx")
);
--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_post_id_inbox_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."inbox_posts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_resource_id_resources_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."resources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_redemption_id_redemptions_id_fk" FOREIGN KEY ("redemption_id") REFERENCES "public"."redemptions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemptions" ADD CONSTRAINT "redemptions_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemptions" ADD CONSTRAINT "redemptions_post_id_inbox_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."inbox_posts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resources" ADD CONSTRAINT "resources_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_fund_post_id_inbox_posts_id_fk" FOREIGN KEY ("fund_post_id") REFERENCES "public"."inbox_posts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vouchers" ADD CONSTRAINT "vouchers_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watch_events" ADD CONSTRAINT "watch_events_rollup_id_rollups_watched_rollup_id_fk" FOREIGN KEY ("rollup_id") REFERENCES "public"."rollups_watched"("rollup_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "inbox_seq" ON "inbox_posts" USING btree ("rollup_id","inbox_seq");--> statement-breakpoint
CREATE INDEX "inbox_queue" ON "inbox_posts" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_payer_nonce_live" ON "payments" USING btree ("payer","nonce") WHERE "payments"."status" not in ('voided','skipped','failed');--> statement-breakpoint
CREATE INDEX "payments_payer" ON "payments" USING btree ("payer","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "payments_payto" ON "payments" USING btree ("pay_to","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "payments_status" ON "payments" USING btree ("status");--> statement-breakpoint
CREATE INDEX "quotes_expires" ON "quotes" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "quotes_unconsumed" ON "quotes" USING btree ("expires_at") WHERE "quotes"."consumed_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "redemptions_epoch" ON "redemptions" USING btree ("session_id","epoch");--> statement-breakpoint
CREATE UNIQUE INDEX "resources_route" ON "resources" USING btree ("seller_id","method","path");--> statement-breakpoint
CREATE UNIQUE INDEX "vouchers_call" ON "vouchers" USING btree ("session_id","epoch","call_index");--> statement-breakpoint
CREATE INDEX "vouchers_latest" ON "vouchers" USING btree ("session_id","epoch","cumulative_uqor" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "watch_recent" ON "watch_events" USING btree ("rollup_id","created_at" DESC NULLS LAST);