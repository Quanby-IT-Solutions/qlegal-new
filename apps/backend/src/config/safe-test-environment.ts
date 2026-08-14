const SAFE_DATABASE_NAMES = new Set(["qlegal_load_test"])
const SAFE_SERVICE_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "postgres", "minio"])

const EXTERNAL_PROVIDER_VARIABLES = [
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
	"TICKETING_API_URL",
	"SEED_API_KEY",
] as const

type SafeTestEnvironment = Record<string, string | number | undefined> & {
	NODE_ENV?: string
	DATABASE_URL?: string
	S3_ENDPOINT?: string
	S3_BUCKET_NAME?: string
}

function parseUrl(name: string, value: string | undefined): URL {
	if (!value?.trim()) throw new Error(`${name} is required when LOAD_TEST_MODE=true`)

	try {
		return new URL(value)
	} catch {
		throw new Error(`${name} must be a valid URL when LOAD_TEST_MODE=true`)
	}
}

function assertLocalServiceUrl(name: string, value: string | undefined): URL {
	const url = parseUrl(name, value)
	if (!SAFE_SERVICE_HOSTS.has(url.hostname)) {
		throw new Error(`${name} must use a local Docker/loopback host in load-test mode`)
	}
	return url
}

/**
 * Fail closed before Nest starts when the disposable load-test profile is active.
 * This prevents accidental production data access or billable third-party calls.
 */
export function assertSafeTestEnvironment(environment: SafeTestEnvironment): void {
	if (!["development", "test"].includes(environment.NODE_ENV ?? "")) {
		throw new Error("LOAD_TEST_MODE requires NODE_ENV=development or NODE_ENV=test")
	}

	const databaseUrl = assertLocalServiceUrl("DATABASE_URL", environment.DATABASE_URL)
	const databaseName = databaseUrl.pathname.replace(/^\/+/, "")
	if (!SAFE_DATABASE_NAMES.has(databaseName)) {
		throw new Error(
			`DATABASE_URL must target qlegal_load_test, received ${databaseName || "(empty)"}`
		)
	}

	const s3Endpoint = assertLocalServiceUrl("S3_ENDPOINT", environment.S3_ENDPOINT)
	if (!["http:", "https:"].includes(s3Endpoint.protocol)) {
		throw new Error("S3_ENDPOINT must use HTTP(S) in load-test mode")
	}
	if (environment.S3_BUCKET_NAME !== "qlegal-load-test") {
		throw new Error("S3_BUCKET_NAME must be qlegal-load-test in load-test mode")
	}

	const configuredProviders = EXTERNAL_PROVIDER_VARIABLES.filter(name =>
		String(environment[name] ?? "").trim()
	)
	if (configuredProviders.length > 0) {
		throw new Error(
			`External provider credentials/endpoints are forbidden in load-test mode: ${configuredProviders.join(", ")}`
		)
	}
}
