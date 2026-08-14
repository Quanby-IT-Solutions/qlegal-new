import { assertSafeTestEnvironment } from "./safe-test-environment"

function createSafeEnvironment(overrides?: Record<string, string | undefined>) {
	return {
		NODE_ENV: "test",
		DATABASE_URL: "postgres://qlegal_load_test:qlegal_load_test@127.0.0.1:55432/qlegal_load_test",
		S3_ENDPOINT: "http://127.0.0.1:59000",
		S3_BUCKET_NAME: "qlegal-load-test",
		...overrides,
	}
}

describe("assertSafeTestEnvironment", () => {
	it("accepts the disposable local load-test services", () => {
		expect(() => assertSafeTestEnvironment(createSafeEnvironment())).not.toThrow()
	})

	it("accepts Docker service hostnames", () => {
		expect(() =>
			assertSafeTestEnvironment(
				createSafeEnvironment({
					DATABASE_URL:
						"postgres://qlegal_load_test:qlegal_load_test@postgres:5432/qlegal_load_test",
					S3_ENDPOINT: "http://minio:9000",
				})
			)
		).not.toThrow()
	})

	it("rejects production mode", () => {
		expect(() =>
			assertSafeTestEnvironment(createSafeEnvironment({ NODE_ENV: "production" }))
		).toThrow("LOAD_TEST_MODE requires NODE_ENV=development or NODE_ENV=test")
	})

	it("rejects a non-local database host", () => {
		expect(() =>
			assertSafeTestEnvironment({
				...createSafeEnvironment(),
				DATABASE_URL: "postgres://user:secret@prod.example.com:5432/qlegal_load_test",
			})
		).toThrow("DATABASE_URL must use a local Docker/loopback host")
	})

	it("rejects a database without the dedicated name", () => {
		expect(() =>
			assertSafeTestEnvironment({
				...createSafeEnvironment(),
				DATABASE_URL: "postgres://postgres:postgres@localhost:5432/qlegal",
			})
		).toThrow("DATABASE_URL must target qlegal_load_test")
	})

	it("rejects non-local object storage", () => {
		expect(() =>
			assertSafeTestEnvironment({
				...createSafeEnvironment(),
				S3_ENDPOINT: "https://s3.amazonaws.com",
			})
		).toThrow("S3_ENDPOINT must use a local Docker/loopback host")
	})

	it("rejects the wrong object-storage bucket", () => {
		expect(() =>
			assertSafeTestEnvironment({
				...createSafeEnvironment(),
				S3_BUCKET_NAME: "qlegal-production",
			})
		).toThrow("S3_BUCKET_NAME must be qlegal-load-test")
	})

	it.each([
		"TLPE_AUTHORIZATION",
		"RESEND_API_KEY",
		"LIVEKIT_API_KEY",
		"DOCONCHAIN_API_URL",
		"SUPREME_COURT_API_URL",
		"LMS_INTEGRATION_BASE_URL",
		"CONTRACT_COPILOT_OPENAI_API_KEY",
		"TICKETING_API_URL",
		"SEED_API_KEY",
	])("rejects configured external provider variable %s", variable => {
		expect(() =>
			assertSafeTestEnvironment(createSafeEnvironment({ [variable]: "not-allowed" }))
		).toThrow(variable)
	})
})
