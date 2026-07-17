import { selectRegistryActRowForMeetingDocument } from "./select-registry-act-for-meeting-document"

function act(partial: {
	description: string | null
	title?: string
	documentUrl?: string | null
	feePhp?: number | null
	parties?: { name: string; role: string }[]
}) {
	return {
		description: partial.description,
		title: partial.title ?? "Document",
		documentUrl: partial.documentUrl ?? null,
		feePhp: partial.feePhp ?? 500,
		parties: partial.parties ?? [{ name: "Alice", role: "principal" }],
	}
}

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
})
