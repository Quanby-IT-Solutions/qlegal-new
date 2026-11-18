import { describe, expect, it } from "vitest"

import { isIenSinglePlotSession, resolveIenEnpCeremonyTarget } from "./ien-enp-ceremony-target"

const base = {
	projectId: "qs-1",
	liveQsign: true,
	appointmentId: "apt-1",
	sessionMode: "in_person",
	documentFileId: "doc-1",
	enpProfileId: "enp-1",
	notarySignerId: "signer-notary",
}

const quicksignCopy = {
	status: "ready",
	scope: { kind: "quicksign", quicksignProjectId: "qs-1" },
	fieldOwnerId: "signer-notary",
}

describe("resolveIenEnpCeremonyTarget (T-012)", () => {
	it("opens the meeting-scope copy for a live IEN QSign document after Prepare", () => {
		expect(resolveIenEnpCeremonyTarget(base)).toEqual({
			status: "ready",
			scope: { kind: "meeting", appointmentId: "apt-1", documentFileObjectId: "doc-1" },
			fieldOwnerId: "enp-1",
		})
	})

	it.each([
		["the session mode", { sessionMode: undefined }],
		["the document id", { documentFileId: null }],
		["the ENP profile", { enpProfileId: undefined }],
	])("waits instead of falling back to the quicksign copy while %s is loading", (_label, gap) => {
		expect(resolveIenEnpCeremonyTarget({ ...base, ...gap })).toEqual({ status: "loading" })
	})

	it.each([
		["a REN (remote) session", { sessionMode: "remote" }],
		["a hybrid session", { sessionMode: "hybrid" }],
		["a pre-signed document, even when linked", { liveQsign: false }],
		["before Prepare (no appointment yet)", { appointmentId: null }],
	])("keeps the old quicksign copy for %s", (_label, change) => {
		expect(resolveIenEnpCeremonyTarget({ ...base, ...change })).toEqual(quicksignCopy)
	})

	it("keeps the old empty owner when the notary row is not loaded (non-IEN)", () => {
		expect(
			resolveIenEnpCeremonyTarget({ ...base, sessionMode: "remote", notarySignerId: undefined })
		).toEqual({ ...quicksignCopy, fieldOwnerId: "" })
	})
})

describe("isIenSinglePlotSession (T-012)", () => {
	it("is IEN only for a live QSign document in an in-person session", () => {
		expect(isIenSinglePlotSession(true, "in_person")).toBe(true)
		expect(isIenSinglePlotSession(true, "remote")).toBe(false)
		expect(isIenSinglePlotSession(true, "hybrid")).toBe(false)
		expect(isIenSinglePlotSession(true, undefined)).toBe(false)
		expect(isIenSinglePlotSession(false, "in_person")).toBe(false)
	})
})
