CREATE TABLE "campaign_npcs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"name" text NOT NULL,
	"source_id" text,
	"source_revision" integer,
	"data" jsonb NOT NULL,
	"state" jsonb NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"defeated" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "campaign_npcs" ADD CONSTRAINT "campaign_npcs_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaign_npcs_campaign_idx" ON "campaign_npcs" USING btree ("campaign_id");