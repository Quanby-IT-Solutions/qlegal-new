import { db } from "@/common/database/database.client"

import {
	ctcSourceCopyLockedFor,
	isCtcAppointmentLockedForViewer,
	isCtcSourceCopyLockedForViewer,
	isNotarizedRecordLockedByOpenCtc,
} from "./ctc-download-gate"

jest.mock("@repo/db/schema", () => {
	const table = new Proxy({}, { get: (_target, property) => String(property) })
	return {
		appointmentDocuments: table,
		documentReviewRequests: table,
		registryActs: table,
	}
})

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn() },
}))

jest.mock("@/modules/v1/registry/select-registry-act-for-meeting-document", () => ({
	selectRegistryActRowForMeetingDocument: (
		acts: Array<{ id: string; documentFileId?: string }>,
		documentFileId: string
	) => acts.find(act => act.documentFileId === documentFileId) ?? null,
}))

const select = db.select as jest.Mock

/** Queue one `db.select().from().where()` result. */
function queueRows(rows: unknown[]) {
	select.mockReturnValueOnce({
		from: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue(rows) }),
	})
}

beforeEach(() => {
	select.mockReset()
})

describe("ctcSourceCopyLockedFor (RON-201)", () => {
	const review = (ctcStage: string | null) => ({
		clientUserId: "client-1",
		enpUserId: "enp-1",
		ctcStage,
	})

	it.each(["received", "under_review", "approved_awaiting_payment", "paid_ready", "denied", "cancelled"])(
		"locks the principal at %s",
		stage => {
			expect(ctcSourceCopyLockedFor(review(stage), "client-1")).toBe(true)
		}
	)

	it("unlocks the principal once certified and released", () => {
		expect(ctcSourceCopyLockedFor(review("certified_released"), "client-1")).toBe(false)
	})

	it("never locks the originating ENP or another user, or a non-CTC review", () => {
		expect(ctcSourceCopyLockedFor(review("paid_ready"), "enp-1")).toBe(false)
		expect(ctcSourceCopyLockedFor(review("paid_ready"), "someone-else")).toBe(false)
		expect(ctcSourceCopyLockedFor(review(null), "client-1")).toBe(false)
	})
})

describe("isCtcSourceCopyLockedForViewer", () => {
	it("is true for the principal of an unreleased CTC copy", async () => {
		queueRows([{ clientUserId: "client-1", enpUserId: "enp-1", ctcStage: "paid_ready" }])
		await expect(isCtcSourceCopyLockedForViewer("copy-1", "client-1")).resolves.toBe(true)
	})

	it("is false when the file is not a CTC copy of the viewer", async () => {
		queueRows([])
		await expect(isCtcSourceCopyLockedForViewer("file-1", "client-1")).resolves.toBe(false)
	})
})

describe("isCtcAppointmentLockedForViewer", () => {
	it("locks the CTC quote appointment for its principal before release", async () => {
		queueRows([{ clientUserId: "client-1", enpUserId: "enp-1", ctcStage: "paid_ready" }])
		await expect(isCtcAppointmentLockedForViewer("apt-ctc", "client-1")).resolves.toBe(true)
	})

	it("skips the query without a viewer or appointment", async () => {
		await expect(isCtcAppointmentLockedForViewer(null, "client-1")).resolves.toBe(false)
		await expect(isCtcAppointmentLockedForViewer("apt-1", null)).resolves.toBe(false)
		expect(select).not.toHaveBeenCalled()
	})
})

describe("isNotarizedRecordLockedByOpenCtc", () => {
	const key = { viewerUserId: "client-1", appointmentId: "apt-1", documentFileId: "doc-1" }

	it("does not touch the registry when the viewer has no open CTC (non-CTC unchanged)", async () => {
		queueRows([])
		await expect(isNotarizedRecordLockedByOpenCtc(key)).resolves.toBe(false)
		expect(select).toHaveBeenCalledTimes(1)
	})

	it("locks the record the open CTC was requested for", async () => {
		queueRows([{ actId: "act-1" }])
		queueRows([{ id: "act-1", documentFileId: "doc-1" }])
		queueRows([{ fileObjectId: "doc-1", edstEntryNumber: null }])
		await expect(isNotarizedRecordLockedByOpenCtc(key)).resolves.toBe(true)
	})

	it("RON-237: locks while any CTC on the record is open, not only the first one", async () => {
		// The record's first CTC was released (filtered out in SQL); a later one is open.
		queueRows([{ actId: "act-other" }, { actId: "act-1" }])
		queueRows([{ id: "act-1", documentFileId: "doc-1" }])
		queueRows([{ fileObjectId: "doc-1", edstEntryNumber: null }])
		await expect(isNotarizedRecordLockedByOpenCtc(key)).resolves.toBe(true)
	})

	it("leaves another document on the same meeting unlocked", async () => {
		queueRows([{ actId: "act-1" }])
		queueRows([
			{ id: "act-1", documentFileId: "doc-1" },
			{ id: "act-2", documentFileId: "doc-2" },
		])
		queueRows([
			{ fileObjectId: "doc-1", edstEntryNumber: null },
			{ fileObjectId: "doc-2", edstEntryNumber: null },
		])
		await expect(
			isNotarizedRecordLockedByOpenCtc({ ...key, documentFileId: "doc-2" })
		).resolves.toBe(false)
	})

	it("is false for an anonymous read", async () => {
		await expect(
			isNotarizedRecordLockedByOpenCtc({ ...key, viewerUserId: null })
		).resolves.toBe(false)
		expect(select).not.toHaveBeenCalled()
	})
})
