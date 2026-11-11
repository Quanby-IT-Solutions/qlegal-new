import { Readable } from "node:stream"
import { getTableName } from "drizzle-orm"
import { PDFDocument } from "pdf-lib"

import { SigningFieldInputSchema } from "@repo/contracts"

import { db } from "@/common/database/database.client"

import { offPageMessage, placementAccess } from "./qsign-signing.placement"
import { QsignSigningService } from "./qsign-signing.service"

jest.mock("../files/files.service", () => ({
	FilesService: class FilesService {},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
		delete: jest.fn(),
		transaction: jest.fn(),
	},
}))

type Row = Record<string, unknown>

const state: {
	project: Row | null
	signers: Row[]
	user: Row | null
	appointment: Row | null
	requests: Row[]
	fields: Row[]
	inserts: { table: string; values: unknown }[]
	updates: { table: string; values: unknown }[]
	deletes: string[]
} = {
	project: null,
	signers: [],
	user: null,
	appointment: null,
	requests: [],
	fields: [],
	inserts: [],
	updates: [],
	deletes: [],
}

function rowsFor(table: unknown): Row[] {
	switch (getTableName(table as Parameters<typeof getTableName>[0])) {
		case "quicksign_projects":
			return state.project ? [state.project] : []
		case "quicksign_signers":
			return state.signers
		case "users":
			return state.user ? [state.user] : []
		case "appointments":
			return state.appointment ? [state.appointment] : []
		case "meeting_signature_requests":
			return state.requests
		case "signing_document_fields":
			return state.fields
		default:
			return []
	}
}

function chain(rows: Row[]) {
	const promise = Promise.resolve(rows)
	const query = Object.assign(promise, {
		limit: (count: number) => chain(rows.slice(0, count)),
		orderBy: () => query,
		for: () => query,
	})
	return query
}

const database = db as unknown as {
	select: jest.Mock
	insert: jest.Mock
	update: jest.Mock
	delete: jest.Mock
	transaction: jest.Mock
}

const files = {
	getSignedDownloadUrlById: jest.fn(),
	openDownloadStreamById: jest.fn(),
}

const quicksignScope = { kind: "quicksign" as const, quicksignProjectId: "project-1" }
const field = {
	role: "principal" as const,
	type: "signature" as const,
	quicksignSignerId: "signer-1",
	signerUserId: null,
	label: "Sign",
	page: 1,
	x: 72,
	y: 140,
	width: 160,
	height: 40,
	rotation: 0 as const,
}

function ownerProject() {
	state.project = {
		id: "project-1",
		enpUserId: "enp-1",
		documentFileObjectId: "file-1",
		signingProvider: "qsign",
	}
	state.signers = [{ id: "signer-1", role: "principal", email: "ada@example.com" }]
	state.user = { email: "enp@example.com" }
}

describe("qsign signing placement", () => {
	let pdfBytes: Uint8Array

	beforeAll(async () => {
		const pdf = await PDFDocument.create()
		pdf.addPage([612, 792])
		pdfBytes = await pdf.save()
	})

	beforeEach(() => {
		state.project = null
		state.signers = []
		state.user = null
		state.appointment = null
		state.requests = []
		state.fields = []
		state.inserts = []
		state.updates = []
		state.deletes = []
		database.select.mockImplementation(() => ({
			from: (table: unknown) => ({
				where: () => chain(rowsFor(table)),
			}),
		}))
		database.insert.mockImplementation((table: unknown) => ({
			values: async (values: unknown) => {
				state.inserts.push({
					table: getTableName(table as Parameters<typeof getTableName>[0]),
					values,
				})
			},
		}))
		database.update.mockImplementation((table: unknown) => ({
			set: (values: unknown) => ({
				where: async () => {
					state.updates.push({
						table: getTableName(table as Parameters<typeof getTableName>[0]),
						values,
					})
				},
			}),
		}))
		database.delete.mockImplementation((table: unknown) => ({
			where: async () => {
				state.deletes.push(getTableName(table as Parameters<typeof getTableName>[0]))
			},
		}))
		database.transaction.mockImplementation(
			async (run: (tx: typeof database) => Promise<unknown>) => run(database)
		)
		files.getSignedDownloadUrlById.mockResolvedValue({
			url: "https://signed.example/object?X-Amz-Expires=300&X-Amz-Signature=abc",
			expiresInSeconds: 300,
		})
		files.openDownloadStreamById.mockResolvedValue({
			stream: Readable.from([Buffer.from(pdfBytes)]),
		})
	})

	function service() {
		return new QsignSigningService(files as never)
	}

	it("accepts editor geometry and rejects a rotation the helper does not place", () => {
		expect(SigningFieldInputSchema.safeParse(field).success).toBe(true)
		expect(SigningFieldInputSchema.safeParse({ ...field, rotation: 45 }).success).toBe(false)
		expect(
			SigningFieldInputSchema.safeParse({ ...field, x: -1000, width: 5000, page: 99 }).success
		).toBe(true)
		expect(offPageMessage([{ ...field, x: 180, width: 40 }], [{ width: 200, height: 200 }])).toBe(
			"A field is outside the page."
		)
		expect(
			placementAccess({
				userId: "principal-1",
				email: "ada@example.com",
				enpUserId: "enp-1",
				signers: [{ id: "signer-1", role: "principal", email: "ada@example.com", userId: null }],
			})
		).toBe("signer")
	})

	it("replaces a qsign project's fields, writes field_placed, and stamps plot_completed_at", async () => {
		ownerProject()
		const result = await service().replaceSigningFields("enp-1", quicksignScope, [field])
		expect(result.fields).toHaveLength(1)
		expect(result.fields[0]?.signed).toBe(false)
		expect(result.plotCompletedAt).toEqual(expect.any(String))
		expect(state.deletes).toEqual(["signing_document_fields"])
		const fieldInsert = state.inserts.find(insert => insert.table === "signing_document_fields")
		const auditInsert = state.inserts.find(insert => insert.table === "signing_audit_events")
		expect(fieldInsert?.values).toEqual([
			expect.objectContaining({
				quicksignProjectId: "project-1",
				quicksignSignerId: "signer-1",
				role: "principal",
				createdAt: expect.any(Date),
			}),
		])
		expect(auditInsert?.values).toEqual([
			expect.objectContaining({
				event: "field_placed",
				actorUserId: "enp-1",
				quicksignProjectId: "project-1",
				createdAt: expect.any(Date),
				metadata: expect.objectContaining({ role: "principal", page: 1 }),
			}),
		])
		expect(state.updates).toEqual([
			{
				table: "quicksign_projects",
				values: {
					plotCompletedAt: expect.any(Date),
					updatedAt: expect.any(Date),
				},
			},
		])
	})

	it("leaves the set unchanged for a non-owner, a signer, another provider, a missing role, and an off-page field", async () => {
		ownerProject()
		await expect(
			service().replaceSigningFields("other-1", quicksignScope, [field])
		).rejects.toMatchObject({
			code: "FORBIDDEN",
		})

		state.user = { email: "ada@example.com" }
		await expect(
			service().replaceSigningFields("principal-1", quicksignScope, [field])
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: expect.stringContaining("Notario.PH by Qlegal"),
		})

		state.user = { email: "enp@example.com" }
		state.project = { ...state.project, signingProvider: "doconchain" }
		await expect(
			service().replaceSigningFields("enp-1", quicksignScope, [field])
		).rejects.toMatchObject({
			code: "CONFLICT",
		})

		state.project = { ...state.project, signingProvider: "qsign" }
		await expect(
			service().replaceSigningFields("enp-1", quicksignScope, [
				{ ...field, quicksignSignerId: "missing" },
			])
		).rejects.toMatchObject({ code: "BAD_REQUEST", message: expect.stringContaining("no signer") })

		await expect(
			service().replaceSigningFields("enp-1", quicksignScope, [{ ...field, x: 500 }])
		).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: expect.stringContaining("outside the page"),
		})

		expect(state.deletes).toEqual([])
		expect(state.inserts).toEqual([])
		expect(state.updates).toEqual([])
	})

	it("returns a short-lived FilesService URL and lists stored fields", async () => {
		ownerProject()
		state.fields = [
			{
				id: "field-1",
				role: "principal",
				type: "signature",
				quicksignSignerId: "signer-1",
				signerUserId: null,
				label: "Sign",
				page: 1,
				x: 72,
				y: 140,
				width: 160,
				height: 40,
				rotation: 0,
				signedAt: null,
			},
		]
		const document = await service().getSigningDocument("enp-1", quicksignScope)
		expect(files.getSignedDownloadUrlById).toHaveBeenCalledWith("file-1", 300)
		expect(document).toEqual({
			scope: quicksignScope,
			fileObjectId: "file-1",
			url: "https://signed.example/object?X-Amz-Expires=300&X-Amz-Signature=abc",
			expiresInSeconds: 300,
		})
		expect(JSON.stringify(document)).not.toMatch(/bucket|s3Key|amazonaws/i)
		const listed = await service().listSigningFields("enp-1", quicksignScope)
		expect(listed).toEqual([expect.objectContaining({ id: "field-1", signed: false })])
	})

	it("refuses to replace a set once any field is signed and writes nothing", async () => {
		ownerProject()
		state.fields = [
			{
				id: "field-signed",
				signedAt: new Date("2026-11-11T00:00:00.000Z"),
				signatureValue: "sig",
			},
		]
		await expect(
			service().replaceSigningFields("enp-1", quicksignScope, [field])
		).rejects.toMatchObject({
			code: "CONFLICT",
			message: expect.stringContaining("already signed"),
		})
		expect(state.deletes).toEqual([])
		expect(state.inserts).toEqual([])
		expect(state.updates).toEqual([])

		state.fields = []
		state.appointment = { id: "appt-1", enpUserId: "enp-1" }
		state.requests = [
			{
				id: "req-1",
				signerUserId: "principal-1",
				signerRole: "principal",
				signingProvider: "qsign",
			},
		]
		state.fields = [{ id: "meeting-signed", signatureValue: "sig", signedAt: null }]
		files.openDownloadStreamById.mockResolvedValue({
			stream: Readable.from([Buffer.from(pdfBytes)]),
		})
		await expect(
			service().replaceSigningFields(
				"enp-1",
				{ kind: "meeting", appointmentId: "appt-1", documentFileObjectId: "file-1" },
				[{ ...field, quicksignSignerId: null, signerUserId: "principal-1" }]
			)
		).rejects.toMatchObject({ code: "CONFLICT" })
		expect(state.deletes).toEqual([])
	})

	it("keeps meeting audit rows on the appointment document and stamps the linked project's plot completion", async () => {
		state.appointment = { id: "appt-1", enpUserId: "enp-1" }
		state.project = {
			id: "project-meeting",
			enpUserId: "enp-1",
			appointmentId: "appt-1",
			documentFileObjectId: "file-1",
			signingProvider: "qsign",
		}
		state.requests = [
			{
				id: "req-1",
				signerUserId: "principal-1",
				signerRole: "principal",
				signingProvider: "qsign",
			},
		]
		state.user = { email: "enp@example.com" }
		const scope = {
			kind: "meeting" as const,
			appointmentId: "appt-1",
			documentFileObjectId: "file-1",
		}
		const result = await service().replaceSigningFields("enp-1", scope, [
			{ ...field, quicksignSignerId: null, signerUserId: "principal-1" },
		])
		const stamp = state.updates.find(update => update.table === "quicksign_projects")
		const stampedAt = (stamp?.values as { plotCompletedAt?: Date } | undefined)?.plotCompletedAt
		expect(stampedAt).toEqual(expect.any(Date))
		expect(stamp?.values).toEqual({ plotCompletedAt: stampedAt, updatedAt: stampedAt })
		expect(result.plotCompletedAt).toBe(stampedAt?.toISOString())
		expect(state.inserts.find(insert => insert.table === "signing_audit_events")?.values).toEqual([
			expect.objectContaining({
				event: "field_placed",
				appointmentId: "appt-1",
				documentFileObjectId: "file-1",
				quicksignProjectId: null,
			}),
		])
	})

	it("stamps plot completion when a save leaves zero fields, for QuickSign and for a meeting", async () => {
		files.openDownloadStreamById.mockImplementation(async () => ({
			stream: Readable.from([Buffer.from(pdfBytes)]),
		}))
		ownerProject()
		const quicksign = await service().replaceSigningFields("enp-1", quicksignScope, [])
		const quicksignStamp = state.updates.find(update => update.table === "quicksign_projects")
		const quicksignAt = (quicksignStamp?.values as { plotCompletedAt?: Date } | undefined)
			?.plotCompletedAt
		expect(quicksignAt).toEqual(expect.any(Date))
		expect(quicksignStamp?.values).toEqual({ plotCompletedAt: quicksignAt, updatedAt: quicksignAt })
		expect(quicksign.plotCompletedAt).toBe(quicksignAt?.toISOString())
		expect(quicksign.fields).toEqual([])

		state.updates = []
		state.appointment = { id: "appt-1", enpUserId: "enp-1" }
		state.project = {
			id: "project-meeting",
			enpUserId: "enp-1",
			appointmentId: "appt-1",
			documentFileObjectId: "file-1",
			signingProvider: "qsign",
		}
		state.requests = [
			{
				id: "req-1",
				signerUserId: "principal-1",
				signerRole: "principal",
				signingProvider: "qsign",
			},
		]
		const meeting = await service().replaceSigningFields(
			"enp-1",
			{ kind: "meeting", appointmentId: "appt-1", documentFileObjectId: "file-1" },
			[]
		)
		const meetingStamp = state.updates.find(update => update.table === "quicksign_projects")
		const meetingAt = (meetingStamp?.values as { plotCompletedAt?: Date } | undefined)
			?.plotCompletedAt
		expect(meetingAt).toEqual(expect.any(Date))
		expect(meetingStamp?.values).toEqual({ plotCompletedAt: meetingAt, updatedAt: meetingAt })
		expect(meeting.plotCompletedAt).toBe(meetingAt?.toISOString())
		expect(meeting.plotCompletedAt).not.toBeNull()
	})
})
