CREATE TYPE "public"."report_card_state" AS ENUM('provisoire', 'valide', 'publie');--> statement-breakpoint
CREATE TYPE "public"."result_status" AS ENUM('note', 'absent', 'dispense', 'non_rendu', 'non_evalue');--> statement-breakpoint
CREATE TABLE "appreciation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"period_id" uuid NOT NULL,
	"subject" text NOT NULL,
	"text" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid
);
--> statement-breakpoint
CREATE TABLE "evaluation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"teaching_id" uuid NOT NULL,
	"day" date NOT NULL,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"out_of" smallint DEFAULT 20 NOT NULL,
	"coefficient" real DEFAULT 1 NOT NULL,
	"created_by" uuid
);
--> statement-breakpoint
CREATE TABLE "period" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"year_id" uuid NOT NULL,
	"code" text NOT NULL,
	"label" text NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL
);
--> statement-breakpoint
CREATE TABLE "report_card" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"period_id" uuid NOT NULL,
	"version" smallint DEFAULT 1 NOT NULL,
	"state" "report_card_state" DEFAULT 'provisoire' NOT NULL,
	"council_opinion" text,
	"comment" text,
	"snapshot" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"validated_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"updated_by" uuid
);
--> statement-breakpoint
CREATE TABLE "result" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"evaluation_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"value" real,
	"status" "result_status" DEFAULT 'note' NOT NULL,
	"comment" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid
);
--> statement-breakpoint
ALTER TABLE "seance" ALTER COLUMN "class_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "teaching" ALTER COLUMN "class_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "seance" ADD COLUMN "group_id" uuid;--> statement-breakpoint
ALTER TABLE "study_group" ADD COLUMN "level_id" uuid;--> statement-breakpoint
ALTER TABLE "study_group" ADD COLUMN "barrette" text;--> statement-breakpoint
ALTER TABLE "study_group" ADD COLUMN "subject" text;--> statement-breakpoint
ALTER TABLE "teaching" ADD COLUMN "group_id" uuid;--> statement-breakpoint
ALTER TABLE "appreciation" ADD CONSTRAINT "appreciation_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appreciation" ADD CONSTRAINT "appreciation_period_id_period_id_fk" FOREIGN KEY ("period_id") REFERENCES "public"."period"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluation" ADD CONSTRAINT "evaluation_teaching_id_teaching_id_fk" FOREIGN KEY ("teaching_id") REFERENCES "public"."teaching"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "period" ADD CONSTRAINT "period_year_id_school_year_id_fk" FOREIGN KEY ("year_id") REFERENCES "public"."school_year"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_card" ADD CONSTRAINT "report_card_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_card" ADD CONSTRAINT "report_card_period_id_period_id_fk" FOREIGN KEY ("period_id") REFERENCES "public"."period"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "result" ADD CONSTRAINT "result_evaluation_id_evaluation_id_fk" FOREIGN KEY ("evaluation_id") REFERENCES "public"."evaluation"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "result" ADD CONSTRAINT "result_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "appreciation_uq" ON "appreciation" USING btree ("student_id","period_id","subject");--> statement-breakpoint
CREATE INDEX "evaluation_teaching_idx" ON "evaluation" USING btree ("teaching_id","day");--> statement-breakpoint
CREATE UNIQUE INDEX "period_code_uq" ON "period" USING btree ("year_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "report_card_uq" ON "report_card" USING btree ("student_id","period_id","version");--> statement-breakpoint
CREATE UNIQUE INDEX "result_uq" ON "result" USING btree ("evaluation_id","student_id");--> statement-breakpoint
CREATE INDEX "result_student_idx" ON "result" USING btree ("student_id");--> statement-breakpoint
ALTER TABLE "seance" ADD CONSTRAINT "seance_group_id_study_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."study_group"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_group" ADD CONSTRAINT "study_group_level_id_level_id_fk" FOREIGN KEY ("level_id") REFERENCES "public"."level"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching" ADD CONSTRAINT "teaching_group_id_study_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."study_group"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "seance_group_idx" ON "seance" USING btree ("group_id","weekday");--> statement-breakpoint
CREATE INDEX "teaching_group_idx" ON "teaching" USING btree ("group_id");--> statement-breakpoint
ALTER TABLE "seance" ADD CONSTRAINT "seance_target_ck" CHECK (("seance"."class_id" is null) <> ("seance"."group_id" is null));--> statement-breakpoint
ALTER TABLE "teaching" ADD CONSTRAINT "teaching_target_ck" CHECK (("teaching"."class_id" is null) <> ("teaching"."group_id" is null));