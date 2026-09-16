import { describe, expect, it } from "vitest"

import {
	DOCUMENT_UPLOAD_LIMIT_BASE_MB,
	DOCUMENT_UPLOAD_LIMIT_MAX_MB,
	DOCUMENT_UPLOAD_LIMIT_MID_MB,
	bytesForUploadLimitMb,
	resolveUploadLimitUpgradePricePhp,
	uploadLimitUpgradeOptions,
} from "./document-upload-limit.js"

describe("document-upload-limit", () => {
	it("prices the ladder 15→25=50, 25→50=50, 15→50=100", () => {
		expect(
			resolveUploadLimitUpgradePricePhp(DOCUMENT_UPLOAD_LIMIT_BASE_MB, DOCUMENT_UPLOAD_LIMIT_MID_MB)
		).toBe(50)
		expect(
			resolveUploadLimitUpgradePricePhp(DOCUMENT_UPLOAD_LIMIT_MID_MB, DOCUMENT_UPLOAD_LIMIT_MAX_MB)
		).toBe(50)
		expect(
			resolveUploadLimitUpgradePricePhp(DOCUMENT_UPLOAD_LIMIT_BASE_MB, DOCUMENT_UPLOAD_LIMIT_MAX_MB)
		).toBe(100)
	})

	it("rejects downgrades and no-ops", () => {
		expect(resolveUploadLimitUpgradePricePhp(25, 15)).toBeNull()
		expect(resolveUploadLimitUpgradePricePhp(50, 50)).toBeNull()
		expect(resolveUploadLimitUpgradePricePhp(50, 25)).toBeNull()
	})

	it("lists available options from current tier", () => {
		expect(uploadLimitUpgradeOptions(15)).toEqual([
			{ targetLimitMb: 25, amountPhp: 50 },
			{ targetLimitMb: 50, amountPhp: 100 },
		])
		expect(uploadLimitUpgradeOptions(25)).toEqual([{ targetLimitMb: 50, amountPhp: 50 }])
		expect(uploadLimitUpgradeOptions(50)).toEqual([])
	})

	it("converts MB to bytes", () => {
		expect(bytesForUploadLimitMb(15)).toBe(15 * 1024 * 1024)
		expect(bytesForUploadLimitMb(25)).toBe(25 * 1024 * 1024)
		expect(bytesForUploadLimitMb(50)).toBe(50 * 1024 * 1024)
	})
})
