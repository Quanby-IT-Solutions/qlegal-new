import { loadEdstAppointmentScope, loadEdstFinalizedRecords } from "./edst-finalized-load"
import { edstSetFinalized } from "./edst-finalized-state"

/** A select chain that answers each awaited query in call order. */
function fakeExecutor(results: unknown[][]) {
	const queue = [...results]
	const chain = {
		from: () => chain,
		innerJoin: () => chain,
		where: () => Promise.resolve(queue.shift() ?? []),
	}
	return { executor: { select: () => chain } as never, remaining: () => queue.length }
}

const confirmed = {
	id: "apt-new",
	status: "confirmed",
	kind: "quicksign",
	sessionMode: "in_person",
	enbSigningStatus: "not_started",
}
const endedOld = { ...confirmed, id: "apt-old", status: "ended", enbSigningStatus: "completed" }
const sealedOld = {
	id: "qs-old",
	documentFileObjectId: "file-pre",
	appointmentId: "apt-old",
	status: "completed",
	completedAt: new Date("2026-11-20T02:00:00.000Z"),
	notarizedFileObjectId: "pdf-old",
}
const preSignedRow = {
	id: "qs-pre",
	documentFileObjectId: "file-pre",
	appointmentId: null,
	status: "pending_signatures",
	completedAt: null,
	notarizedFileObjectId: null,
}

describe("loadEdstFinalizedRecords + edstSetFinalized (pre-signed IEN, confirmed)", () => {
	it("loads the other booking that sealed the same file but keeps this booking editable", async () => {
		const { executor, remaining } = fakeExecutor([
			[confirmed], // scope appointments
			[sealedOld, preSignedRow], // projects by id / file id
			[], // projects via review links
			[endedOld], // appointments of matched projects outside the scope
		])
		const records = await loadEdstFinalizedRecords(executor, {
			enpUserId: "enp-1",
			appointmentIds: ["apt-new", "apt-new"],
			files: [{ fileObjectId: "file-pre", quicksignProjectId: null }],
		})
		expect(remaining()).toBe(0)
		expect(records.scopeAppointmentIds).toEqual(["apt-new"])
		expect(records.appointments.map(row => row.id).sort()).toEqual(["apt-new", "apt-old"])
		const files = [
			{
				fileObjectId: "file-pre",
				documentType: "Acknowledgment",
				notarizationType: "acknowledgment",
				quicksignProjectId: null,
			},
		]
		// Before the fix (no scope) the ended booking + its sealed copy locked the card.
		expect(
			edstSetFinalized({ appointments: records.appointments, projects: records.projects, files })
		).toBe(true)
		expect(edstSetFinalized({ ...records, files })).toBe(false)
	})
})

describe("loadEdstAppointmentScope", () => {
	it("is the booking, its REN root and children, and the review's shells", async () => {
		const { executor } = fakeExecutor([
			[{ id: "child-1" }],
			[{ approvedAppointmentId: "root", quoteAppointmentId: "quote" }],
		])
		await expect(
			loadEdstAppointmentScope(executor, { rootId: "root", appointmentId: "child-1" })
		).resolves.toEqual(["root", "child-1", "quote"])
	})
})
