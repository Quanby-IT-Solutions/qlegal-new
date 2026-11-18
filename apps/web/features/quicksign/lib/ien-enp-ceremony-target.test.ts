import { describe, expect, it } from "vitest"

import { isIenSinglePlotSession, resolveIenEnpCeremonyTarget } from "./ien-enp-ceremony-target"

const base = {
	projectId: "qs-1",
	projectLoaded: true,
	liveQsign: true,
	appointmentId: "apt-1",
	sessionMode: "in_person",
	plotCompletedAt: "2026-11-18T03:00:00.000Z",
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
	it("opens the meeting-scope copy for a live IEN QSign document that is linked and plotted", () => {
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
		["an IEN document whose plot was cleared before Send", { plotCompletedAt: null }],
		["an IEN document not yet plotted", { plotCompletedAt: undefined }],
		["a plotted REN document", { sessionMode: "remote" }],
	])("keeps the old quicksign copy for %s", (_label, change) => {
		expect(resolveIenEnpCeremonyTarget({ ...base, ...change })).toEqual(quicksignCopy)
	})

	// Rocket: the web target matches the server's qsign-ceremony-scope guard exactly, which
	// refuses the quicksign copy only for IEN with an appointmentId AND plotCompletedAt.
	it.each([
		[true, "apt-1", "2026-11-18T03:00:00.000Z", "meeting"],
		[true, "apt-1", null, "quicksign"],
		[true, null, "2026-11-18T03:00:00.000Z", "quicksign"],
		[false, "apt-1", "2026-11-18T03:00:00.000Z", "quicksign"],
	] as const)(
		"matches the server guard (IEN %s, appointment %s, plot %s) -> %s",
		(ien, appointmentId, plotCompletedAt, kind) => {
			const target = resolveIenEnpCeremonyTarget({
				...base,
				sessionMode: ien ? "in_person" : "remote",
				appointmentId,
				plotCompletedAt,
			})
			expect(target.status === "ready" && target.scope.kind).toBe(kind)
		}
	)

	// Rocket: nothing is decided (no quicksign fallback) until the project itself has loaded.
	it.each([
		["an IEN document", {}],
		["a REN document", { sessionMode: "remote" }],
		["an unlinked document", { appointmentId: null }],
	])("waits while the project is still loading, for %s", (_label, change) => {
		expect(resolveIenEnpCeremonyTarget({ ...base, ...change, projectLoaded: false })).toEqual({
			status: "loading",
		})
	})

	// F5: a failed appointment or profile query is an error (Retry), not an endless wait.
	it.each([
		["the session mode", { sessionMode: undefined }],
		["the ENP profile", { enpProfileId: undefined }],
	])("reports an error instead of loading forever when %s failed to load", (_label, gap) => {
		expect(resolveIenEnpCeremonyTarget({ ...base, ...gap, loadError: true })).toEqual({
			status: "error",
		})
	})

	// R1: a failed project query (e.g. right after Finalize) is an error with Retry, not loading.
	it("reports an error when the project query failed before the project loaded", () => {
		expect(
			resolveIenEnpCeremonyTarget({ ...base, projectLoaded: false, projectLoadError: true })
		).toEqual({ status: "error" })
		expect(resolveIenEnpCeremonyTarget({ ...base, projectLoaded: false })).toEqual({
			status: "loading",
		})
		// A failed refetch while the project is already loaded does not block the target.
		expect(resolveIenEnpCeremonyTarget({ ...base, projectLoadError: true }).status).toBe("ready")
	})

	it("ignores a failed query once the target does not need it", () => {
		expect(resolveIenEnpCeremonyTarget({ ...base, loadError: true }).status).toBe("ready")
		expect(
			resolveIenEnpCeremonyTarget({ ...base, plotCompletedAt: null, loadError: true })
		).toEqual(quicksignCopy)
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
