ALTER TABLE `projects` ADD `language` text NOT NULL DEFAULT 'en';
--> statement-breakpoint
ALTER TABLE `theory_inputs` ADD `language` text NOT NULL DEFAULT 'en';
--> statement-breakpoint
ALTER TABLE `theory_inputs` ADD `reference_image_url` text DEFAULT '';
--> statement-breakpoint
ALTER TABLE `theory_analyses` ADD `creative_suggestions` text NOT NULL DEFAULT '[]';
--> statement-breakpoint
CREATE TABLE `world_bibles` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`universe_name` text DEFAULT 'Primary Universe' NOT NULL,
	`architectural_style` text DEFAULT '' NOT NULL,
	`landscape` text DEFAULT '' NOT NULL,
	`atmosphere` text DEFAULT '' NOT NULL,
	`lighting` text DEFAULT '' NOT NULL,
	`time_of_day` text DEFAULT 'twilight' NOT NULL,
	`dominant_colors` text DEFAULT '' NOT NULL,
	`tech_or_magic` text DEFAULT '' NOT NULL,
	`hazards` text DEFAULT '' NOT NULL,
	`story_relevance` text DEFAULT '' NOT NULL,
	`visual_motifs` text DEFAULT '[]' NOT NULL,
	`reference_image_url` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `storybook_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`story_version_id` text,
	`title` text DEFAULT 'Untitled Comic Storybook' NOT NULL,
	`subtitle` text DEFAULT '' NOT NULL,
	`language` text DEFAULT 'en' NOT NULL,
	`visual_style` text DEFAULT 'modern_comic' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`cover_image_url` text,
	`cover_caption` text DEFAULT '' NOT NULL,
	`credits_text` text DEFAULT '' NOT NULL,
	`qc_report_json` text DEFAULT '{}' NOT NULL,
	`latest_pdf_url` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `storybook_chapters` (
	`id` text PRIMARY KEY NOT NULL,
	`book_id` text NOT NULL,
	`project_id` text NOT NULL,
	`chapter_order` integer DEFAULT 1 NOT NULL,
	`heading` text DEFAULT 'Chapter 1' NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`book_id`) REFERENCES `storybook_documents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `storybook_blocks` (
	`id` text PRIMARY KEY NOT NULL,
	`chapter_id` text NOT NULL,
	`book_id` text NOT NULL,
	`project_id` text NOT NULL,
	`block_order` integer DEFAULT 1 NOT NULL,
	`block_type` text DEFAULT 'narration' NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`text_content` text DEFAULT '' NOT NULL,
	`caption` text DEFAULT '' NOT NULL,
	`dialogue_json` text DEFAULT '[]' NOT NULL,
	`character_ids` text DEFAULT '[]' NOT NULL,
	`world_id` text,
	`visual_prompt` text DEFAULT '' NOT NULL,
	`camera_angle` text DEFAULT 'cinematic medium' NOT NULL,
	`mood` text DEFAULT 'dramatic' NOT NULL,
	`panel_count` integer DEFAULT 1 NOT NULL,
	`panels_json` text DEFAULT '[]' NOT NULL,
	`image_url` text,
	`versions_json` text DEFAULT '[]' NOT NULL,
	`quality_status` text DEFAULT 'unchecked' NOT NULL,
	`quality_notes` text DEFAULT '[]' NOT NULL,
	`status` text DEFAULT 'planned' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`chapter_id`) REFERENCES `storybook_chapters`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`book_id`) REFERENCES `storybook_documents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
