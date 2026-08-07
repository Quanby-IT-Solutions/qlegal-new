import { describe, expect, it } from "vitest"

import {
	isSafariVersionBelow,
	parseSafariVersion,
	shouldBlockLegacySafari,
} from "./safari-version"

describe("safari-version", () => {
	it("parses desktop Safari 14.1", () => {
		const ua =
			"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.1 Safari/605.1.15"
		expect(parseSafariVersion(ua)).toEqual({ major: 14, minor: 1 })
		expect(shouldBlockLegacySafari(ua)).toBe(true)
	})

	it("allows Safari 15.1", () => {
		const ua =
			"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.1 Safari/605.1.15"
		expect(parseSafariVersion(ua)).toEqual({ major: 15, minor: 1 })
		expect(shouldBlockLegacySafari(ua)).toBe(false)
	})

	it("blocks iOS Safari 14 via Version token", () => {
		const ua =
			"Mozilla/5.0 (iPhone; CPU iPhone OS 14_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0 Mobile/15E148 Safari/604.1"
		expect(shouldBlockLegacySafari(ua)).toBe(true)
	})

	it("ignores desktop Chrome", () => {
		const ua =
			"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
		expect(parseSafariVersion(ua)).toBeNull()
		expect(shouldBlockLegacySafari(ua)).toBe(false)
	})

	it("compares versions", () => {
		expect(isSafariVersionBelow({ major: 15, minor: 0 }, { major: 15, minor: 1 })).toBe(true)
		expect(isSafariVersionBelow({ major: 15, minor: 1 }, { major: 15, minor: 1 })).toBe(false)
		expect(isSafariVersionBelow({ major: 16, minor: 0 }, { major: 15, minor: 1 })).toBe(false)
	})
})
