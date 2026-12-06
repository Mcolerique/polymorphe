ALTER TABLE "invites" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "invites" CASCADE;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "username" text;--> statement-breakpoint
-- Ajouté à la main : chaque compte existant reçoit un identifiant tiré de son
-- e-mail (la partie avant « @ », réduite aux caractères permis). En cas de
-- doublon, les suivants prennent un bout de leur id pour rester uniques.
UPDATE "users" AS "u" SET "username" = "s"."base" || CASE WHEN "s"."rank" > 1 THEN '-' || left("u"."id"::text, 6) ELSE '' END
FROM (
	SELECT "id", "base", row_number() OVER (PARTITION BY "base" ORDER BY "created_at") AS "rank"
	FROM (
		SELECT "id", "created_at",
			coalesce(nullif(lower(regexp_replace(split_part("email", '@', 1), '[^a-zA-Z0-9_.-]', '', 'g')), ''), 'joueur') AS "base"
		FROM "users" WHERE "email" IS NOT NULL
	) AS "b"
) AS "s"
WHERE "u"."id" = "s"."id";--> statement-breakpoint
CREATE UNIQUE INDEX "users_username_idx" ON "users" USING btree ("username");
