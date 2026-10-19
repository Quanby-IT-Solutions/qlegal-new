import { describe, expect, it } from "vitest"

import {
	bytesForUploadLimitMb,
	DOCUMENT_UPLOAD_LIMIT_BASE_MB,
	normalizeDocumentUploadLimitMb,
} from "./document-upload-limit.js"

describe("document-upload-limit", () => {
	it("defaults to 25MB and maps the legacy 15MB tier to 25MB", () => {
		expect(DOCUMENT_UPLOAD_LIMIT_BASE_MB).toBe(25)
		expect(normalizeDocumentUploadLimitMb(undefined)).toBe(25)
		expect(normalizeDocumentUploadLimitMb(15)).toBe(25)
		expect(normalizeDocumentUploadLimitMb(25)).toBe(25)
		expect(normalizeDocumentUploadLimitMb(50)).toBe(50)
	})

	it("converts MB to bytes", () => {
		expect(bytesForUploadLimitMb(25)).toBe(25 * 1024 * 1024)
		expect(bytesForUploadLimitMb(50)).toBe(50 * 1024 * 1024)
	})
})
