import {
	depthFromPath,
	enterprisePath,
	isSameOrDescendantPath,
	normalizeEnterprisePath,
} from "./enterprise-tree"

describe("enterprise tree paths", () => {
	it("builds a root and nested path", () => {
		expect(enterprisePath("root", null)).toBe("/root")
		expect(enterprisePath("child", "/root")).toBe("/root/child")
		expect(enterprisePath("leaf", "/root/child")).toBe("/root/child/leaf")
	})

	it("fills a missing path from the id", () => {
		expect(normalizeEnterprisePath(null, "abc")).toBe("/abc")
		expect(normalizeEnterprisePath("  /abc/def  ", "abc")).toBe("/abc/def")
	})

	it("detects descendants and rejects siblings", () => {
		expect(isSameOrDescendantPath("/a", "/a")).toBe(true)
		expect(isSameOrDescendantPath("/a", "/a/b")).toBe(true)
		expect(isSameOrDescendantPath("/a", "/ab")).toBe(false)
		expect(isSameOrDescendantPath("/a/b", "/a")).toBe(false)
	})

	it("counts depth from the path", () => {
		expect(depthFromPath("/root")).toBe(0)
		expect(depthFromPath("/root/child")).toBe(1)
		expect(depthFromPath("/root/child/leaf")).toBe(2)
	})
})
