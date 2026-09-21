/// <reference types="node" />
import "dotenv/config"

import { defineConfig } from "drizzle-kit"

import {
	assertPushTargetAllowed,
	REMOTE_PUSH_OPT_IN,
} from "./scripts/assert-disposable-database.ts"

/**
 * The push guard, where `drizzle-kit` cannot be walked around.
 *
 * `scripts/assert-push-target.ts` only runs as part of the `push` npm script, so
 * `npx drizzle-kit push` — or any invocation that is not `pnpm push` — went straight to the
 * shared database with nothing in the way. That is the hole `upload_sessions`,
 * `push_device_tokens`, `consent_records` and `data_subject_requests` have now fallen
 * through three times, each time taking mobile document upload down with them.
 *
 * Every `drizzle-kit` command loads this file, so the check lands whatever the entry point.
 * It is scoped to `push` because only `push` deletes: `generate`, `migrate` and `studio`
 * stay usable against any target.
 */
if (process.argv.includes("push")) {
	assertPushTargetAllowed(process.env.DATABASE_URL, process.env[REMOTE_PUSH_OPT_IN])
}

export default defineConfig({
	schema: "./src/schema.ts",
	out: "./src/migrations",
	dialect: "postgresql",
	dbCredentials: {
		url: process.env.DATABASE_URL || "",
	},
	schemaFilter: ["public"],
})
