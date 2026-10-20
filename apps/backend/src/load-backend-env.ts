import { config } from "dotenv"
import { resolve } from "node:path"

/**
 * Load `apps/backend/.env` from this package, not from `process.cwd()`.
 *
 * `import "dotenv/config"` only reads `<cwd>/.env`. Starting the API from the
 * repo root then misses S3 credentials and silently uses local disk, so a REN
 * document preview returns "Object not found in local disk storage".
 *
 * Existing process env wins, so Docker and CI values are left alone. A missing
 * file is ignored for those environments.
 *
 * Import this module before `@/config/env.config` is evaluated.
 */
config({ path: resolve(__dirname, "../.env") })
