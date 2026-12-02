/**
 * Suites that import the real backend env schema have to see its required
 * keys before that module evaluates.
 *
 * `scripts/run-jest.cjs` calls `jest.run()` and never sets `NODE_ENV`. The
 * Jest CLI sets it to "test" only when the parent left it unset, so a worker
 * started by the package script keeps the parent value. The signing test
 * doubles throw unless it is "test".
 *
 * Turbo's `test` task also drops undeclared variables. `CORS_ORIGINS`,
 * `DATABASE_URL`, `BETTER_AUTH_SECRET`, and `BETTER_AUTH_TRUSTED_ORIGINS`
 * are gone by the time the worker starts, and `env.config` reads them while
 * the service module loads — before `beforeEach`.
 *
 * Existing values win, except `NODE_ENV`, which these suites require to be
 * "test". An empty `NODE_ENV` is treated as unset before that assignment.
 * The database URL uses a closed port so a missed mock cannot reach
 * the working database. The auth value is long enough for the schema and
 * avoids placeholder words.
 */
if (!process.env.NODE_ENV?.trim()) {
	delete process.env.NODE_ENV
}
process.env.NODE_ENV = "test"

const defaults: Record<string, string> = {
	CORS_ORIGINS: "http://localhost:3001",
	DATABASE_URL: "postgres://postgres@127.0.0.1:9/qlegal_jest_unused",
	BETTER_AUTH_SECRET: "0123456789abcdef0123456789abcdef0123456789abcdef",
	BETTER_AUTH_TRUSTED_ORIGINS: "http://localhost:3001",
	LOCAL_DISK_SIGNING_SECRET: "test-local-disk-signing-secret",
}

for (const [key, value] of Object.entries(defaults)) {
	if (!process.env[key]) process.env[key] = value
}
