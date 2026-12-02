import {
	createFileStorageAdapter,
	describeFileStorage,
	DiskFileStorageAdapter,
	hasS3Credentials,
	normalizeLogicalFileKey,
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
		const key = "QuanbyLegal/Montesor Lawfirm/Atty. Juan/documents/sub-1/file-1/deed.pdf"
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

	it("strips a legacy logical-bucket prefix before resolving the physical key", () => {
		expect(
			resolveS3ObjectLocation({
				logicalBucket: "qlegal-sessions",
				key: "qlegal-sessions/commission-hearings/room-1/123.mp4",
				physicalBucketName: "quanbylegal-prod-example",
			})
		).toEqual({
			bucket: "quanbylegal-prod-example",
			key: "qlegal-sessions/commission-hearings/room-1/123.mp4",
		})
	})
})

describe("normalizeLogicalFileKey", () => {
	it("removes a leading logical bucket prefix", () => {
		expect(
			normalizeLogicalFileKey(
				"qlegal-sessions",
				"qlegal-sessions/commission-hearings/room-1/123.mp4"
			)
		).toBe("commission-hearings/room-1/123.mp4")
	})

	it("leaves keys without a duplicate prefix unchanged", () => {
		expect(normalizeLogicalFileKey("qlegal-sessions", "commission-hearings/room-1/123.mp4")).toBe(
			"commission-hearings/room-1/123.mp4"
		)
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

	it("returns an http URL for a local disk object", async () => {
		const adapter = new DiskFileStorageAdapter("/tmp/qlegal-test-storage", {
			publicBaseUrl: "http://127.0.0.1:3080",
			signingSecret: "dev-only-local-disk-signing-key",
		})
		const url = await adapter.getSignedGetUrl({
			bucket: "qlegal-documents",
			key: "org/deed.pdf",
			expiresSeconds: 60,
		})
		expect(url.startsWith("http://127.0.0.1:3080/api/v1/files/local-object?token=")).toBe(true)
		expect(url.startsWith("file:")).toBe(false)
	})

	it("refuses local disk outside development when the signing secret is unset", () => {
		const previous = process.env.NODE_ENV
		process.env.NODE_ENV = "test"
		try {
			expect(() =>
				createFileStorageAdapter({
					NODE_ENV: "test",
					LOCAL_FILE_STORAGE_DIR: "/tmp/qlegal-test-storage",
				} as never)
			).toThrow(/LOCAL_DISK_SIGNING_SECRET is required when NODE_ENV is test/)
		} finally {
			if (previous === undefined) delete process.env.NODE_ENV
			else process.env.NODE_ENV = previous
		}
	})

	it("uses local disk in test when the signing secret is set", () => {
		const adapter = createFileStorageAdapter({
			NODE_ENV: "test",
			LOCAL_DISK_SIGNING_SECRET: "explicit-test-secret",
			LOCAL_FILE_STORAGE_DIR: "/tmp/qlegal-test-storage",
		} as never)

		expect(adapter).toBeInstanceOf(DiskFileStorageAdapter)
	})

	it("falls back to disk when the raw NODE_ENV is development and the secret is unset", () => {
		const previous = process.env.NODE_ENV
		process.env.NODE_ENV = "development"
		try {
			const adapter = createFileStorageAdapter({
				NODE_ENV: "test",
				LOCAL_FILE_STORAGE_DIR: "/tmp/qlegal-test-storage",
			} as never)
			expect(adapter).toBeInstanceOf(DiskFileStorageAdapter)
		} finally {
			process.env.NODE_ENV = previous
		}
	})

	it.each([undefined, "", "   ", "test", "production", "staging"] as const)(
		"fails closed when raw NODE_ENV is %j even if the parsed env says development",
		nodeEnv => {
			const previous = process.env.NODE_ENV
			if (nodeEnv === undefined) delete process.env.NODE_ENV
			else process.env.NODE_ENV = nodeEnv
			try {
				expect(() =>
					createFileStorageAdapter({
						NODE_ENV: "development",
						LOCAL_FILE_STORAGE_DIR: "/tmp/qlegal-test-storage",
					} as never)
				).toThrow(/LOCAL_DISK_SIGNING_SECRET is required when NODE_ENV is/)
			} finally {
				if (previous === undefined) delete process.env.NODE_ENV
				else process.env.NODE_ENV = previous
			}
		}
	)

	it("requires S3 credentials in production", () => {
		expect(() =>
			createFileStorageAdapter({
				NODE_ENV: "production",
			} as never)
		).toThrow(/S3 storage is required in production/)
	})

	it("describes S3 by bucket name and disk by its root", () => {
		expect(
			describeFileStorage({
				S3_ACCESS_KEY_ID: "AKIAEXAMPLE",
				S3_SECRET_ACCESS_KEY: "secret",
				S3_BUCKET_NAME: "quanbylegal-prod-example",
			} as never)
		).toBe("S3 bucket quanbylegal-prod-example")

		expect(
			describeFileStorage({
				LOCAL_FILE_STORAGE_DIR: "/tmp/qlegal-test-storage",
			} as never)
		).toBe("local disk /tmp/qlegal-test-storage")
	})
})

describe("DiskFileStorageAdapter.deleteObject", () => {
	it("removes the object and its metadata, and ignores a missing object", async () => {
		const { mkdtemp, writeFile, readdir, rm } = await import("node:fs/promises")
		const { tmpdir } = await import("node:os")
		const { join } = await import("node:path")
		const root = await mkdtemp(join(tmpdir(), "t007-disk-"))
		try {
			const source = join(root, "source.pdf")
			await writeFile(source, "%PDF-1.4 test")
			// deleteObject is about tenant isolation, not signed URLs; the adapter
			// now requires a signing secret outside development, so hand it a test
			// one rather than relaxing that requirement.
			const adapter = new DiskFileStorageAdapter(root, {
				publicBaseUrl: "http://127.0.0.1:3080",
				signingSecret: "dev-only-local-disk-signing-key",
			})
			await adapter.putObjectFromFile({
				bucket: "qlegal-documents",
				key: "sub_1/certs/a.pdf",
				subOrgId: "sub_1",
				filePath: source,
				contentType: "application/pdf",
			})
			expect(await readdir(join(root, "qlegal-documents", "sub_1", "certs"))).toHaveLength(2)
			const target = {
				bucket: "qlegal-documents",
				key: "sub_1/certs/a.pdf",
				subOrgId: "sub_1",
			} as const
			await adapter.deleteObject(target)
			expect(await readdir(join(root, "qlegal-documents", "sub_1", "certs"))).toHaveLength(0)
			await expect(adapter.deleteObject(target)).resolves.toBeUndefined()
		} finally {
			await rm(root, { recursive: true, force: true })
		}
	})

	it("refuses a key outside the caller's tenant and leaves the object in place", async () => {
		const { mkdtemp, writeFile, readdir, rm } = await import("node:fs/promises")
		const { tmpdir } = await import("node:os")
		const { join } = await import("node:path")
		const root = await mkdtemp(join(tmpdir(), "t007-disk-"))
		try {
			const source = join(root, "source.pdf")
			await writeFile(source, "%PDF-1.4 test")
			// deleteObject is about tenant isolation, not signed URLs; the adapter
			// now requires a signing secret outside development, so hand it a test
			// one rather than relaxing that requirement.
			const adapter = new DiskFileStorageAdapter(root, {
				publicBaseUrl: "http://127.0.0.1:3080",
				signingSecret: "dev-only-local-disk-signing-key",
			})
			await adapter.putObjectFromFile({
				bucket: "qlegal-documents",
				key: "sub_1/certs/a.pdf",
				subOrgId: "sub_1",
				filePath: source,
				contentType: "application/pdf",
			})
			await expect(
				adapter.deleteObject({
					bucket: "qlegal-documents",
					key: "sub_1/certs/a.pdf",
					subOrgId: "sub_2",
				})
			).rejects.toThrow(/tenant-owned/)
			expect(await readdir(join(root, "qlegal-documents", "sub_1", "certs"))).toHaveLength(2)
		} finally {
			await rm(root, { recursive: true, force: true })
		}
	})
})
