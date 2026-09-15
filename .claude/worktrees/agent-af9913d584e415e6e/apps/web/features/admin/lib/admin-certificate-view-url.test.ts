import { describe, expect, it } from "vitest"

import { adminCertificateViewHref } from "./admin-certificate-view-url"

describe("adminCertificateViewHref", () => {
	it("uses the admin QLearn proxy by ENP user id even without a stored certificate id", () => {
		expect(
			adminCertificateViewHref({
				apiBase: "http://localhost:3000/api",
				userId: "user-1",
				certificateId: null,
			})
		).toBe(
			"http://localhost:3000/api/v1/integration/lms/training/certificate/admin/user-1/download"
		)
	})

	it("uses the admin session proxy for QLearn certificate numbers", () => {
		expect(
			adminCertificateViewHref({
				apiBase: "http://localhost:3000/api",
				userId: "user-1",
				certificateId: "QLRN-2026-ABC123",
				fileObjectId: "file-1",
			})
		).toBe(
			"http://localhost:3000/api/v1/integration/lms/training/certificate/admin/user-1/download"
		)
	})

	it("falls back to stored file objects when LMS fetch is disabled", () => {
		expect(
			adminCertificateViewHref({
				apiBase: "http://localhost:3000/api",
				userId: "user-1",
				certificateId: null,
				fileObjectId: "file-1",
				allowLmsFetch: false,
			})
		).toBe("http://localhost:3000/api/v1/files/file-1")
	})

	it("returns undefined when neither LMS proxy nor file is available", () => {
		expect(
			adminCertificateViewHref({
				apiBase: "http://localhost:3000/api",
				userId: "",
				certificateId: null,
				allowLmsFetch: false,
			})
		).toBeUndefined()
	})
})
