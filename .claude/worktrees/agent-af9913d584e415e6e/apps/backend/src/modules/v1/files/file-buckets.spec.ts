import { BadRequestException, PayloadTooLargeException } from "@nestjs/common"

import {
	assertFileSizeForBucket,
	assertMimeAllowedForBucket,
	assertMimeAllowedForPurpose,
	assertPurposeForBucket,
} from "./file-buckets"

describe("file-buckets", () => {
	it("assertPurposeForBucket rejects mismatched purpose", () => {
		expect(() => assertPurposeForBucket("qlegal-kyc", "session_recording")).toThrow(
			BadRequestException
		)
	})

	it("assertMimeAllowedForBucket allows pdf on kyc", () => {
		expect(() => assertMimeAllowedForBucket("qlegal-kyc", "application/pdf")).not.toThrow()
	})

	it("assertFileSizeForBucket rejects oversize for kyc", () => {
		expect(() => assertFileSizeForBucket("qlegal-kyc", 11 * 1024 * 1024)).toThrow(
			PayloadTooLargeException
		)
	})

	it("allows legal template uploads in the documents bucket", () => {
		expect(() => assertPurposeForBucket("qlegal-documents", "legal_template_upload")).not.toThrow()
	})

	it("allows org logos in the documents bucket", () => {
		expect(() => assertPurposeForBucket("qlegal-documents", "org_logo")).not.toThrow()
	})

	it("rejects non-image MIME types for org logos", () => {
		expect(() => assertMimeAllowedForPurpose("org_logo", "application/pdf")).toThrow(
			BadRequestException
		)
		expect(() => assertMimeAllowedForPurpose("org_logo", "image/png")).not.toThrow()
		expect(() => assertMimeAllowedForPurpose("org_logo", "image/svg+xml")).not.toThrow()
	})

	it("rejects image MIME types for legal template uploads", () => {
		expect(() => assertMimeAllowedForPurpose("legal_template_upload", "image/png")).toThrow(
			BadRequestException
		)
		expect(() =>
			assertMimeAllowedForPurpose("legal_template_upload", "application/pdf")
		).not.toThrow()
		expect(() =>
			assertMimeAllowedForPurpose(
				"legal_template_upload",
				"application/vnd.openxmlformats-officedocument.wordprocessingml.document"
			)
		).not.toThrow()
	})
})
