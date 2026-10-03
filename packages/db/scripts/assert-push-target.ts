/// <reference types="node" />
import "dotenv/config"

import { assertPushTargetAllowed, REMOTE_PUSH_OPT_IN } from "./assert-disposable-database.ts"

// Runs before `drizzle-kit push` in the `push` script, and so before `seed`'s push too.
try {
	assertPushTargetAllowed(process.env.DATABASE_URL, process.env[REMOTE_PUSH_OPT_IN])
} catch (error) {
	console.error(error instanceof Error ? error.message : error)
	process.exit(1)
}
