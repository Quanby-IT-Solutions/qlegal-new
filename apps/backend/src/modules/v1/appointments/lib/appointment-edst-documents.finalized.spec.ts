import { db } from "@/common/database/database.client"
import {
	loadAllocationCursor,
	lockEnpEntryAllocation,
} from "@/modules/v1/registry/lib/enb-entry-allocation.db"
import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"

import {
	listAppointmentEdstDocuments,
	listReviewRequestEdstDocuments,
	updateAppointmentDocumentEdst,
	updateReviewRequestDocumentEdst,
} from "./appointment-edst-documents"
import { EDST_FINALIZED_READONLY_MESSAGE } from "./edst-finalized-state"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		update: jest.fn(),
		execute: jest.fn(),
		transaction: jest.fn(),
	},
}))

jest.mock("@/modules/v1/secretary/lib/secretary-can-act-for-enp", () => ({
	secretaryCanActForEnp: jest.fn(),
}))

jest.mock("@/modules/v1/registry/lib/enb-entry-allocation.db", () => ({
	loadAllocationCursor: jest.fn(),
	lockEnpEntryAllocation: jest.fn(),
}))

const selectMock = db.select as jest.Mock
const updateMock = db.update as jest.Mock
const secretaryMock = secretaryCanActForEnp as jest.Mock
const updates: unknown[] = []
const defaults = new Map<string, unknown[]>()
const queues = new Map<string, unknown[][]>()

function shapeKey(selection: unknown): string {
	if (!selection || typeof selection !== "object") return ""
	return Object.keys(selection as object)
		.sort()
		.join(",")
}

function rowsFor(key: string): unknown[] {
	const queued = queues.get(key)
	if (queued && queued.length > 0) return queued.shift() ?? []
	return defaults.get(key) ?? []
}

function selectChain(key: string) {
	const resolve = () => Promise.resolve(rowsFor(key))
	const chain: Record<string, unknown> = {
		from: () => chain,
		innerJoin: () => chain,
		leftJoin: () => chain,
		where: () => chain,
		orderBy: () => resolve(),
		limit: () => resolve(),
		then: (onFulfilled: (value: unknown[]) => unknown, onRejected?: (reason: unknown) => unknown) =>
			resolve().then(onFulfilled, onRejected),
	}
	return chain
}

const ENP = "enp-1"
const SECRETARY = "sec-1"
const CLIENT = "client-1"
const REVIEW = "review-1"
const APPOINTMENT = "apt-1"
const FILE = "file-1"

const reviewRow = {
	enpUserId: ENP,
	clientUserId: CLIENT,
	status: "approved",
	notarizationType: "acknowledgment",
	approvedAppointmentId: APPOINTMENT,
	quoteAppointmentId: null,
}

const fileRow = {
	fileObjectId: FILE,
	displayName: "Affidavit.pdf",
	documentType: "Affidavit of Loss",
	edstCount: 1,
	edstTransactionNo: "25-0000184-0000417",
	edstPaidAt: new Date("2026-11-01T01:10:00.000Z"),
	edstAmountCentavos: 3000,
	edstAtcCode: "DST114",
	// c2cab8486 selects the per-stamp list too; null keeps the legacy single-stamp mirror.
	edstStamps: null,
	edstEntryNumber: "15-003-11-2026",
	notarizationType: "acknowledgment",
	quicksignProjectId: "qs-1",
}

const appointmentCompletion = {
	id: APPOINTMENT,
	status: "in_session",
	kind: "quicksign",
	sessionMode: "in_person",
	enbSigningStatus: "not_started",
}

const certificateProject = {
	id: "qs-1",
	documentFileObjectId: FILE,
	appointmentId: APPOINTMENT,
	status: "draft",
	completedAt: null as Date | null,
	notarizedFileObjectId: null as string | null,
}

const managedAppointment = {
	id: APPOINTMENT,
	enpUserId: ENP,
	status: "in_session",
	kind: "quicksign",
	sessionMode: "in_person",
	enbSigningStatus: "not_started",
	notarizationType: "acknowledgment",
	parentAppointmentId: null,
	scheduledAt: new Date("2026-11-01T01:00:00.000Z"),
}

const readableAppointment = {
	...managedAppointment,
	clientUserId: CLIENT,
}

const updateInput = {
	id: REVIEW,
	fileObjectId: FILE,
	transactionNo: "25-0000184-0000999",
	paidAt: "2026-11-01T01:20:00.000Z",
	amountPhp: 30,
	atcCode: "DST114",
}

function resetFixtures() {
	reviewRow.status = "approved"
	reviewRow.approvedAppointmentId = APPOINTMENT
	certificateProject.appointmentId = APPOINTMENT
	appointmentCompletion.status = "in_session"
	appointmentCompletion.enbSigningStatus = "not_started"
	certificateProject.status = "draft"
	certificateProject.completedAt = null
	certificateProject.notarizedFileObjectId = null
	managedAppointment.status = "in_session"
	queues.clear()
	defaults.clear()
	defaults.set(
		"approvedAppointmentId,clientUserId,enpUserId,notarizationType,quoteAppointmentId,status",
		[reviewRow]
	)
	defaults.set("status", [{ status: "approved" }])
	defaults.set("scheduledAt", [{ scheduledAt: new Date("2026-11-01T01:00:00.000Z") }])
	defaults.set(
		"displayName,documentType,edstAmountCentavos,edstAtcCode,edstCount,edstEntryNumber,edstPaidAt,edstStamps,edstTransactionNo,fileObjectId,notarizationType,quicksignProjectId",
		[fileRow]
	)
	defaults.set(
		"displayName,documentType,edstAmountCentavos,edstAtcCode,edstCount,edstEntryNumber,edstPaidAt,edstStamps,edstTransactionNo,fileObjectId,notarizationType",
		[fileRow]
	)
	defaults.set("enbSigningStatus,id,kind,sessionMode,status", [appointmentCompletion])
	defaults.set("appointmentId,completedAt,documentFileObjectId,id,notarizedFileObjectId,status", [
		certificateProject,
	])
	defaults.set("id", [{ id: REVIEW }])
	defaults.set("qsFileId", [])
	defaults.set("reviewFileId", [])
	defaults.set(
		"clientUserId,enbSigningStatus,enpUserId,id,kind,notarizationType,parentAppointmentId,scheduledAt,sessionMode,status",
		[readableAppointment]
	)
	defaults.set(
		"enbSigningStatus,enpUserId,id,kind,notarizationType,parentAppointmentId,scheduledAt,sessionMode,status",
		[managedAppointment]
	)
}

function sealIen() {
	appointmentCompletion.status = "ended"
	appointmentCompletion.enbSigningStatus = "completed"
	certificateProject.status = "completed"
	certificateProject.notarizedFileObjectId = "pdf-1"
}

function receiptWrites(): unknown[] {
	return updates.filter(
		value =>
			typeof value === "object" &&
			value !== null &&
			"edstTransactionNo" in (value as Record<string, unknown>)
	)
}

describe("finalized eDST writes", () => {
	beforeEach(() => {
		updates.length = 0
		resetFixtures()
		secretaryMock.mockReset()
		secretaryMock.mockResolvedValue(false)
		;(loadAllocationCursor as jest.Mock).mockResolvedValue({
			yearlyActCount: 1,
			maxDocNo: 1,
			maxPage: 1,
		})
		;(lockEnpEntryAllocation as jest.Mock).mockResolvedValue(undefined)
		selectMock.mockClear()
		updateMock.mockClear()
		;(db.transaction as jest.Mock).mockClear()
		selectMock.mockImplementation((selection: unknown) => selectChain(shapeKey(selection)))
		updateMock.mockImplementation(() => ({
			set: (values: unknown) => {
				updates.push(values)
				return { where: () => Promise.resolve(undefined) }
			},
		}))
		;(db.transaction as jest.Mock).mockImplementation(async (fn: (tx: typeof db) => unknown) =>
			fn(db)
		)
	})

	it("lets the assigned ENP and secretary edit a paid IEN before it is completed", async () => {
		const saved = await updateReviewRequestDocumentEdst(ENP, updateInput)
		expect(saved.transactionNo).toBe("25-0000184-0000999")
		expect(saved.entryNumber).toBe("15-003-11-2026")
		expect(receiptWrites().length).toBeGreaterThan(0)

		secretaryMock.mockResolvedValue(true)
		const bySecretary = await updateReviewRequestDocumentEdst(SECRETARY, {
			...updateInput,
			transactionNo: "25-0000184-0001000",
		})
		expect(bySecretary.transactionNo).toBe("25-0000184-0001000")
		expect(receiptWrites().length).toBeGreaterThan(1)
	})

	it("lets the ENP edit while the appointment is complete but the required certificate is still open", async () => {
		appointmentCompletion.status = "ended"
		certificateProject.status = "draft"
		const saved = await updateReviewRequestDocumentEdst(ENP, updateInput)
		expect(saved.transactionNo).toBe("25-0000184-0000999")
		expect(receiptWrites().length).toBeGreaterThan(0)
	})

	it("rejects a direct post-completion update from the ENP and the assigned secretary", async () => {
		sealIen()
		secretaryMock.mockResolvedValue(true)

		await expect(updateReviewRequestDocumentEdst(ENP, updateInput)).rejects.toMatchObject({
			code: "CONFLICT",
			message: EDST_FINALIZED_READONLY_MESSAGE,
		})
		await expect(updateReviewRequestDocumentEdst(SECRETARY, updateInput)).rejects.toMatchObject({
			code: "CONFLICT",
		})
		expect(receiptWrites()).toHaveLength(0)
		expect(updates).toHaveLength(0)
	})

	it("rejects a stale in-flight update and a repeat after the IEN is finalized", async () => {
		const saved = await updateReviewRequestDocumentEdst(ENP, updateInput)
		expect(saved.transactionNo).toBe("25-0000184-0000999")
		const writesAfterOpenSave = receiptWrites().length

		sealIen()
		await expect(updateReviewRequestDocumentEdst(ENP, updateInput)).rejects.toMatchObject({
			code: "CONFLICT",
		})
		await expect(updateReviewRequestDocumentEdst(ENP, updateInput)).rejects.toMatchObject({
			code: "CONFLICT",
		})
		expect(receiptWrites()).toHaveLength(writesAfterOpenSave)
	})

	it("rejects a review whose approval was withdrawn before the write commits", async () => {
		defaults.set("status", [{ status: "quote_sent" }])
		await expect(updateReviewRequestDocumentEdst(ENP, updateInput)).rejects.toMatchObject({
			code: "BAD_REQUEST",
		})
		expect(updates).toHaveLength(0)
	})

	it("still forbids the client and an unrelated user from writing", async () => {
		await expect(updateReviewRequestDocumentEdst(CLIENT, updateInput)).rejects.toMatchObject({
			code: "FORBIDDEN",
		})
		await expect(updateReviewRequestDocumentEdst("stranger", updateInput)).rejects.toMatchObject({
			code: "FORBIDDEN",
		})
		expect(db.transaction).not.toHaveBeenCalled()
		expect(updates).toHaveLength(0)
	})

	it("shows the ENP and secretary a read-only receipt after the certificate is finalized", async () => {
		sealIen()
		const enpList = await listReviewRequestEdstDocuments(ENP, REVIEW)
		expect(enpList.editable).toBe(false)
		expect(enpList.documents[0]).toMatchObject({
			fileObjectId: FILE,
			transactionNo: "25-0000184-0000417",
			entryNumber: "15-003-11-2026",
			entryNumberLocked: true,
			atcCode: "DST114",
			amountPhp: 30,
		})

		secretaryMock.mockResolvedValue(true)
		const secretaryList = await listReviewRequestEdstDocuments(SECRETARY, REVIEW)
		expect(secretaryList.editable).toBe(false)
		expect(secretaryList.documents[0]?.transactionNo).toBe("25-0000184-0000417")
	})

	it("keeps the review list editable for an authorized ENP before completion", async () => {
		const listed = await listReviewRequestEdstDocuments(ENP, REVIEW)
		expect(listed.editable).toBe(true)
		expect(listed.documents).toHaveLength(1)
	})

	it("lets the client read the saved receipt without edit access", async () => {
		const listed = await listReviewRequestEdstDocuments(CLIENT, REVIEW)
		expect(listed.editable).toBe(false)
		expect(listed.documents[0]?.transactionNo).toBe("25-0000184-0000417")
		expect(listed.documents[0]?.entryNumber).toBe("15-003-11-2026")
	})

	it("rejects the appointment route when the session is still open but the IEN certificate is finalized", async () => {
		appointmentCompletion.enbSigningStatus = "completed"
		certificateProject.status = "completed"
		certificateProject.notarizedFileObjectId = "pdf-1"
		await expect(
			updateAppointmentDocumentEdst(ENP, { ...updateInput, id: APPOINTMENT })
		).rejects.toMatchObject({ code: "CONFLICT", message: EDST_FINALIZED_READONLY_MESSAGE })
		expect(updates).toHaveLength(0)

		const listed = await listAppointmentEdstDocuments(ENP, APPOINTMENT)
		expect(listed.editable).toBe(false)
		expect(listed.documents[0]?.transactionNo).toBe("25-0000184-0000417")
	})

	it("lets the appointment route save before completion and stops a stale close", async () => {
		const saved = await updateAppointmentDocumentEdst(ENP, { ...updateInput, id: APPOINTMENT })
		expect(saved.transactionNo).toBe("25-0000184-0000999")
		expect(receiptWrites().length).toBeGreaterThan(0)
		const writes = receiptWrites().length

		appointmentCompletion.status = "ended"
		await expect(
			updateAppointmentDocumentEdst(ENP, { ...updateInput, id: APPOINTMENT })
		).rejects.toMatchObject({ code: "BAD_REQUEST" })
		expect(receiptWrites()).toHaveLength(writes)
	})

	it("follows the signing appointment when the payment shell is still confirmed", async () => {
		const shell = {
			...appointmentCompletion,
			id: "shell",
			status: "confirmed",
			enbSigningStatus: "not_started",
		}
		const signing = {
			...appointmentCompletion,
			id: "signing",
			status: "ended",
			enbSigningStatus: "completed",
		}
		queues.set("enbSigningStatus,id,kind,sessionMode,status", [[shell], [signing]])
		certificateProject.appointmentId = "signing"
		certificateProject.status = "completed"
		certificateProject.notarizedFileObjectId = "pdf-1"
		reviewRow.approvedAppointmentId = "shell"

		await expect(updateReviewRequestDocumentEdst(ENP, updateInput)).rejects.toMatchObject({
			code: "CONFLICT",
		})
		expect(updates).toHaveLength(0)
	})
})
