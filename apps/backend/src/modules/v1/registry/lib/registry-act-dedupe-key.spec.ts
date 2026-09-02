import { registryActDedupeKey } from "./registry-act-dedupe-key"

describe("registryActDedupeKey", () => {
	const appointmentId = "apt-1"
	const fileId = "file-abc"
	const description = `qlegal-dc:BiA440UVe5Rkb9W|qlegal-file:${fileId}`

	it("groups same appointment document even when NRIDs differ (recreated DC project)", () => {
		const keyA = registryActDedupeKey({
			id: "act-a",
			appointmentId,
			scExternalRef: "NRID-6a974883c3cf",
			description: `qlegal-dc:yliiWYWaBDURMNk|qlegal-file:${fileId}`,
		})
		const keyB = registryActDedupeKey({
			id: "act-b",
			appointmentId,
			scExternalRef: "NRID-6a97487dc3cf",
			description,
		})
		expect(keyA).toBe(`apt-file:${appointmentId}:${fileId}`)
		expect(keyB).toBe(keyA)
	})

	it("falls back to file-only key without appointment", () => {
		const key = registryActDedupeKey({
			id: "act-x",
			appointmentId: null,
			scExternalRef: "NRID-live-1",
			description: `qlegal-dc:proj|qlegal-file:${fileId}`,
		})
		expect(key).toBe(`file:${fileId}`)
	})

	it("uses NRID when no file marker is present", () => {
		const key = registryActDedupeKey({
			id: "act-y",
			appointmentId: null,
			scExternalRef: "NRID-only-row",
			description: "manual entry",
		})
		expect(key).toBe("nrid:NRID-only-row")
	})
})
