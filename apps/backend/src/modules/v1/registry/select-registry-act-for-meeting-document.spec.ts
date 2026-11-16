import {
	parseDocumentFileObjectId,
	rewriteRegistryActFileMarker,
	selectRegistryActRowForMeetingDocument,
} from "./select-registry-act-for-meeting-document"

function act(partial: {
	description: string | null
	title?: string
	documentUrl?: string | null
	feePhp?: number | null
	parties?: { name: string; role: string }[]
	entryNumber?: string | null
	completionStatus?: string | null
	incompleteReason?: string | null
}) {
	return {
		description: partial.description,
		title: partial.title ?? "Document",
		documentUrl: partial.documentUrl ?? null,
		feePhp: partial.feePhp ?? 500,
		parties: partial.parties ?? [{ name: "Alice", role: "principal" }],
		entryNumber: partial.entryNumber ?? null,
		completionStatus: partial.completionStatus ?? "completed",
		incompleteReason: partial.incompleteReason ?? null,
	}
}

describe("parseDocumentFileObjectId", () => {
	it("reads the qlegal-file segment from a pipe-separated description", () => {
		const fileA = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
		expect(
			parseDocumentFileObjectId(`qlegal-dc:proj|qlegal-file:${fileA}|qlegal-mode:live`)
		).toBe(fileA)
	})
})

describe("rewriteRegistryActFileMarker", () => {
	const oldId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
	const newId = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"

	it("rewrites only the file marker and preserves other segments", () => {
		expect(
			rewriteRegistryActFileMarker(
				`qlegal-dc:proj|qlegal-file:${oldId}|qlegal-mode:live`,
				oldId,
				newId
			)
		).toBe(`qlegal-dc:proj|qlegal-file:${newId}|qlegal-mode:live`)
	})

	it("creates a bare file marker when description is empty", () => {
		expect(rewriteRegistryActFileMarker(null, oldId, newId)).toBe(`qlegal-file:${newId}`)
	})

	it("leaves descriptions alone when the from id is not present", () => {
		const description = `qlegal-file:${newId}`
		expect(rewriteRegistryActFileMarker(description, oldId, newId)).toBe(description)
	})
})

describe("selectRegistryActRowForMeetingDocument", () => {
	it("matches each document to its own act in a multi-document meeting", () => {
		const fileA = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
		const fileB = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"
		const rows = [
			act({ description: `qlegal-dc:projA|qlegal-file:${fileA}` }),
			act({ description: `qlegal-dc:projB|qlegal-file:${fileB}` }),
		]

		expect(selectRegistryActRowForMeetingDocument(rows, fileA)).toBe(rows[0])
		expect(selectRegistryActRowForMeetingDocument(rows, fileB)).toBe(rows[1])
	})

	it("does not reuse the only existing act for a different file (multi-doc overwrite bug)", () => {
		const fileA = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
		const fileB = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"
		const rows = [act({ description: `qlegal-dc:projA|qlegal-file:${fileA}` })]

		expect(selectRegistryActRowForMeetingDocument(rows, fileA)).toBe(rows[0])
		expect(selectRegistryActRowForMeetingDocument(rows, fileB)).toBeNull()
	})

	it("allows claiming a single unresolved stamp with no file marker", () => {
		const fileA = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
		const rows = [
			act({
				description: null,
				title: "Document pending notarization",
				feePhp: null,
				parties: [{ name: "Pending", role: "principal" }],
			}),
		]

		expect(selectRegistryActRowForMeetingDocument(rows, fileA)).toBe(rows[0])
	})

	it("reuses an incomplete reserved shell by entry number after a file replace", () => {
		const oldFile = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
		const newFile = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"
		const entry = "179-113-11-2026"
		const rows = [
			act({
				description: `qlegal-file:${oldFile}`,
				title: "notarials-spa.pdf",
				feePhp: null,
				parties: [],
				entryNumber: entry,
				completionStatus: "incomplete",
				incompleteReason: "Awaiting notarization session",
			}),
		]

		expect(
			selectRegistryActRowForMeetingDocument(rows, newFile, {
				edstEntryNumber: entry,
				liveFileObjectIds: [newFile],
			})
		).toBe(rows[0])
	})

	it("does not steal another live document's incomplete act via entry number", () => {
		const fileA = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
		const fileB = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"
		const entry = "179-113-11-2026"
		const rows = [
			act({
				description: `qlegal-file:${fileA}`,
				feePhp: null,
				parties: [],
				entryNumber: entry,
				completionStatus: "incomplete",
				incompleteReason: "Awaiting notarization session",
			}),
		]

		expect(
			selectRegistryActRowForMeetingDocument(rows, fileB, {
				edstEntryNumber: entry,
				liveFileObjectIds: [fileA, fileB],
			})
		).toBeNull()
	})

	it("ignores void acts for entry-number fallback", () => {
		const oldFile = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
		const newFile = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"
		const entry = "179-113-11-2026"
		const rows = [
			act({
				description: `qlegal-file:${oldFile}`,
				feePhp: null,
				parties: [],
				entryNumber: entry,
				completionStatus: "void",
				incompleteReason: "Awaiting notarization session",
			}),
		]

		expect(
			selectRegistryActRowForMeetingDocument(rows, newFile, {
				edstEntryNumber: entry,
				liveFileObjectIds: [newFile],
			})
		).toBeNull()
	})
})
