import {
	createFileStorageAdapter,
	DiskFileStorageAdapter,
	hasS3Credentials,
	resolveS3ObjectLocation,
	S3FileStorageAdapter,
} from "./file-storage.adapter"

describe("hasS3Credentials", () => {
	it("returns true when access key and secret are set", () => {
		expect(
			hasS3Credentials({
				S3_ACCESS_KEY_ID: "AKIAEXAMPLE",
				S3_SECRET_ACCESS_KEY: "secret",
			})
		).toBe(true)
	})

	it("returns false when either credential is missing", () => {
		expect(
			hasS3Credentials({
				S3_ACCESS_KEY_ID: "AKIAEXAMPLE",
				S3_SECRET_ACCESS_KEY: undefined,
			})
		).toBe(false)
		expect(
			hasS3Credentials({
				S3_ACCESS_KEY_ID: "",
				S3_SECRET_ACCESS_KEY: "secret",
			})
		).toBe(false)
	})
})

describe("resolveS3ObjectLocation", () => {
	it("uses the logical bucket name when no physical override is set", () => {
		expect(
			resolveS3ObjectLocation({
				logicalBucket: "qlegal-documents",
				key: "org/file.pdf",
			})
		).toEqual({ bucket: "qlegal-documents", key: "org/file.pdf" })
	})

	it("prefixes keys when a single AWS bucket override is set", () => {
		expect(
			resolveS3ObjectLocation({
				logicalBucket: "qlegal-documents",
				key: "org/file.pdf",
				physicalBucketName: "quanbylegal-prod-example",
			})
		).toEqual({
			bucket: "quanbylegal-prod-example",
			key: "qlegal-documents/org/file.pdf",
		})
	})

	it("prefixes organized QuanbyLegal keys under the logical bucket", () => {
		const key =
			"QuanbyLegal/Montesor Lawfirm/Atty. Juan/documents/sub-1/file-1/deed.pdf"
		expect(
			resolveS3ObjectLocation({
				logicalBucket: "qlegal-documents",
				key,
				physicalBucketName: "quanbylegal-prod-example",
			})
		).toEqual({
			bucket: "quanbylegal-prod-example",
			key: `qlegal-documents/${key}`,
		})
	})
})

describe("createFileStorageAdapter", () => {
	it("uses S3 for AWS-style credentials without an endpoint", () => {
		const adapter = createFileStorageAdapter({
			NODE_ENV: "development",
			S3_ACCESS_KEY_ID: "AKIAEXAMPLE",
			S3_SECRET_ACCESS_KEY: "secret",
			S3_REGION: "ap-southeast-1",
			S3_BUCKET_NAME: "quanbylegal-prod-example",
		} as never)

		expect(adapter).toBeInstanceOf(S3FileStorageAdapter)
	})

	it("uses S3 for Supabase-style credentials with an endpoint", () => {
		const adapter = createFileStorageAdapter({
			NODE_ENV: "development",
			S3_ENDPOINT: "https://example.storage.supabase.co/storage/v1/s3",
			S3_ACCESS_KEY_ID: "key",
			S3_SECRET_ACCESS_KEY: "secret",
			S3_REGION: "ap-southeast-1",
			S3_FORCE_PATH_STYLE: "true",
		} as never)

		expect(adapter).toBeInstanceOf(S3FileStorageAdapter)
	})

	it("falls back to disk when credentials are absent in development", () => {
		const adapter = createFileStorageAdapter({
			NODE_ENV: "development",
			LOCAL_FILE_STORAGE_DIR: "/tmp/qlegal-test-storage",
		} as never)

		expect(adapter).toBeInstanceOf(DiskFileStorageAdapter)
	})

	it("requires S3 credentials in production", () => {
		expect(() =>
			createFileStorageAdapter({
				NODE_ENV: "production",
			} as never)
		).toThrow(/S3 storage is required in production/)
	})
})
