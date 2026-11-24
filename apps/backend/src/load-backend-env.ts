import { resolve } from "node:path"
import { config } from "dotenv"

/**
 * Compose and PM2 often inject `S3_*=` as empty strings. Dotenv will not
 * replace a key that is already set, so those blanks hide the values in
 * `apps/backend/.env` and the API falls back to local disk.
 */
const BLANK_ENV_KEYS = [
	"S3_ACCESS_KEY_ID",
	"S3_SECRET_ACCESS_KEY",
	"S3_REGION",
	"S3_BUCKET_NAME",
	"S3_ENDPOINT",
	"S3_FORCE_PATH_STYLE",
	"NODE_ENV",
	"SENTRY_DSN",
	"SENTRY_ENVIRONMENT",
	"SENTRY_TRACES_SAMPLE_RATE",
] as const

export function unsetBlankEnv(env: Record<string, string | undefined>): void {
	for (const key of BLANK_ENV_KEYS) {
		const value = env[key]
		if (typeof value === "string" && value.trim() === "") {
			delete env[key]
		}
	}
}

/**
 * Load `apps/backend/.env` from this package, not from `process.cwd()`.
 *
 * `import "dotenv/config"` only reads `<cwd>/.env`. Starting the API from the
 * repo root then misses S3 credentials and silently uses local disk, so a REN
 * document preview returns "Object not found in local disk storage".
 *
 * Non-blank process env wins, so Docker and CI values are left alone. A missing
 * file is ignored for those environments.
 *
 * Import this module before `@/config/env.config` is evaluated.
 */
unsetBlankEnv(process.env)
config({ path: resolve(__dirname, "../.env") })
