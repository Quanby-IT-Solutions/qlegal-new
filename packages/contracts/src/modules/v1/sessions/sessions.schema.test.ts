import { describe, expect, it } from "vitest"

import { ListMeetingDocumentSignersInputSchema, LobbyCheckResultSchema } from "./sessions.schema"

describe("ListMeetingDocumentSignersInputSchema", () => {
	it("accepts boolean awaitDoconchainSync", () => {
		expect(
			ListMeetingDocumentSignersInputSchema.safeParse({
				meetingId: "apt-1",
				documentId: "file-1",
				awaitDoconchainSync: true,
			}).success
		).toBe(true)
	})

	it("coerces GET query-string awaitDoconchainSync=true", () => {
		const parsed = ListMeetingDocumentSignersInputSchema.safeParse({
			meetingId: "apt-1",
			documentId: "file-1",
			awaitDoconchainSync: "true",
		})
		expect(parsed.success).toBe(true)
		if (parsed.success) {
			expect(parsed.data.awaitDoconchainSync).toBe(true)
		}
	})
})

const okBase = {
	kind: "ok" as const,
	sessionRoomId: "room-1",
	livekitRoomName: "lk-1",
	participantRole: "client" as const,
	displayName: "Client",
	appointmentTitle: "Review",
	enpName: "Atty",
}

describe("LobbyCheckResultSchema ok variant", () => {
	it("carries appointmentPurpose", () => {
		const parsed = LobbyCheckResultSchema.parse({ ...okBase, appointmentPurpose: "consultation" })
		expect(parsed).toMatchObject({ kind: "ok", appointmentPurpose: "consultation" })
	})

	it("defaults appointmentPurpose to notarization when the server omits it", () => {
		const parsed = LobbyCheckResultSchema.parse(okBase)
		expect(parsed).toMatchObject({ kind: "ok", appointmentPurpose: "notarization" })
	})

	it("rejects an unknown purpose", () => {
		expect(() => LobbyCheckResultSchema.parse({ ...okBase, appointmentPurpose: "other" })).toThrow()
	})
})
