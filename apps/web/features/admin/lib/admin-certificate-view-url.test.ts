import { describe, expect, it } from "vitest"

import { adminCertificateViewHref } from "./admin-certificate-view-url"

describe("adminCertificateViewHref", () => {
	it("uses stored file objects before QLearn certificate links", () => {
		expect(
			adminCertificateViewHref({
				apiBase: "http://localhost:3000/api",
				userId: "user-1",
				certificateId: "QLRN-2026-ABC123",
				fileObjectId: "file-1",
			})
		).toBe("http://localhost:3000/api/v1/files/file-1")
	})

	it("uses the admin session proxy for QLearn certificate numbers", () => {
		expect(
			adminCertificateViewHref({
				apiBase: "http://localhost:3000/api",
				userId: "user-1",
				certificateId: "QLRN-2026-ABC123",
			})
		).toBe(
			"http://localhost:3000/api/v1/integration/lms/training/certificate/admin/user-1/download"
		)
	})

	it("does not offer a QLearn link for non-QLearn certificate IDs", () => {
		expect(
			adminCertificateViewHref({
				apiBase: "http://localhost:3000/api",
				userId: "user-1",
				certificateId: "QL-LMS-DEV-ABC123",
			})
		).toBeUndefined()
	})
})
