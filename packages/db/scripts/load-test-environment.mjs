import { spawnSync } from "node:child_process"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..")
const composeFile = resolve(root, "docker-compose.load-test.yml")
const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm"

const safeEnvironment = {
	...process.env,
	NODE_ENV: "development",
	LOAD_TEST_MODE: "true",
	PORT: "3200",
	CORS_ORIGINS: "http://localhost:3201,http://127.0.0.1:3201",
	DATABASE_URL: "postgres://qlegal_load_test:qlegal_load_test@127.0.0.1:55432/qlegal_load_test",
	// Disposable, random, load-test-only — not a real secret. Must not match CFG-1's placeholder markers.
	BETTER_AUTH_SECRET: "6df2052b4128b02ea3faabf7a42a60435203f9fe8266b17f9448aa7d0867340d",
	BETTER_AUTH_URL: "http://localhost:3201",
	BETTER_AUTH_TRUSTED_ORIGINS: "http://localhost:3201,http://127.0.0.1:3201",
	PUBLIC_APP_URL: "http://localhost:3201",
	COMPLIANCE_EXPORT_SIGNING_KEY: "load-test-only-compliance-signing-key",
	S3_ENDPOINT: "http://127.0.0.1:59000",
	S3_REGION: "us-east-1",
	S3_ACCESS_KEY_ID: "qlegal_load_test",
	S3_SECRET_ACCESS_KEY: "qlegal_load_test_secret",
	S3_FORCE_PATH_STYLE: "true",
	S3_BUCKET_NAME: "qlegal-load-test",
	MEETING_PAYMENT_PROVIDER: "tlpe",
	MEETING_PAYMENT_DEV_SKIP: "true",
	SESSION_DEV_RELAX_IDENTITY: "true",
	SESSION_DEV_RELAX_CLIENT_HYPERVERGE: "true",
	SESSION_DEV_RELAX_LOCATION: "true",
	SESSION_DEV_RELAX_PROXIMITY: "true",
	CERT_EXAM_DEV_ASSIST: "true",
	DOCONCHAIN_DEV_MOCK_ON_FAILURE: "true",
	VISA_SRC_DEV_SIMULATE_AUTH: "true",
	TLPE_REFUND_DEV_FALLBACK: "true",
}

for (const name of [
	"GOOGLE_CLIENT_ID",
	"GOOGLE_CLIENT_SECRET",
	"ENB_BACKUP_DATABASE_URL",
	"HYPERVERGE_APP_ID",
	"HYPERVERGE_APP_KEY",
	"HYPERVERGE_API_URL",
	"HYPERVERGE_AUTH_BASE_URL",
	"TLPE_AUTHORIZATION",
	"TLPE_SECRET",
	"TLPE_API_URL",
	"TLPE_PAYMENT_LINK_URL",
	"VISA_SRC_API_KEY",
	"VISA_SRC_SHARED_SECRET",
	"VISA_SRC_BASE_URL",
	"VISA_SRC_CLIENT_ID",
	"VISA_SRC_DPA_ID",
	"RESEND_API_KEY",
	"EMAIL_HOST",
	"EMAIL_USER",
	"EMAIL_PASS",
	"EMAIL_PASSWORD",
	"LIVEKIT_URL",
	"LIVEKIT_API_KEY",
	"LIVEKIT_API_SECRET",
	"DOCONCHAIN_API_URL",
	"DOCONCHAIN_APP_URL",
	"DOCONCHAIN_CLIENT_KEY",
	"DOCONCHAIN_CLIENT_SECRET",
	"DOCONCHAIN_API_TOKEN",
	"SUPREME_COURT_API_URL",
	"SUPREME_COURT_AUTH_URL",
	"SUPREME_COURT_CLIENT_ID",
	"SUPREME_COURT_USERNAME",
	"SUPREME_COURT_PASSWORD",
	"LMS_INTEGRATION_BASE_URL",
	"LMS_INTEGRATION_API_KEY",
	"LMS_INTEGRATION_COURSE_URL",
	"LMS_INTEGRATION_SSO_REDEEM_URL",
	"LMS_INTEGRATION_CERTIFICATE_S3_BASE_URL",
	"AI_SERVICE_BASE_URL",
	"CONTRACT_COPILOT_OPENAI_API_KEY",
	"GOOGLE_MAPS_API_KEY",
	"PROXYCHECK_API_KEY",
]) {
	delete safeEnvironment[name]
}

function run(command, args, options = {}) {
	const result = spawnSync(command, args, {
		cwd: root,
		env: safeEnvironment,
		stdio: "inherit",
		...options,
	})
	if (result.error) throw result.error
	if (result.status !== 0) process.exit(result.status ?? 1)
}

function compose(args) {
	run("docker", ["compose", "--file", composeFile, ...args])
}

function startInfrastructure() {
	compose(["up", "--detach", "--wait", "postgres", "minio"])
	compose(["run", "--rm", "minio-init"])
}

function resetEnvironment() {
	startInfrastructure()

	run(pnpm, ["--filter", "@repo/db", "db:assert:disposable"])

	compose([
		"exec",
		"--no-TTY",
		"postgres",
		"psql",
		"--username",
		"qlegal_load_test",
		"--dbname",
		"qlegal_load_test",
		"--set",
		"ON_ERROR_STOP=1",
		"--command",
		"DROP SCHEMA public CASCADE; CREATE SCHEMA public;",
	])

	compose([
		"run",
		"--rm",
		"--entrypoint",
		"/bin/sh",
		"minio-init",
		"-ec",
		[
			"mc alias set load-test http://minio:9000 qlegal_load_test qlegal_load_test_secret",
			"mc rm --recursive --force load-test/qlegal-load-test || true",
			"mc mb --ignore-existing load-test/qlegal-load-test",
			"mc anonymous set none load-test/qlegal-load-test",
		].join(" && "),
	])

	run(pnpm, ["--filter", "@repo/db", "migrate"])
	run(pnpm, ["--filter", "@repo/db", "exec", "tsx", "src/seed.ts"])
	console.log("Disposable load-test database and object storage reset successfully.")
}

const command = process.argv[2]

switch (command) {
	case "up":
		startInfrastructure()
		break
	case "reset":
		resetEnvironment()
		break
	case "backend":
		startInfrastructure()
		run(pnpm, ["--filter", "@repo/backend", "dev"])
		break
	case "down":
		compose(["down", "--volumes", "--remove-orphans"])
		break
	default:
		console.error("Usage: load-test-environment.mjs <up|reset|backend|down>")
		process.exit(1)
}
