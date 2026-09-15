import { BadRequestException } from "@nestjs/common"

import {
	assertMeetingDocumentRequestTotalBytes,
	MEETING_DOCUMENT_REQUEST_MAX_BYTES,
	requestMaxBytesForLimitMb,
} from "@/modules/v1/files/file-buckets"

describe("requestMaxBytesForLimitMb", () => {
	it("defaults free tier to 15MB", () => {
		expect(MEETING_DOCUMENT_REQUEST_MAX_BYTES).toBe(15 * 1024 * 1024)
		expect(requestMaxBytesForLimitMb(15)).toBe(15 * 1024 * 1024)
	})

	it("maps mid and max tiers", () => {
		expect(requestMaxBytesForLimitMb(25)).toBe(25 * 1024 * 1024)
		expect(requestMaxBytesForLimitMb(50)).toBe(50 * 1024 * 1024)
	})
})

describe("assertMeetingDocumentRequestTotalBytes", () => {
	it("allows totals within the current tier", () => {
		expect(() =>
			assertMeetingDocumentRequestTotalBytes(15 * 1024 * 1024, requestMaxBytesForLimitMb(15))
		).not.toThrow()
		expect(() =>
			assertMeetingDocumentRequestTotalBytes(20 * 1024 * 1024, requestMaxBytesForLimitMb(25))
		).not.toThrow()
	})

	it("rejects totals over the free 15MB cap", () => {
		expect(() =>
			assertMeetingDocumentRequestTotalBytes(15 * 1024 * 1024 + 1, requestMaxBytesForLimitMb(15))
		).toThrow(BadRequestException)
		expect(() =>
			assertMeetingDocumentRequestTotalBytes(15 * 1024 * 1024 + 1, requestMaxBytesForLimitMb(15))
		).toThrow(/15MB/)
	})

	it("rejects over mid tier but accepts under paid 25MB", () => {
		expect(() =>
			assertMeetingDocumentRequestTotalBytes(16 * 1024 * 1024, requestMaxBytesForLimitMb(15))
		).toThrow(/15MB/)
		expect(() =>
			assertMeetingDocumentRequestTotalBytes(16 * 1024 * 1024, requestMaxBytesForLimitMb(25))
		).not.toThrow()
	})
})
