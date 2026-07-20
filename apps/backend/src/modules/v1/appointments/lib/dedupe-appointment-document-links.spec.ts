import {
	dedupeAppointmentDocumentLinksByContent,
	dedupeFileObjectIdsByContent,
	type AppointmentDocumentLinkRow,
} from "./dedupe-appointment-document-links"

function createLink(overrides?: Partial<AppointmentDocumentLinkRow>): AppointmentDocumentLinkRow {
	return {
		fileObjectId: "file-1",
		sha256: "abc123",
		displayName: "Doc.pdf",
		linkedAt: new Date("2026-01-01T00:00:00.000Z"),
		...overrides,
	}
}

describe("dedupeAppointmentDocumentLinksByContent", () => {
	it("keeps one link per sha256", () => {
		const links = [
			createLink({
				fileObjectId: "a",
				sha256: "hash-1",
				displayName: "First.pdf",
				linkedAt: new Date("2026-01-01T00:00:00.000Z"),
			}),
			createLink({
				fileObjectId: "b",
				sha256: "hash-1",
				displayName: "Duplicate.pdf",
				linkedAt: new Date("2026-01-02T00:00:00.000Z"),
			}),
			createLink({
				fileObjectId: "c",
				sha256: "hash-2",
				displayName: "Other.pdf",
				linkedAt: new Date("2026-01-03T00:00:00.000Z"),
			}),
		]

		const result = dedupeAppointmentDocumentLinksByContent(links)

		expect(result).toHaveLength(2)
		expect(result.map(r => r.fileObjectId)).toEqual(["c", "a"])
	})

	it("falls back to file id when sha256 is blank", () => {
		const links = [
			createLink({ fileObjectId: "a", sha256: "   ", displayName: "A.pdf" }),
			createLink({ fileObjectId: "b", sha256: "", displayName: "B.pdf" }),
		]

		const result = dedupeAppointmentDocumentLinksByContent(links)

		expect(result).toHaveLength(2)
		expect(result.map(r => r.fileObjectId).sort()).toEqual(["a", "b"])
	})

	it("prefers a named link over an unnamed duplicate", () => {
		const unnamed = createLink({
			fileObjectId: "unnamed",
			sha256: "same",
			displayName: "  ",
			linkedAt: new Date("2026-01-01T00:00:00.000Z"),
		})
		const named = createLink({
			fileObjectId: "named",
			sha256: "same",
			displayName: "Named.pdf",
			linkedAt: new Date("2026-01-02T00:00:00.000Z"),
		})

		expect(dedupeAppointmentDocumentLinksByContent([unnamed, named])).toEqual([named])
	})

	it("keeps the first named link when a later duplicate is also named", () => {
		const first = createLink({
			fileObjectId: "first",
			sha256: "same",
			displayName: "First.pdf",
			linkedAt: new Date("2026-01-01T00:00:00.000Z"),
		})
		const second = createLink({
			fileObjectId: "second",
			sha256: "same",
			displayName: "Second.pdf",
			linkedAt: new Date("2026-01-02T00:00:00.000Z"),
		})

		expect(dedupeAppointmentDocumentLinksByContent([first, second])).toEqual([first])
	})

	it("sorts results by linkedAt descending", () => {
		const older = createLink({
			fileObjectId: "old",
			sha256: "h1",
			linkedAt: new Date("2026-01-01T00:00:00.000Z"),
		})
		const newer = createLink({
			fileObjectId: "new",
			sha256: "h2",
			linkedAt: new Date("2026-02-01T00:00:00.000Z"),
		})

		expect(
			dedupeAppointmentDocumentLinksByContent([older, newer]).map(r => r.fileObjectId)
		).toEqual(["new", "old"])
	})

	it("returns an empty array for empty input", () => {
		expect(dedupeAppointmentDocumentLinksByContent([])).toEqual([])
	})
})

describe("dedupeFileObjectIdsByContent", () => {
	it("keeps one id per sha256 in first-seen order", () => {
		const metaById = new Map([
			["a", { id: "a", sha256: "hash-1" }],
			["b", { id: "b", sha256: "hash-1" }],
			["c", { id: "c", sha256: "hash-2" }],
		])

		expect(dedupeFileObjectIdsByContent(["a", "b", "c"], metaById)).toEqual(["a", "c"])
	})

	it("falls back to id key when meta or hash is missing", () => {
		const metaById = new Map([["a", { id: "a", sha256: "   " }]])

		expect(dedupeFileObjectIdsByContent(["a", "b"], metaById)).toEqual(["a", "b"])
	})

	it("replaces unnamed id with a named duplicate", () => {
		const metaById = new Map([
			["a", { id: "a", sha256: "same" }],
			["b", { id: "b", sha256: "same" }],
		])
		const displayNameById = new Map<string, string | null | undefined>([
			["a", null],
			["b", "Named.pdf"],
		])

		expect(dedupeFileObjectIdsByContent(["a", "b"], metaById, displayNameById)).toEqual(["b"])
	})

	it("keeps first named id when later duplicate is also named", () => {
		const metaById = new Map([
			["a", { id: "a", sha256: "same" }],
			["b", { id: "b", sha256: "same" }],
		])
		const displayNameById = new Map([
			["a", "A.pdf"],
			["b", "B.pdf"],
		])

		expect(dedupeFileObjectIdsByContent(["a", "b"], metaById, displayNameById)).toEqual(["a"])
	})

	it("returns empty array for empty input", () => {
		expect(dedupeFileObjectIdsByContent([], new Map())).toEqual([])
	})
})
