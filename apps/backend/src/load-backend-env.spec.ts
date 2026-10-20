import { unsetBlankEnv } from "./load-backend-env"

describe("unsetBlankEnv", () => {
	it("drops blank S3 and NODE_ENV values so a dotenv file can fill them", () => {
		const env: Record<string, string | undefined> = {
			S3_ACCESS_KEY_ID: "  ",
			S3_SECRET_ACCESS_KEY: "",
			S3_REGION: "ap-southeast-1",
			S3_BUCKET_NAME: "quanbylegal-prod",
			NODE_ENV: "",
		}

		unsetBlankEnv(env)

		expect(env.S3_ACCESS_KEY_ID).toBeUndefined()
		expect(env.S3_SECRET_ACCESS_KEY).toBeUndefined()
		expect(env.NODE_ENV).toBeUndefined()
		expect(env.S3_REGION).toBe("ap-southeast-1")
		expect(env.S3_BUCKET_NAME).toBe("quanbylegal-prod")
	})
})
