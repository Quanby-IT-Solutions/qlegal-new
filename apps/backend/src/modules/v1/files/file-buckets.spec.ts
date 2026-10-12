import { BadRequestException, PayloadTooLargeException } from "@nestjs/common"

import {
	assertFileSizeForBucket,
	assertFileSizeForPurpose,
	assertMimeAllowedForBucket,
	assertMimeAllowedForPurpose,
	assertPurposeForBucket,
	PROFILE_PHOTO_MAX_BYTES,
	VOID_REQUEST_ATTACHMENT_MAX_BYTES,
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

	it("refuses a signable document the signing provider would reject", () => {
		// The whole defect: the bucket allowed 50MB and DocuSign refuses over 25MB, so the
		// platform accepted documents it could never notarise — and said so only at
		// `createEnvelope`, mid-session, as a bare 413.
		expect(() => assertFileSizeForPurpose("qs_original", 30 * 1024 * 1024)).toThrow(
			/30\.0 MB.*25\.0 MB.*Compress/s
		)
		expect(() => assertFileSizeForPurpose("appointment_attachment", 30 * 1024 * 1024)).toThrow(
			PayloadTooLargeException
		)
	})

	it("leaves a signable document under the limit alone", () => {
		expect(() => assertFileSizeForPurpose("qs_original", 24 * 1024 * 1024)).not.toThrow()
	})

	it("does not shrink purposes that never reach a signing provider", () => {
		// Capping the bucket to fix signing would have taken 25MB off uploads that have
		// nothing to do with it.
		expect(() => assertFileSizeForPurpose("compliance_export", 40 * 1024 * 1024)).not.toThrow()
		expect(() => assertFileSizeForPurpose("session_recording", 40 * 1024 * 1024)).not.toThrow()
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

	it("allows void request attachments in the documents bucket, PDF only", () => {
		expect(() =>
			assertPurposeForBucket("qlegal-documents", "void_request_attachment")
		).not.toThrow()
		expect(() =>
			assertMimeAllowedForPurpose("void_request_attachment", "application/pdf")
		).not.toThrow()
		expect(() => assertMimeAllowedForPurpose("void_request_attachment", "image/png")).toThrow(
			BadRequestException
		)
	})

	it("caps void request attachments at 10MB", () => {
		expect(() =>
			assertFileSizeForPurpose("void_request_attachment", VOID_REQUEST_ATTACHMENT_MAX_BYTES)
		).not.toThrow()
		expect(() =>
			assertFileSizeForPurpose("void_request_attachment", VOID_REQUEST_ATTACHMENT_MAX_BYTES + 1)
		).toThrow(PayloadTooLargeException)
	})

	it("allows raster profile photos up to 5MB and rejects SVG", () => {
		expect(() => assertPurposeForBucket("qlegal-documents", "profile_photo")).not.toThrow()
		expect(() => assertMimeAllowedForPurpose("profile_photo", "image/jpeg")).not.toThrow()
		expect(() => assertMimeAllowedForPurpose("profile_photo", "image/webp")).not.toThrow()
		expect(() => assertMimeAllowedForPurpose("profile_photo", "image/svg+xml")).toThrow(
			BadRequestException
		)
		expect(() => assertFileSizeForPurpose("profile_photo", PROFILE_PHOTO_MAX_BYTES)).not.toThrow()
		expect(() => assertFileSizeForPurpose("profile_photo", PROFILE_PHOTO_MAX_BYTES + 1)).toThrow(
			PayloadTooLargeException
		)
	})
})
