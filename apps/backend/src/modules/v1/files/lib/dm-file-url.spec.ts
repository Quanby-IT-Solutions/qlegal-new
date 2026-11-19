import { dmFileUrlObjectId, dmFileUrlSqlPattern } from "./dm-file-url"

describe("dmFileUrlObjectId", () => {
	it.each([
		["http://localhost:3001/api/v1/files/abc-123", "abc-123"],
		["https://api.qlegal.ph/v1/files/abc-123?variant=signed", "abc-123"],
		["https://api.qlegal.ph/v1/files/abc-123/", "abc-123"],
		["https://api.qlegal.ph/v1/files/a%20b#x", "a b"],
	])("reads %s", (url, id) => {
		expect(dmFileUrlObjectId(url)).toBe(id)
	})

	it.each([
		"https://api.qlegal.ph/files/abc",
		"https://api.qlegal.ph/v1/files/",
		"https://api.qlegal.ph/v1/files/abc/download",
		"https://evil.invalid/x?u=/v1/files/abc",
		"",
	])("rejects %s", url => {
		expect(dmFileUrlObjectId(url)).toBeNull()
	})
})

describe("dmFileUrlSqlPattern", () => {
	const matches = (url: string, id: string) => new RegExp(dmFileUrlSqlPattern(id)).test(url)

	it("matches only the exact id segment", () => {
		expect(matches("http://x/api/v1/files/abc", "abc")).toBe(true)
		expect(matches("http://x/api/v1/files/abc?variant=signed", "abc")).toBe(true)
		expect(matches("http://x/api/v1/files/abcd", "abc")).toBe(false)
		expect(matches("http://x/api/files/abc", "abc")).toBe(false)
	})

	it("treats metacharacters in an id literally", () => {
		expect(matches("http://x/v1/files/a.c", "a.c")).toBe(true)
		expect(matches("http://x/v1/files/abc", "a.c")).toBe(false)
		expect(matches("http://x/v1/files/a_c", "a%c")).toBe(false)
	})
})
