import { describe, expect, it } from "vitest"

import { resolveIenEnpCeremonyTarget } from "./ien-enp-ceremony-target"

const base = {
	projectId: "qs-1",
	liveQsign: true,
	appointmentId: "apt-1",
	documentFileId: "doc-1",
	enpProfileId: "enp-1",
	notarySignerId: "signer-notary",
}

describe("resolveIenEnpCeremonyTarget (T-012)", () => {
	it("opens the meeting-scope copy for a live QSign document after Prepare", () => {
		expect(resolveIenEnpCeremonyTarget(base)).toEqual({
			status: "ready",
			scope: { kind: "meeting", appointmentId: "apt-1", documentFileObjectId: "doc-1" },
			fieldOwnerId: "enp-1",
		})
	})

	it.each([
		["the document id", { documentFileId: null }],
		["the ENP profile", { enpProfileId: undefined }],
	])("waits instead of falling back to the quicksign copy while %s is loading", (_label, gap) => {
		expect(resolveIenEnpCeremonyTarget({ ...base, ...gap })).toEqual({ status: "loading" })
	})

	it("keeps the quicksign copy before Prepare (no appointment yet)", () => {
		expect(resolveIenEnpCeremonyTarget({ ...base, appointmentId: null })).toEqual({
			status: "ready",
			scope: { kind: "quicksign", quicksignProjectId: "qs-1" },
			fieldOwnerId: "signer-notary",
		})
	})

	it("keeps the quicksign copy for a pre-signed document, even when linked", () => {
		expect(resolveIenEnpCeremonyTarget({ ...base, liveQsign: false })).toEqual({
			status: "ready",
			scope: { kind: "quicksign", quicksignProjectId: "qs-1" },
			fieldOwnerId: "signer-notary",
		})
	})

	it("waits for the notary signer row on the quicksign copy", () => {
		expect(
			resolveIenEnpCeremonyTarget({ ...base, liveQsign: false, notarySignerId: undefined })
		).toEqual({ status: "loading" })
	})
})
