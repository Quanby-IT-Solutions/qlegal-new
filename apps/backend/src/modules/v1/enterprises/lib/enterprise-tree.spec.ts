import {
	depthFromPath,
	ENTERPRISE_MAX_LEVELS,
	enterprisePath,
	fitsMaxDepth,
	isSameOrDescendantPath,
	levelsFromPath,
	normalizeEnterprisePath,
	rootIdFromPath,
	subtreeExtraLevels,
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

describe("enterprise tree depth (T-014, max 3 levels)", () => {
	it("counts levels and roots", () => {
		expect(levelsFromPath("/a")).toBe(1)
		expect(levelsFromPath("/a/b/c")).toBe(3)
		expect(rootIdFromPath("/a/b/c")).toBe("a")
	})

	it("allows up to three levels", () => {
		expect(fitsMaxDepth(null)).toBe(true)
		expect(fitsMaxDepth("/a")).toBe(true)
		expect(fitsMaxDepth("/a/b")).toBe(true)
		expect(fitsMaxDepth("/a/b/c")).toBe(false)
		expect(ENTERPRISE_MAX_LEVELS).toBe(3)
	})

	it("counts the moved subtree", () => {
		expect(subtreeExtraLevels("/x", [])).toBe(0)
		expect(subtreeExtraLevels("/x", ["/x/y", "/x/y/z", "/other/q/r/s"])).toBe(2)
		expect(fitsMaxDepth("/a", subtreeExtraLevels("/x", ["/x/y"]))).toBe(true)
		expect(fitsMaxDepth("/a/b", subtreeExtraLevels("/x", ["/x/y"]))).toBe(false)
	})
})
