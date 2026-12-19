import { BatchSealingWorker } from "./batch-sealing.worker"

jest.mock("../qsign-signing/qsign-signing.service", () => ({
	QsignSigningService: class {},
}))

jest.mock("@/common/database/database.client", () => {
	const where = jest.fn().mockResolvedValue(undefined)
	const set = jest.fn(() => ({ where }))
	const update = jest.fn(() => ({ set }))
	return {
		db: {
			execute: jest.fn(),
			update,
		},
		__mocks: { update, set, where },
	}
})

const { db, __mocks } = require("@/common/database/database.client")

describe("BatchSealingWorker", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("marks job completed when QsignSigningService.completeSigning succeeds", async () => {
		const qsign = { completeSigning: jest.fn().mockResolvedValue({ ok: true }) } as any
		const worker = new BatchSealingWorker(qsign)

		await worker.processJob({
			id: "job-1",
			batch_run_id: "run-1",
			appointment_id: "appt-1",
			document_file_object_id: "file-1",
			enp_user_id: "enp-1",
			enp_session_id: "sess-1",
			assent_version_id: "v1",
			attempts: 1,
			max_attempts: 3,
		})

		expect(qsign.completeSigning).toHaveBeenCalledWith("enp-1", "sess-1", {
			scope: { kind: "meeting", appointmentId: "appt-1", documentFileObjectId: "file-1" },
			assentVersionId: "v1",
		})
		expect(__mocks.set).toHaveBeenCalledWith(expect.objectContaining({ status: "completed", lastError: null }))
	})

	it("schedules retry on transient failure when attempts < max_attempts", async () => {
		const qsign = { completeSigning: jest.fn().mockRejectedValue(new Error("TSA timeout")) } as any
		const worker = new BatchSealingWorker(qsign)

		await worker.processJob({
			id: "job-2",
			batch_run_id: "run-1",
			appointment_id: "appt-1",
			document_file_object_id: "file-2",
			enp_user_id: "enp-1",
			enp_session_id: null,
			assent_version_id: "v1",
			attempts: 1,
			max_attempts: 3,
		})

		expect(__mocks.set).toHaveBeenCalledWith(
			expect.objectContaining({ status: "retry", lastError: "TSA timeout" })
		)
	})

	it("marks job failed after exhausting max_attempts", async () => {
		const qsign = { completeSigning: jest.fn().mockRejectedValue(new Error("Corrupt PDF")) } as any
		const worker = new BatchSealingWorker(qsign)

		await worker.processJob({
			id: "job-3",
			batch_run_id: "run-1",
			appointment_id: "appt-1",
			document_file_object_id: "file-3",
			enp_user_id: "enp-1",
			enp_session_id: null,
			assent_version_id: "v1",
			attempts: 3,
			max_attempts: 3,
		})

		expect(__mocks.set).toHaveBeenCalledWith(
			expect.objectContaining({ status: "failed", lastError: "Corrupt PDF" })
		)
	})

	it("drains claimed batch jobs via tick() and returns processed count", async () => {
		const qsign = { completeSigning: jest.fn().mockResolvedValue({ ok: true }) } as any
		const worker = new BatchSealingWorker(qsign)
		db.execute
			.mockResolvedValueOnce({
				rows: [
					{
						id: "j1",
						batch_run_id: "r1",
						appointment_id: "a1",
						document_file_object_id: "f1",
						enp_user_id: "e1",
						enp_session_id: null,
						assent_version_id: "v1",
						attempts: 1,
						max_attempts: 3,
					},
				],
			})
			.mockResolvedValueOnce({ rows: [] })

		const count = await worker.tick()
		expect(count).toBe(1)
		expect(qsign.completeSigning).toHaveBeenCalledTimes(1)
	})
})
