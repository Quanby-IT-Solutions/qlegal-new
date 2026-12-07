import "@/test-support/signing-spec-env"

import { Logger } from "@nestjs/common"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { Readable } from "node:stream"
import { ORPCError } from "@orpc/server"
import { getTableName } from "drizzle-orm"
import {
	PDFDict,
	PDFDocument,
	PDFName,
	PDFRawStream,
	rgb,
	StandardFonts,
	type PDFFont,
	type PDFPage,
} from "pdf-lib"

import { CompleteQsignSignatureRequestSchema, SigningFieldInputSchema } from "@repo/contracts"
import { certificateNotaryPrefill, type RenderedNotaryProfile } from "@repo/notarial-pdf"
import { measurePdfStyle } from "@repo/notarial-pdf/testing"

import { db } from "@/common/database/database.client"
import * as renderAdapter from "@/common/notarial/qlegal-notarial-render-adapter"

import { compareHistoryNewestFirst } from "../qsign-document-access/lib/history-order"
import { secretaryCanActForEnp } from "../secretary/lib/secretary-can-act-for-enp"
import * as notaryField from "./qsign-notary-certificate-field"
import { sealFailure } from "./qsign-seal-failure"
import { completeQsignSignatureRequestFromSignerFlow } from "./qsign-signing.assent"
import { setOpenValidEnpKeystoreForTest } from "./qsign-signing.enp"
import { setSigningGapsForTest } from "./qsign-signing.lock"
import { offPageMessage, placementAccess } from "./qsign-signing.placement"
import { QsignSigningService } from "./qsign-signing.service"
import { isStepUp } from "./qsign-signing.step-up"

// Set by a test that needs the notary block (and so the court seal) on the composed pages.
let mockPlacementNotary: unknown = null

jest.mock("@/common/notarial/qlegal-notarial-render-adapter", () => {
	const actual = jest.requireActual<typeof renderAdapter>(
		"@/common/notarial/qlegal-notarial-render-adapter"
	)
	return {
		...actual,
		// The backdrop composes the real certificate; only the database-backed prefill is faked.
		certificatePrefillForPlacement: jest.fn(async () => ({
			actType: "JURAT",
			clause: "JURAT",
			signerCount: 1,
			prefill: {
				notary: mockPlacementNotary,
				seal: null,
				verifyBaseUrl: "https://verify.example.test/verify/document",
				signers: ["Grace Hopper"],
				edstLabel: "eDST PAID",
				edstReference: null,
				edstDetails: [],
				enbEntry: "1 - 1 - 1 - 2026",
				swornDate: "1st day of January, 2026",
				signedStamp: "Digitally signed on 1 January 2026 / 00:00:00 (UTC+8:00)",
				ipLocation: "IP Geolocation: Fixture City",
			},
		})),
	}
})

jest.mock("../secretary/lib/secretary-can-act-for-enp", () => ({
	secretaryCanActForEnp: jest.fn(async () => false),
}))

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
		// The lock-wait cap runs one statement at the start of every signing transaction.
		execute: jest.fn(async () => undefined),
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
	appointmentDocument: Row | null
	inserts: { table: string; values: unknown }[]
	updates: { table: string; values: unknown }[]
	deletes: string[]
	locks: string[] | null
	audits: Row[]
	locationAudits: Row[]
	reviewFiles: Row[]
} = {
	project: null,
	signers: [],
	user: null,
	appointment: null,
	requests: [],
	fields: [],
	appointmentDocument: null,
	inserts: [],
	updates: [],
	deletes: [],
	locks: null,
	audits: [],
	locationAudits: [],
	reviewFiles: [],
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
		case "signing_audit_events":
			return state.audits
		case "audit_events":
			return state.locationAudits
		case "appointment_documents":
			return state.appointmentDocument ? [state.appointmentDocument] : []
		case "document_review_request_files":
			return state.reviewFiles
		default:
			return []
	}
}

function clauseMentionsAppointment(clause: unknown): boolean {
	const seen = new Set<unknown>()
	const walk = (value: unknown): boolean => {
		if (typeof value === "string") return value === "appt-1"
		if (value === null || value === undefined || typeof value !== "object" || seen.has(value)) {
			return false
		}
		seen.add(value)
		if (Array.isArray(value)) return value.some(walk)
		for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
			if (key === "table") continue
			if (walk(child)) return true
		}
		return false
	}
	return walk(clause)
}

function chain(rows: Row[]) {
	const promise = Promise.resolve(rows)
	const query = Object.assign(promise, {
		limit: (count: number) => chain(rows.slice(0, count)),
		orderBy: () => query,
		for: () => {
			if (state.locks) {
				for (const row of rows) {
					if (typeof row.id === "string") state.locks.push(row.id)
				}
			}
			return query
		},
	})
	return query
}

const database = db as unknown as {
	select: jest.Mock
	insert: jest.Mock
	update: jest.Mock
	delete: jest.Mock
	transaction: jest.Mock
	execute: jest.Mock
}

const canActForEnp = secretaryCanActForEnp as jest.MockedFunction<typeof secretaryCanActForEnp>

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

function recordedAssent(actorUserId: string, assentVersionId = "policy-v3"): Row {
	return {
		actorUserId,
		event: "assent_accepted",
		assentVersionId,
		quicksignProjectId: "project-1",
		appointmentId: null,
		documentFileObjectId: null,
		createdAt: new Date("2026-01-01T00:00:00.000Z"),
		metadata: {},
	}
}

function stringsIn(clause: unknown): Set<string> {
	const found = new Set<string>()
	const seen = new Set<unknown>()
	const walk = (value: unknown) => {
		if (typeof value === "string") {
			found.add(value)
			return
		}
		if (value === null || value === undefined || typeof value !== "object" || seen.has(value))
			return
		seen.add(value)
		if (Array.isArray(value)) {
			for (const child of value) walk(child)
			return
		}
		for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
			if (key === "table") continue
			walk(child)
		}
	}
	walk(clause)
	return found
}

/** The mock ignores SQL. Keep assent rows to the actor and scope the query names. */
function auditsMatching(clause: unknown): Row[] {
	const strings = stringsIn(clause)
	if (!strings.has("assent_accepted")) return state.audits
	return state.audits.filter(row => {
		if (row.event !== "assent_accepted") return false
		if (typeof row.actorUserId === "string" && !strings.has(row.actorUserId)) return false
		if (typeof row.quicksignProjectId === "string" && strings.has(row.quicksignProjectId))
			return true
		if (typeof row.appointmentId === "string" && strings.has(row.appointmentId)) return true
		return false
	})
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

	it("provisions a locked notary certificate signature field with the backdrop", () => {
		const source = readFileSync(join(__dirname, "qsign-signing.service.ts"), "utf8")
		const start = source.indexOf("async getNotarialBackdrop(")
		const end = source.indexOf("private async ensureNotaryCertificateSignatureField(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)
		expect(method).toMatch(/ensureNotaryCertificateSignatureField/)
		expect(method).toMatch(/certificatePages > 0/)
		// Ceremony viewers and the ENP's assigned secretary load through loadPlacementViewer
		// (which wraps loadParty); only the ENP or that secretary preparing it provisions
		// the cert field (#1005).
		expect(method).toMatch(/await this\.loadPlacementViewer\(/)
		expect(method).toMatch(/userId === party\.enpUserId \|\| party\.secretaryViewer/)
	})

	it("draws no 'Digitally signed on' stamp on the backdrop before anyone signs", () => {
		const source = readFileSync(join(__dirname, "qsign-signing.service.ts"), "utf8")
		const method = source.slice(
			source.indexOf("async getNotarialBackdrop("),
			source.indexOf("private async ensureNotaryCertificateSignatureField(")
		)
		expect(method).toMatch(/\.\.\.unsignedBackdropPrefill\(placement\.prefill\)/)
		expect(method).not.toMatch(/\.\.\.placement\.prefill/)
	})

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
		state.appointmentDocument = null
		state.inserts = []
		state.updates = []
		state.deletes = []
		state.locks = null
		state.audits = [recordedAssent("principal-1"), recordedAssent("enp-1")]
		state.locationAudits = []
		canActForEnp.mockReset()
		canActForEnp.mockResolvedValue(false)
		database.select.mockImplementation(() => ({
			from: (table: unknown) => ({
				where: (clause: unknown) =>
					chain(
						getTableName(table as Parameters<typeof getTableName>[0]) === "signing_audit_events"
							? auditsMatching(clause)
							: rowsFor(table)
					),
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
				where: () => {
					state.updates.push({
						table: getTableName(table as Parameters<typeof getTableName>[0]),
						values,
					})
					const result = Promise.resolve([])
					return Object.assign(result, { returning: () => Promise.resolve([]) })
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
		// A fresh stream per open: a test that calls the service in a loop reads the file each time.
		files.openDownloadStreamById.mockImplementation(async () => ({
			stream: Readable.from([Buffer.from(pdfBytes)]),
		}))
		// `scripts/run-jest.cjs` calls `jest.run()` and never sets NODE_ENV.
		// `jest-cli/bin/jest.js` sets it to "test" only when it is unset, so a
		// worker started by the package script keeps the parent value
		// (unset or development). These helpers throw unless it is "test".
		process.env.NODE_ENV = "test"
		setSigningGapsForTest({ replace: null, write: null, decline: null })
		setOpenValidEnpKeystoreForTest(null)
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

	it("replaces a qsign project's fields without completing the plot", async () => {
		ownerProject()
		const result = await service().replaceSigningFields("enp-1", quicksignScope, [field])
		expect(result.fields).toHaveLength(1)
		expect(result.fields[0]?.signed).toBe(false)
		expect(result.plotCompletedAt).toBeNull()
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
		expect(state.updates).toEqual([])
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

	it("lets a signer read the document and only their own fields", async () => {
		ownerProject()
		state.user = { email: "ada@example.com" }
		state.fields = [
			{
				id: "field-principal",
				role: "principal",
				type: "signature",
				quicksignSignerId: "signer-1",
				signerUserId: null,
				label: "Principal",
				page: 1,
				x: 72,
				y: 140,
				width: 160,
				height: 40,
				rotation: 0,
				signedAt: null,
			},
			{
				id: "field-notary",
				role: "notary",
				type: "signature",
				quicksignSignerId: "notary-1",
				signerUserId: null,
				label: "Notary",
				page: 1,
				x: 72,
				y: 200,
				width: 160,
				height: 40,
				rotation: 0,
				signedAt: null,
			},
		]
		const listed = await service().listSigningFields("ada-user", quicksignScope)
		expect(listed.map(field => field.id)).toEqual(["field-principal"])
		const document = await service().getSigningDocument("ada-user", quicksignScope)
		expect(document.url).toContain("https://signed.example/")
		expect(document.fileObjectId).toBe("file-1")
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

	it("keeps meeting audit rows on the appointment document without sending the draft", async () => {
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
		expect(stampedAt).toBeUndefined()
		expect(stamp).toBeUndefined()
		expect(result.plotCompletedAt).toBeNull()
		expect(state.inserts.find(insert => insert.table === "signing_audit_events")?.values).toEqual([
			expect.objectContaining({
				event: "field_placed",
				appointmentId: "appt-1",
				documentFileObjectId: "file-1",
				quicksignProjectId: null,
			}),
		])
	})

	it("keeps meeting audit rows on the appointment document and does not stamp a QuickSign project when none is linked", async () => {
		state.appointment = { id: "appt-1", enpUserId: "enp-1" }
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
		expect(result.plotCompletedAt).toBeNull()
		expect(state.updates).toEqual([])
		expect(state.inserts.find(insert => insert.table === "signing_audit_events")?.values).toEqual([
			expect.objectContaining({
				event: "field_placed",
				appointmentId: "appt-1",
				documentFileObjectId: "file-1",
				quicksignProjectId: null,
			}),
		])
	})

	it("does not complete a QuickSign plot while saving, but keeps meeting behavior", async () => {
		files.openDownloadStreamById.mockImplementation(async () => ({
			stream: Readable.from([Buffer.from(pdfBytes)]),
		}))
		ownerProject()
		const quicksign = await service().replaceSigningFields("enp-1", quicksignScope, [])
		expect(state.updates).toEqual([])
		expect(quicksign.plotCompletedAt).toBeNull()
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
		expect(meetingAt).toBeUndefined()
		expect(meetingStamp).toBeUndefined()
		expect(meeting.plotCompletedAt).toBeNull()
	})

	it("locks an unlinked ENP file project after the appointment and before the plot stamp", async () => {
		state.locks = []
		state.appointment = { id: "appt-1", enpUserId: "enp-1" }
		state.project = {
			id: "project-fallback",
			enpUserId: "enp-1",
			appointmentId: null,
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
		database.select.mockImplementation(() => ({
			from: (table: unknown) => ({
				where: (clause: unknown) => {
					const name = getTableName(table as Parameters<typeof getTableName>[0])
					let rows = rowsFor(table)
					if (name === "quicksign_projects" && clauseMentionsAppointment(clause)) {
						rows = []
					}
					return chain(rows)
				},
			}),
		}))
		const result = await service().replaceSigningFields(
			"enp-1",
			{ kind: "meeting", appointmentId: "appt-1", documentFileObjectId: "file-1" },
			[{ ...field, quicksignSignerId: null, signerUserId: "principal-1" }]
		)
		expect(state.locks).toEqual(["appt-1", "project-fallback"])
		expect(result.plotCompletedAt).toBeNull()
	})

	it("refuses a cancelled ENP-file fallback after the lock and writes nothing", async () => {
		state.locks = []
		state.appointment = { id: "appt-1", enpUserId: "enp-1" }
		state.project = {
			id: "project-fallback",
			enpUserId: "enp-1",
			appointmentId: null,
			documentFileObjectId: "file-1",
			signingProvider: "qsign",
			status: "cancelled",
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
		database.select.mockImplementation(() => ({
			from: (table: unknown) => ({
				where: (clause: unknown) => {
					const name = getTableName(table as Parameters<typeof getTableName>[0])
					let rows = rowsFor(table)
					if (name === "quicksign_projects" && clauseMentionsAppointment(clause)) {
						rows = []
					}
					return chain(rows)
				},
			}),
		}))
		await expect(
			service().replaceSigningFields(
				"enp-1",
				{ kind: "meeting", appointmentId: "appt-1", documentFileObjectId: "file-1" },
				[{ ...field, quicksignSignerId: null, signerUserId: "principal-1" }]
			)
		).rejects.toMatchObject({
			code: "CONFLICT",
			status: 409,
			message: "This signing was declined in Notario.PH by Qlegal.",
		})
		expect(state.locks).toEqual(["appt-1", "project-fallback"])
		expect(state.inserts).toEqual([])
		expect(state.updates).toEqual([])
		expect(state.deletes).toEqual([])
	})

	function signedField(overrides: Row = {}): Row {
		return {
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
			signatureValue: null,
			...overrides,
		}
	}

	it("stores a validated signature with a JS Date and a field_signed event, and refuses someone else's field", async () => {
		ownerProject()
		state.user = { email: "ada@example.com" }
		state.fields = [signedField()]
		const signed = await service().signSigningField("principal-1", {
			scope: quicksignScope,
			fieldId: "field-1",
			signatureType: "typed",
			signatureValue: "Ada Lovelace",
			clientTimezone: "Asia/Manila",
		})
		expect(signed.signed).toBe(true)
		expect(state.updates).toEqual([
			{
				table: "signing_document_fields",
				values: {
					signatureValue: "Ada Lovelace",
					signatureType: "typed",
					signedAt: expect.any(Date),
					updatedAt: expect.any(Date),
				},
			},
		])
		expect(state.inserts.find(insert => insert.table === "signing_audit_events")?.values).toEqual(
			expect.objectContaining({
				event: "field_signed",
				assentVersionId: null,
				clientTimezone: "Asia/Manila",
				metadata: { fieldId: "field-1", role: "principal", type: "signature" },
				createdAt: expect.any(Date),
			})
		)
		expect(JSON.stringify(state.inserts)).not.toContain("Ada Lovelace")

		state.updates = []
		state.fields = [signedField({ id: "field-2", quicksignSignerId: "signer-2" })]
		await expect(
			service().signSigningField("principal-1", {
				scope: quicksignScope,
				fieldId: "field-2",
				signatureType: "typed",
				signatureValue: "Ada Lovelace",
			})
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(state.updates).toEqual([])

		await expect(
			service().signSigningField("principal-1", {
				scope: quicksignScope,
				fieldId: "field-1",
				signatureType: "typed",
				signatureValue: "data:image/png;base64,QQ==",
			})
		).rejects.toMatchObject({ code: "BAD_REQUEST" })
	})

	function signingRequest(headers: Record<string, string>) {
		return { headers, socket: {} } as never
	}

	it("captures the trusted-hop IP and the allowed session check on a meeting field_signed row (QUA-707)", async () => {
		state.project = { id: "project-1", signingProvider: "qsign", plotCompletedAt: new Date() }
		state.appointment = { id: "appt-1", enpUserId: "enp-1", status: "in_session" }
		state.requests = [
			{
				id: "req-1",
				signerUserId: "principal-1",
				signerRole: "principal",
				signingProvider: "qsign",
				scheduledAt: null,
			},
		]
		state.user = { email: "ada@example.com" }
		state.audits = [
			{ ...recordedAssent("principal-1"), quicksignProjectId: null, appointmentId: "appt-1" },
		]
		state.fields = [signedField({ quicksignSignerId: null, signerUserId: "principal-1" })]
		state.locationAudits = [
			{ payload: { allowed: false, details: { formattedAddress: "Refused Place" } } },
			{ payload: { allowed: true, details: { formattedAddress: "Rizal St, Legazpi City" } } },
		]
		await service().signSigningField(
			"principal-1",
			{
				scope: { kind: "meeting", appointmentId: "appt-1", documentFileObjectId: "file-1" },
				fieldId: "field-1",
				signatureType: "typed",
				signatureValue: "Ada Lovelace",
			},
			undefined,
			// The forged leftmost hop must lose to the edge-observed last hop.
			signingRequest({ "x-forwarded-for": "203.0.113.99, 203.0.113.7" })
		)
		const audit = state.inserts.find(insert => insert.table === "signing_audit_events")
			?.values as Record<string, unknown>
		expect(audit.metadata).toEqual({
			fieldId: "field-1",
			role: "principal",
			type: "signature",
			clientIp: "203.0.113.7",
			location: "Rizal St, Legazpi City",
			locationSource: "session_location_verify",
		})
	})

	it("uses coarse edge headers on quicksign, never a session check, and omits absent facts (QUA-707)", async () => {
		ownerProject()
		state.user = { email: "ada@example.com" }
		state.fields = [signedField()]
		// A session-check row exists, but quicksign has no appointment to read it for.
		state.locationAudits = [
			{ payload: { allowed: true, details: { formattedAddress: "Should Not Appear" } } },
		]
		await service().signSigningField(
			"principal-1",
			{
				scope: quicksignScope,
				fieldId: "field-1",
				signatureType: "typed",
				signatureValue: "Ada Lovelace",
			},
			undefined,
			signingRequest({
				"x-forwarded-for": "203.0.113.7",
				"cf-ipcountry": "PH",
				"cf-ipcity": "Legazpi",
			})
		)
		const audit = state.inserts.find(insert => insert.table === "signing_audit_events")
			?.values as Record<string, unknown>
		expect(audit.metadata).toEqual({
			fieldId: "field-1",
			role: "principal",
			type: "signature",
			clientIp: "203.0.113.7",
			location: "Legazpi, PH",
			locationSource: "edge_headers",
		})

		state.inserts = []
		state.fields = [signedField()]
		await service().signSigningField(
			"principal-1",
			{
				scope: quicksignScope,
				fieldId: "field-1",
				signatureType: "typed",
				signatureValue: "Ada Lovelace",
			},
			undefined,
			signingRequest({})
		)
		const bare = state.inserts.find(insert => insert.table === "signing_audit_events")
			?.values as Record<string, unknown>
		// Nothing to capture: no placeholder keys, no "unknown" IP.
		expect(bare.metadata).toEqual({ fieldId: "field-1", role: "principal", type: "signature" })
	})

	it("stamps the same minimized capture on the completed row (QUA-707)", async () => {
		ownerProject()
		state.user = { email: "ada@example.com" }
		state.fields = [
			signedField({
				signedAt: new Date("2026-11-11T00:00:00.000Z"),
				signatureValue: "Ada Lovelace",
			}),
		]
		await service().completeSigning(
			"principal-1",
			"session-1",
			{ scope: quicksignScope, assentVersionId: "policy-v3" },
			undefined,
			signingRequest({ "x-forwarded-for": "203.0.113.7", "cf-ipcountry": "PH" })
		)
		const completed = state.inserts
			.filter(insert => insert.table === "signing_audit_events")
			.flatMap(insert => (Array.isArray(insert.values) ? insert.values : [insert.values]))
			.find(row => (row as Record<string, unknown>).event === "completed") as Record<
			string,
			unknown
		>
		expect(completed.metadata).toEqual({
			role: "principal",
			clientIp: "203.0.113.7",
			location: "PH",
			locationSource: "edge_headers",
		})
	})

	it("stamps the capture on every sign-all field_signed row, beside batchId (QUA-707)", async () => {
		ownerProject()
		state.user = { email: "ada@example.com" }
		state.fields = [signedField({ id: "sig-1" }), signedField({ id: "sig-2" })]
		const result = await service().signAllSigningFields(
			"principal-1",
			"session-1",
			{
				scope: quicksignScope,
				assentVersionId: "policy-v3",
				signatureType: "typed",
				signatureValue: "Ada Lovelace",
			},
			undefined,
			signingRequest({
				"x-forwarded-for": "203.0.113.99, 203.0.113.7",
				"cf-ipcountry": "PH",
				"cf-ipcity": "Legazpi",
			})
		)
		const audits = state.inserts.find(insert => insert.table === "signing_audit_events")
			?.values as Array<{ event: string; metadata: Record<string, unknown> }>
		const captured = { clientIp: "203.0.113.7", location: "Legazpi, PH" as const }
		expect(audits.filter(row => row.event === "field_signed").map(row => row.metadata)).toEqual([
			{
				fieldId: "sig-1",
				role: "principal",
				type: "signature",
				batchId: result.batchId,
				...captured,
				locationSource: "edge_headers",
			},
			{
				fieldId: "sig-2",
				role: "principal",
				type: "signature",
				batchId: result.batchId,
				...captured,
				locationSource: "edge_headers",
			},
		])
	})

	it("stamps the capture on every auto-filled field_signed row, beside autoFilledFrom (QUA-707)", async () => {
		state.project = { id: "project-1", signingProvider: "qsign", plotCompletedAt: new Date() }
		state.appointment = { id: "appt-1", enpUserId: "enp-1", status: "in_session" }
		state.requests = [
			{
				id: "req-1",
				signerUserId: "principal-1",
				signerRole: "principal",
				signingProvider: "qsign",
				scheduledAt: null,
			},
		]
		state.user = { email: "ada@example.com" }
		state.audits = [
			{ ...recordedAssent("principal-1"), quicksignProjectId: null, appointmentId: "appt-1" },
		]
		state.fields = [
			signedField({ id: "sig-1", quicksignSignerId: null, signerUserId: "principal-1" }),
			signedField({ id: "sig-2", quicksignSignerId: null, signerUserId: "principal-1" }),
		]
		state.locationAudits = [
			{ payload: { allowed: true, details: { formattedAddress: "Rizal St, Legazpi City" } } },
		]
		await service().autoFillSigningFields(
			"principal-1",
			{
				scope: { kind: "meeting", appointmentId: "appt-1", documentFileObjectId: "file-1" },
				fieldId: "sig-1",
				signatureType: "typed",
				signatureValue: "Ada Lovelace",
			},
			undefined,
			signingRequest({ "x-forwarded-for": "203.0.113.7" })
		)
		const audits = state.inserts.find(insert => insert.table === "signing_audit_events")
			?.values as Array<{ event: string; metadata: Record<string, unknown> }>
		// The session check wins over edge headers on every row the auto-fill wrote.
		for (const row of audits) {
			expect(row.metadata).toMatchObject({
				clientIp: "203.0.113.7",
				location: "Rizal St, Legazpi City",
				locationSource: "session_location_verify",
			})
		}
		expect(audits).toHaveLength(2)
		expect(audits[1]?.metadata).toMatchObject({ autoFilledFrom: "sig-1" })
	})

	it("auto-fills a principal's other unsigned signature fields from their first signature only", async () => {
		ownerProject()
		state.user = { email: "ada@example.com" }
		state.fields = [
			signedField({ id: "sig-1" }),
			signedField({ id: "sig-2" }),
			signedField({ id: "ini-1", type: "initials" }),
			signedField({ id: "other-sig", quicksignSignerId: "signer-2" }),
			signedField({
				id: "cert",
				role: "notary",
				quicksignSignerId: "notary-1",
				purpose: "notary_certificate_signature",
			}),
		]
		const result = await service().autoFillSigningFields("principal-1", {
			scope: quicksignScope,
			fieldId: "sig-1",
			signatureType: "typed",
			signatureValue: "Ada Lovelace",
			clientTimezone: "Asia/Manila",
		})
		expect(result.signedFieldIds).toEqual(["sig-1", "sig-2"])
		expect(result.batchId).toEqual(expect.any(String))
		expect(result.fields.every(row => row.signed)).toBe(true)
		expect(state.updates).toHaveLength(2)
		const audits = state.inserts.find(insert => insert.table === "signing_audit_events")
			?.values as Array<{ event: string; metadata: Record<string, unknown> }>
		expect(audits.map(row => row.event)).toEqual(["field_signed", "field_signed"])
		expect(audits[0]?.metadata).toEqual({
			fieldId: "sig-1",
			role: "principal",
			type: "signature",
			batchId: result.batchId,
		})
		expect(audits[1]?.metadata).toEqual({
			fieldId: "sig-2",
			role: "principal",
			type: "signature",
			batchId: result.batchId,
			autoFilledFrom: "sig-1",
		})
		expect(JSON.stringify(state.inserts)).not.toContain("Ada Lovelace")
	})

	it("fills initials separately from signatures", async () => {
		ownerProject()
		state.user = { email: "ada@example.com" }
		state.fields = [
			signedField({ id: "sig-1", signedAt: new Date(), signatureValue: "Ada Lovelace" }),
			signedField({ id: "ini-1", type: "initials" }),
			signedField({ id: "ini-2", type: "initials" }),
			signedField({ id: "sig-2" }),
		]
		const result = await service().autoFillSigningFields("principal-1", {
			scope: quicksignScope,
			fieldId: "ini-1",
			signatureType: "typed",
			signatureValue: "AL",
		})
		expect(result.signedFieldIds).toEqual(["ini-1", "ini-2"])
		expect(state.updates).toHaveLength(2)
	})

	it("signs only the one field on a redo, once the signer already has a signature", async () => {
		ownerProject()
		state.user = { email: "ada@example.com" }
		state.fields = [
			signedField({ id: "sig-1" }),
			signedField({ id: "sig-2", signedAt: new Date(), signatureValue: "Ada Lovelace" }),
			signedField({ id: "sig-3" }),
		]
		const result = await service().autoFillSigningFields("principal-1", {
			scope: quicksignScope,
			fieldId: "sig-1",
			signatureType: "typed",
			signatureValue: "Ada Lovelace",
		})
		expect(result).toMatchObject({ batchId: null, signedFieldIds: ["sig-1"] })
		expect(state.updates).toHaveLength(1)
		const audits = state.inserts.find(insert => insert.table === "signing_audit_events")
			?.values as Array<{ metadata: Record<string, unknown> }>
		expect(audits).toHaveLength(1)
		expect(audits[0]?.metadata).toEqual({ fieldId: "sig-1", role: "principal", type: "signature" })
	})

	it("refuses to auto-fill from someone else's field or an already signed field, and writes nothing", async () => {
		ownerProject()
		state.user = { email: "ada@example.com" }
		state.fields = [
			signedField({ id: "other-sig", quicksignSignerId: "signer-2" }),
			signedField({ id: "sig-1", signedAt: new Date(), signatureValue: "Ada Lovelace" }),
		]
		await expect(
			service().autoFillSigningFields("principal-1", {
				scope: quicksignScope,
				fieldId: "other-sig",
				signatureType: "typed",
				signatureValue: "Ada Lovelace",
			})
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		await expect(
			service().autoFillSigningFields("principal-1", {
				scope: quicksignScope,
				fieldId: "sig-1",
				signatureType: "typed",
				signatureValue: "Ada Lovelace",
			})
		).rejects.toMatchObject({ code: "CONFLICT" })
		expect(state.updates).toEqual([])
		expect(state.inserts).toEqual([])
	})

	it("ENP: the first signature also fills their own notary certificate field, never a principal's", async () => {
		ownerProject()
		state.signers = [
			{ id: "signer-1", role: "principal", email: "ada@example.com", signedAt: new Date() },
			{ id: "notary-1", role: "notary", email: "enp@example.com" },
		]
		state.user = { email: "enp@example.com" }
		const notaryField = { role: "notary", quicksignSignerId: "notary-1" }
		state.fields = [
			signedField({ id: "principal-sig", signedAt: new Date(), signatureValue: "Ada Lovelace" }),
			signedField({ id: "enp-sig", ...notaryField }),
			signedField({ id: "enp-ini", type: "initials", ...notaryField }),
			signedField({ id: "cert", purpose: "notary_certificate_signature", ...notaryField }),
		]
		const result = await service().autoFillSigningFields("enp-1", {
			scope: quicksignScope,
			fieldId: "enp-sig",
			signatureType: "typed",
			signatureValue: "Elena Reyes",
		})
		expect(result.signedFieldIds).toEqual(["enp-sig", "cert"])
		expect(state.updates).toHaveLength(2)
	})

	it("ENP: a redo of one field leaves the signed certificate field as it is", async () => {
		ownerProject()
		state.signers = [
			{ id: "signer-1", role: "principal", email: "ada@example.com", signedAt: new Date() },
			{ id: "notary-1", role: "notary", email: "enp@example.com" },
		]
		state.user = { email: "enp@example.com" }
		const notaryField = { role: "notary", quicksignSignerId: "notary-1" }
		state.fields = [
			signedField({ id: "enp-sig", ...notaryField }),
			signedField({
				id: "cert",
				purpose: "notary_certificate_signature",
				signedAt: new Date(),
				signatureValue: "Elena Reyes",
				...notaryField,
			}),
		]
		const result = await service().autoFillSigningFields("enp-1", {
			scope: quicksignScope,
			fieldId: "enp-sig",
			signatureType: "typed",
			signatureValue: "Elena Reyes",
		})
		expect(result.signedFieldIds).toEqual(["enp-sig"])
		expect(state.updates).toHaveLength(1)
	})

	it("clears one of the signer's own fields with a field_cleared event and nothing else", async () => {
		ownerProject()
		state.user = { email: "ada@example.com" }
		state.fields = [
			signedField({
				id: "sig-1",
				signedAt: new Date("2026-01-01T00:00:00.000Z"),
				signatureValue: "Ada Lovelace",
				signatureType: "typed",
			}),
		]
		const cleared = await service().clearSigningField("principal-1", {
			scope: quicksignScope,
			fieldId: "sig-1",
		})
		expect(cleared).toMatchObject({ id: "sig-1", signed: false })
		expect(state.updates).toEqual([
			{
				table: "signing_document_fields",
				values: {
					signatureValue: null,
					signatureType: null,
					signedAt: null,
					updatedAt: expect.any(Date),
				},
			},
		])
		expect(state.inserts.find(insert => insert.table === "signing_audit_events")?.values).toEqual(
			expect.objectContaining({
				event: "field_cleared",
				metadata: { fieldId: "sig-1", role: "principal", type: "signature" },
			})
		)
	})

	it("refuses to clear someone else's field or after completing, and leaves an unsigned field alone", async () => {
		ownerProject()
		state.user = { email: "ada@example.com" }
		state.fields = [
			signedField({ id: "other-sig", quicksignSignerId: "signer-2", signatureValue: "Grace" }),
		]
		await expect(
			service().clearSigningField("principal-1", { scope: quicksignScope, fieldId: "other-sig" })
		).rejects.toMatchObject({ code: "FORBIDDEN" })

		state.fields = [signedField({ id: "sig-1" })]
		const untouched = await service().clearSigningField("principal-1", {
			scope: quicksignScope,
			fieldId: "sig-1",
		})
		expect(untouched.signed).toBe(false)
		expect(state.updates).toEqual([])

		state.fields = [signedField({ id: "sig-1", signedAt: new Date(), signatureValue: "Ada" })]
		state.signers = [
			{ id: "signer-1", role: "principal", email: "ada@example.com", signedAt: new Date() },
		]
		await expect(
			service().clearSigningField("principal-1", { scope: quicksignScope, fieldId: "sig-1" })
		).rejects.toMatchObject({ code: "CONFLICT" })
		expect(state.updates).toEqual([])
		expect(state.inserts).toEqual([])
	})

	// BC-14: a client cannot alter the orientation of a plotted signature.
	it("refuses every client rotation, signed or not, and writes nothing", async () => {
		ownerProject()
		state.user = { email: "ada@example.com" }
		for (const fieldRow of [
			signedField(),
			signedField({
				signedAt: new Date("2026-01-01T00:00:00.000Z"),
				signatureValue: "Ada Lovelace",
				signatureType: "typed",
			}),
		]) {
			state.fields = [fieldRow]
			await expect(
				service().rotateSigningField("principal-1", {
					scope: quicksignScope,
					fieldId: "field-1",
					rotation: 90,
				})
			).rejects.toMatchObject({
				code: "FORBIDDEN",
				message: "Only the notary can change the orientation of a plotted signature.",
			})
		}
		expect(state.updates).toEqual([])
		expect(state.inserts).toEqual([])
	})

	function notaryRotationSetup(fields: Row[]): void {
		ownerProject()
		// The notary row first: the fake ignores WHERE, and the completed check reads one row.
		state.signers = [
			{ id: "notary-1", role: "notary", email: "enp@example.com" },
			{ id: "signer-1", role: "principal", email: "ada@example.com", signedAt: new Date() },
		]
		state.user = { email: "enp@example.com" }
		state.fields = fields
	}
	const notaryOwned = { role: "notary", quicksignSignerId: "notary-1" }

	it("ENP: stores the notary's rotation on their own field without touching the ink", async () => {
		notaryRotationSetup([signedField({ id: "enp-sig", ...notaryOwned })])
		const rotated = await service().rotateSigningField("enp-1", {
			scope: quicksignScope,
			fieldId: "enp-sig",
			rotation: 90,
		})
		expect(rotated.rotation).toBe(90)
		expect(state.updates).toEqual([
			{
				table: "signing_document_fields",
				values: { rotation: 90, updatedAt: expect.any(Date) },
			},
		])
		expect(state.inserts).toEqual([])
	})

	it("ENP: writes nothing when the rotation is unchanged", async () => {
		notaryRotationSetup([signedField({ id: "enp-sig", rotation: 270, ...notaryOwned })])
		const rotated = await service().rotateSigningField("enp-1", {
			scope: quicksignScope,
			fieldId: "enp-sig",
			rotation: 270,
		})
		expect(rotated.rotation).toBe(270)
		expect(state.updates).toEqual([])
	})

	it("ENP: refuses the locked certificate slot", async () => {
		notaryRotationSetup([
			signedField({ id: "cert", purpose: "notary_certificate_signature", ...notaryOwned }),
		])
		await expect(
			service().rotateSigningField("enp-1", {
				scope: quicksignScope,
				fieldId: "cert",
				rotation: 90,
			})
		).rejects.toMatchObject({ code: "BAD_REQUEST" })
		expect(state.updates).toEqual([])
	})

	it("refuses to rotate on a cancelled QuickSign project", async () => {
		notaryRotationSetup([signedField({ id: "enp-sig", ...notaryOwned })])
		state.project = { ...state.project, status: "cancelled", cancelReason: "Wrong terms" }
		await expect(
			service().rotateSigningField("enp-1", {
				scope: quicksignScope,
				fieldId: "enp-sig",
				rotation: 90,
			})
		).rejects.toMatchObject({ code: "CONFLICT", status: 409 })
		expect(state.updates).toEqual([])
	})

	it("keeps the IEN schedule gate on meeting_signature_requests.scheduled_at", async () => {
		state.project = { id: "project-1", signingProvider: "qsign", plotCompletedAt: new Date() }
		// in_session so the live-session gate passes and the schedule gate is the one that rejects
		state.appointment = { id: "appt-1", enpUserId: "enp-1", status: "in_session" }
		state.requests = [
			{
				id: "req-1",
				signerUserId: "principal-1",
				signerRole: "principal",
				signingProvider: "qsign",
				scheduledAt: new Date("2999-01-01T00:00:00.000Z"),
			},
		]
		state.user = { email: "ada@example.com" }
		state.fields = [signedField({ quicksignSignerId: null, signerUserId: "principal-1" })]
		await expect(
			service().signSigningField("principal-1", {
				scope: { kind: "meeting", appointmentId: "appt-1", documentFileObjectId: "file-1" },
				fieldId: "field-1",
				signatureType: "typed",
				signatureValue: "Ada Lovelace",
			})
		).rejects.toMatchObject({ code: "CONFLICT", message: expect.stringContaining("Available at") })
		expect(state.updates).toEqual([])
	})

	it("blocks meeting ink before the appointment is in_session", async () => {
		state.appointment = { id: "appt-1", enpUserId: "enp-1", status: "confirmed" }
		state.requests = [
			{
				id: "req-1",
				signerUserId: "principal-1",
				signerRole: "principal",
				signingProvider: "qsign",
				scheduledAt: null,
			},
		]
		state.user = { email: "ada@example.com" }
		state.fields = [signedField({ quicksignSignerId: null, signerUserId: "principal-1" })]
		await expect(
			service().signSigningField("principal-1", {
				scope: { kind: "meeting", appointmentId: "appt-1", documentFileObjectId: "file-1" },
				fieldId: "field-1",
				signatureType: "typed",
				signatureValue: "Ada Lovelace",
			})
		).rejects.toMatchObject({
			code: "CONFLICT",
			message: expect.stringContaining("Join the live session"),
		})
		expect(state.updates).toEqual([])
	})

	it("stores SignerFlow assentVersionId on the earlier assent and notifies the next turn", async () => {
		ownerProject()
		state.user = { email: "ada@example.com" }
		state.fields = [
			signedField({
				signedAt: new Date("2026-11-11T00:00:00.000Z"),
				signatureValue: "Ada Lovelace",
			}),
		]
		const body = completeQsignSignatureRequestFromSignerFlow({
			assentVersionId: "policy-v3",
			assentPresentationId: "upstream-presentation",
		})
		const parsed = CompleteQsignSignatureRequestSchema.parse(body)
		expect(parsed).toEqual({ assentVersionId: "policy-v3" })
		const nextTurn = { sendSequentialIenInvitesIfDue: jest.fn(async () => undefined) }
		const signing = new QsignSigningService(files as never, undefined, nextTurn)
		const result = await signing.completeSigning("principal-1", "session-1", {
			scope: quicksignScope,
			...parsed,
		})
		expect(result).toEqual({
			signedAt: expect.any(String),
			role: "principal",
			assentVersionId: "policy-v3",
			// Only the ENP's seal reports frame skips (QUA-630).
			frameSkips: [],
		})
		expect(state.updates).toContainEqual({
			table: "quicksign_signers",
			values: { signedAt: expect.any(Date), updatedAt: expect.any(Date) },
		})
		const audits = state.inserts.find(insert => insert.table === "signing_audit_events")
			?.values as Row[]
		expect(audits).toEqual([expect.objectContaining({ event: "completed" })])
		expect(audits.some(row => row.event === "assent_accepted")).toBe(false)
		expect(state.audits).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					actorUserId: "principal-1",
					event: "assent_accepted",
					assentVersionId: "policy-v3",
				}),
			])
		)
		expect(JSON.stringify(audits)).not.toContain("upstream-presentation")
		expect(nextTurn.sendSequentialIenInvitesIfDue).toHaveBeenCalledWith("project-1")
	})

	it("also marks the linked meeting request signed when a QuickSign signer completes", async () => {
		ownerProject()
		state.project = {
			...state.project,
			appointmentId: "appt-1",
			documentFileObjectId: "file-1",
			status: "pending_signatures",
		}
		state.appointment = { id: "appt-1", enpUserId: "enp-1", status: "pending" }
		state.requests = [
			{
				signerUserId: "principal-1",
				signerRole: "principal",
				signingOrder: 1,
				status: "pending",
			},
			{
				signerUserId: "enp-1",
				signerRole: "notary",
				signingOrder: 2,
				status: "pending",
			},
		]
		state.user = { email: "ada@example.com" }
		state.fields = [
			signedField({
				signedAt: new Date("2026-11-11T00:00:00.000Z"),
				signatureValue: "Ada Lovelace",
			}),
		]
		const result = await service().completeSigning("principal-1", "session-1", {
			scope: quicksignScope,
			assentVersionId: "policy-v3",
		})
		expect(result.signedAt).toEqual(expect.any(String))
		expect(state.updates).toContainEqual({
			table: "quicksign_signers",
			values: { signedAt: expect.any(Date), updatedAt: expect.any(Date) },
		})
		expect(state.updates).toContainEqual({
			table: "meeting_signature_requests",
			values: { signedAt: expect.any(Date), updatedAt: expect.any(Date), status: "signed" },
		})
	})

	it("returns the email-mfa step-up shape when completion has no valid code", async () => {
		ownerProject()
		state.user = { email: "ada@example.com" }
		state.fields = [signedField({ signedAt: new Date(), signatureValue: "Ada Lovelace" })]
		const stepUp = {
			getStatus: jest.fn(async () => ({ enabled: true, mfaVerified: false })),
			verifyOtp: jest.fn(async () => ({ ok: true as const })),
		}
		const signing = new QsignSigningService(files as never, stepUp)
		const input = {
			scope: quicksignScope,
			assentVersionId: "policy-v3",
		}
		await expect(signing.completeSigning("principal-1", "session-1", input)).rejects.toMatchObject({
			code: "FORBIDDEN",
			data: { code: "STEP_UP_REQUIRED", stepUp: true },
		})
		try {
			await signing.completeSigning("principal-1", "session-1", input)
			throw new Error("expected step-up")
		} catch (error) {
			expect(isStepUp(error)).toBe(true)
		}
		expect(stepUp.verifyOtp).not.toHaveBeenCalled()
		expect(state.updates).toEqual([])

		await signing.completeSigning("principal-1", "session-1", { ...input, mfaCode: "123456" })
		expect(stepUp.verifyOtp).toHaveBeenCalledWith({
			userId: "principal-1",
			sessionId: "session-1",
			otp: "123456",
		})
	})

	it("does not consume a step-up code when the ceremony is already closed", async () => {
		ownerProject()
		state.project = { ...state.project, status: "cancelled" }
		state.user = { email: "ada@example.com" }
		state.fields = [signedField({ signedAt: new Date(), signatureValue: "Ada Lovelace" })]
		const stepUp = {
			getStatus: jest.fn(async () => ({ enabled: true, mfaVerified: false })),
			verifyOtp: jest.fn(async () => ({ ok: true as const })),
		}
		await expect(
			new QsignSigningService(files as never, stepUp).completeSigning("principal-1", "session-1", {
				scope: quicksignScope,
				assentVersionId: "policy-v3",
				mfaCode: "123456",
			})
		).rejects.toMatchObject({ code: "CONFLICT", status: 409 })
		expect(stepUp.verifyOtp).not.toHaveBeenCalled()
		expect(state.updates).toEqual([])
		expect(state.inserts).toEqual([])
	})

	it("declines the linked appointment when the QuickSign project has appointment_id", async () => {
		ownerProject()
		state.project = {
			...state.project,
			appointmentId: "appt-1",
			documentFileObjectId: "file-1",
			status: "pending_signatures",
		}
		state.appointment = { id: "appt-1", status: "pending" }
		state.user = { email: "ada@example.com" }
		const result = await service().declineSigning("principal-1", {
			scope: quicksignScope,
			reason: "Changed my mind",
		})
		expect(result).toEqual({ declined: true })
		expect(state.updates).toContainEqual({
			table: "appointments",
			values: {
				status: "declined",
				declineReason: "Changed my mind",
				updatedAt: expect.any(Date),
			},
		})
		expect(state.updates).toContainEqual({
			table: "quicksign_projects",
			values: {
				status: "cancelled",
				cancelReason: "Changed my mind",
				updatedAt: expect.any(Date),
			},
		})
	})

	it("returns NOTARY_SIGNS_LAST with otherSignersPending while a principal is unsigned", async () => {
		ownerProject()
		state.signers = [
			{ id: "signer-1", role: "principal", email: "ada@example.com", signedAt: null },
			{ id: "notary-1", role: "notary", email: "enp@example.com" },
		]
		state.user = { email: "enp@example.com" }
		state.fields = [
			signedField({
				id: "field-n",
				role: "notary",
				quicksignSignerId: "notary-1",
				signedAt: new Date(),
				signatureValue: "ENP",
			}),
		]
		await expect(
			service().completeSigning("enp-1", "session-1", {
				scope: quicksignScope,
				assentVersionId: "policy-v3",
				p12Base64: "QUJD",
				passphrase: "phrase-value",
			})
		).rejects.toMatchObject({
			code: "CONFLICT",
			data: { code: "NOTARY_SIGNS_LAST", otherSignersPending: true },
		})
		expect(state.updates).toEqual([])
	})

	it("hands a valid ENP keystore to the notarize stub and never stores the passphrase", async () => {
		ownerProject()
		state.signers = [
			{ id: "signer-1", role: "principal", email: "ada@example.com", signedAt: new Date() },
			{ id: "notary-1", role: "notary", email: "enp@example.com" },
		]
		state.user = { email: "enp@example.com" }
		state.fields = [
			signedField({
				id: "field-n",
				role: "notary",
				quicksignSignerId: "notary-1",
				signedAt: new Date(),
				signatureValue: "ENP",
			}),
		]
		const passphrase = "super-secret-passphrase"
		const p12Base64 = "not-a-real-keystore-base64"
		let opened = 0
		setOpenValidEnpKeystoreForTest(async () => {
			opened += 1
		})
		await expect(
			service().completeSigning("enp-1", "session-1", {
				scope: quicksignScope,
				assentVersionId: "policy-v3",
				p12Base64,
				passphrase,
			})
		).rejects.toMatchObject({
			code: "NOT_IMPLEMENTED",
			data: { code: "NOTARIZE_PENDING_FEAT_008" },
		})
		expect(opened).toBe(1)
		const stored = JSON.stringify({ inserts: state.inserts, updates: state.updates })
		expect(stored).not.toContain(passphrase)
		expect(stored).not.toContain(p12Base64)
		expect(state.updates).toEqual([])
		expect(state.inserts).toEqual([])

		state.project = { ...state.project, signingProvider: "doconchain" }
		opened = 0
		await expect(
			service().completeSigning("enp-1", "session-1", {
				scope: quicksignScope,
				assentVersionId: "policy-v3",
				p12Base64,
				passphrase,
			})
		).rejects.toMatchObject({ code: "CONFLICT" })
		expect(opened).toBe(0)
	})

	it("refuses a keystore that does not open and does not echo the passphrase", async () => {
		ownerProject()
		state.signers = [
			{ id: "signer-1", role: "principal", email: "ada@example.com", signedAt: new Date() },
			{ id: "notary-1", role: "notary", email: "enp@example.com" },
		]
		state.user = { email: "enp@example.com" }
		state.fields = [
			signedField({
				role: "notary",
				quicksignSignerId: "notary-1",
				signedAt: new Date(),
				signatureValue: "ENP",
			}),
		]
		const passphrase = "super-secret-passphrase"
		await expect(
			service().completeSigning("enp-1", "session-1", {
				scope: quicksignScope,
				assentVersionId: "policy-v3",
				p12Base64: "%%%%",
				passphrase,
			})
		).rejects.toThrow(/keystore|PKCS|certificate|password/i)
		await service()
			.completeSigning("enp-1", "session-1", {
				scope: quicksignScope,
				assentVersionId: "policy-v3",
				p12Base64: "%%%%",
				passphrase,
			})
			.catch((error: unknown) => {
				const message = error instanceof Error ? error.message : ""
				expect(message).not.toContain(passphrase)
				expect(message).not.toContain("%%%%")
			})
		expect(JSON.stringify(state.inserts)).not.toContain(passphrase)
	})

	it("runs the existing cancel path and stores a declined event", async () => {
		ownerProject()
		state.user = { email: "ada@example.com" }
		const result = await service().declineSigning("principal-1", {
			scope: quicksignScope,
			reason: "Wrong terms",
		})
		expect(result).toEqual({ declined: true })
		expect(state.updates).toContainEqual({
			table: "quicksign_projects",
			values: {
				status: "cancelled",
				cancelReason: "Wrong terms",
				updatedAt: expect.any(Date),
			},
		})
		expect(state.updates.some(update => update.table === "document_review_requests")).toBe(true)
		expect(state.inserts.find(insert => insert.table === "signing_audit_events")?.values).toEqual(
			expect.objectContaining({
				event: "declined",
				metadata: { reason: "Wrong terms", role: "principal" },
				createdAt: expect.any(Date),
			})
		)
	})

	it("refuses a second decline and a later sign on a cancelled QuickSign project without writes", async () => {
		ownerProject()
		state.project = { ...state.project, status: "cancelled", cancelReason: "Wrong terms" }
		state.user = { email: "ada@example.com" }
		state.fields = [signedField()]
		await expect(
			service().declineSigning("principal-1", { scope: quicksignScope, reason: "Again" })
		).rejects.toMatchObject({ code: "CONFLICT", status: 409 })
		await expect(
			service().signSigningField("principal-1", {
				scope: quicksignScope,
				fieldId: "field-1",
				signatureType: "typed",
				signatureValue: "Ada Lovelace",
			})
		).rejects.toMatchObject({ code: "CONFLICT", status: 409 })
		expect(state.updates).toEqual([])
		expect(state.inserts).toEqual([])
	})

	it("declines a meeting with no QuickSign project by setting the appointment to declined", async () => {
		state.appointment = { id: "appt-1", enpUserId: "enp-1", status: "pending" }
		state.requests = [
			{
				id: "req-1",
				signerUserId: "principal-1",
				signerRole: "principal",
				signingProvider: "qsign",
			},
		]
		state.user = { email: "ada@example.com" }
		const meetingScope = {
			kind: "meeting" as const,
			appointmentId: "appt-1",
			documentFileObjectId: "file-1",
		}
		const result = await service().declineSigning("principal-1", {
			scope: meetingScope,
			reason: "Changed my mind",
		})
		expect(result).toEqual({ declined: true })
		expect(state.updates).toContainEqual({
			table: "appointments",
			values: {
				status: "declined",
				declineReason: "Changed my mind",
				updatedAt: expect.any(Date),
			},
		})
		expect(state.updates.some(update => update.table === "quicksign_projects")).toBe(false)
		expect(state.inserts.find(insert => insert.table === "signing_audit_events")?.values).toEqual(
			expect.objectContaining({
				event: "declined",
				appointmentId: "appt-1",
				quicksignProjectId: null,
				createdAt: expect.any(Date),
			})
		)

		state.updates = []
		state.inserts = []
		state.appointment = { ...state.appointment, status: "declined" }
		state.fields = [signedField({ quicksignSignerId: null, signerUserId: "principal-1" })]
		await expect(
			service().signSigningField("principal-1", {
				scope: meetingScope,
				fieldId: "field-1",
				signatureType: "typed",
				signatureValue: "Ada Lovelace",
			})
		).rejects.toMatchObject({ code: "CONFLICT", status: 409 })
		expect(state.updates).toEqual([])
		expect(state.inserts).toEqual([])
	})

	it("returns what the seal went out without, so the ENP is told at Complete (QUA-630 AC2)", async () => {
		ownerProject()
		state.signers = [
			{ id: "signer-1", role: "principal", email: "ada@example.com", signedAt: new Date() },
			{ id: "notary-1", role: "notary", email: "enp@example.com" },
		]
		state.user = { email: "enp@example.com" }
		state.fields = [
			signedField({
				id: "field-n",
				role: "notary",
				quicksignSignerId: "notary-1",
				signedAt: new Date(),
				signatureValue: "ENP",
			}),
		]
		setOpenValidEnpKeystoreForTest(async () => undefined)
		const frameSkips = [
			{
				pageNumber: 3,
				part: "footer" as const,
				code: "PAGE_TOO_SMALL" as const,
				reason: "page cannot hold the notarial frame",
				message: "Page 3: The seal card was left off because the page is too small to hold it.",
			},
		]
		const signing = new QsignSigningService(files as never, undefined, undefined, undefined, {
			complete: async (_ctx, persistCeremony) => {
				await persistCeremony()
				return { frameSkips }
			},
		})
		const result = await signing.completeSigning("enp-1", "session-1", {
			scope: quicksignScope,
			assentVersionId: "policy-v3",
			p12Base64: "not-a-real-keystore-base64",
			passphrase: "pw",
		})
		expect(result.role).toBe("notary")
		expect(result.frameSkips).toEqual(frameSkips)
	})

	it("commits the notary ceremony once when the handoff calls persistCeremony", async () => {
		ownerProject()
		state.signers = [
			{ id: "signer-1", role: "principal", email: "ada@example.com", signedAt: new Date() },
			{ id: "notary-1", role: "notary", email: "enp@example.com" },
		]
		state.user = { email: "enp@example.com" }
		state.fields = [
			signedField({
				id: "field-n",
				role: "notary",
				quicksignSignerId: "notary-1",
				signedAt: new Date(),
				signatureValue: "ENP",
			}),
		]
		const passphrase = "super-secret-passphrase"
		const p12Base64 = "not-a-real-keystore-base64"
		setOpenValidEnpKeystoreForTest(async () => undefined)
		let calls = 0
		const signing = new QsignSigningService(files as never, undefined, undefined, undefined, {
			complete: async (_ctx, persistCeremony) => {
				calls += 1
				await persistCeremony()
			},
		})
		const result = await signing.completeSigning("enp-1", "session-1", {
			scope: quicksignScope,
			assentVersionId: "policy-v3",
			p12Base64,
			passphrase,
		})
		expect(calls).toBe(1)
		expect(result.role).toBe("notary")
		expect(state.updates).toEqual([
			{
				table: "quicksign_signers",
				values: { signedAt: expect.any(Date), updatedAt: expect.any(Date) },
			},
		])
		const audits = state.inserts.find(insert => insert.table === "signing_audit_events")
			?.values as Row[]
		expect(audits).toEqual([expect.objectContaining({ event: "completed" })])
		expect(JSON.stringify({ inserts: state.inserts, updates: state.updates })).not.toContain(
			passphrase
		)
		expect(JSON.stringify({ inserts: state.inserts, updates: state.updates })).not.toContain(
			p12Base64
		)
	})

	it("a failed seal leaves the notary unsigned so Complete can be retried", async () => {
		ownerProject()
		state.appointment = { id: "appt-1", enpUserId: "enp-1", status: "in_session" }
		state.signers = [
			{ id: "signer-1", role: "principal", email: "ada@example.com", signedAt: new Date() },
			{ id: "notary-1", role: "notary", email: "enp@example.com" },
		]
		state.user = { email: "enp@example.com" }
		state.fields = [
			signedField({
				id: "field-n",
				role: "notary",
				quicksignSignerId: "notary-1",
				signedAt: new Date(),
				signatureValue: "ENP",
			}),
		]
		setOpenValidEnpKeystoreForTest(async () => undefined)
		let calls = 0
		const signing = new QsignSigningService(files as never, undefined, undefined, undefined, {
			complete: async (_ctx, persistCeremony) => {
				calls += 1
				if (calls === 1) {
					throw sealFailure(new TypeError("cms rewrite failed"), {
						projectId: "project-1",
						title: "Deed of Sale.pdf",
					})
				}
				await persistCeremony()
			},
		})
		const input = {
			scope: quicksignScope,
			assentVersionId: "policy-v3",
			p12Base64: "not-a-real-keystore-base64",
			passphrase: "pw",
		}

		let failure: { data?: { incidentId?: string } } | undefined
		try {
			await signing.completeSigning("enp-1", "session-1", input)
		} catch (error) {
			failure = error as { data?: { incidentId?: string } }
		}
		expect(failure).toMatchObject({
			code: "INTERNAL_SERVER_ERROR",
			data: { code: "SEAL_FAILED" },
		})
		const incidentId = failure?.data?.incidentId
		expect(incidentId).toEqual(expect.any(String))
		expect(state.updates.filter(update => update.table === "quicksign_signers")).toEqual([])
		expect(state.updates.filter(update => update.table === "appointments")).toEqual([])
		expect(state.inserts.filter(insert => insert.table === "signing_audit_events")).toEqual([
			expect.objectContaining({
				table: "signing_audit_events",
				values: expect.objectContaining({
					event: "seal_failed",
					quicksignProjectId: "project-1",
					metadata: { incidentId, code: "SEAL_FAILED" },
				}),
			}),
		])
		expect(JSON.stringify(state.inserts)).not.toContain("cms rewrite failed")
		expect(state.appointment).toMatchObject({ status: "in_session" })

		const result = await signing.completeSigning("enp-1", "session-1", input)
		expect(calls).toBe(2)
		expect(result.role).toBe("notary")
		expect(state.updates).toEqual([
			{
				table: "quicksign_signers",
				values: { signedAt: expect.any(Date), updatedAt: expect.any(Date) },
			},
		])
		expect(state.appointment).toMatchObject({ status: "in_session" })
	})
	describe("pre-session placement by the ENP and their assigned secretary", () => {
		const meetingScope = {
			kind: "meeting" as const,
			appointmentId: "appt-1",
			documentFileObjectId: "file-1",
		}
		const meetingField = { ...field, quicksignSignerId: null, signerUserId: "principal-1" }

		function meeting(status: string) {
			state.appointment = { id: "appt-1", enpUserId: "enp-1", status }
			state.requests = [
				{
					id: "req-1",
					signerUserId: "principal-1",
					signerRole: "principal",
					signingProvider: "qsign",
				},
			]
		}

		it("autosaves meeting drafts without opening signing", async () => {
			meeting("in_session")
			state.user = { email: "enp@example.com" }
			const result = await service().replaceSigningFields("enp-1", meetingScope, [meetingField])
			expect(result.plotCompletedAt).toBeNull()
			expect(state.updates.filter(update => update.table === "quicksign_projects")).toEqual([])
		})
		it("rejects completing plotting without every required signature", async () => {
			meeting("in_session")
			state.user = { email: "enp@example.com" }
			await expect(service().completeFieldPlacement("enp-1", meetingScope)).rejects.toMatchObject({
				code: "BAD_REQUEST",
			})
			expect(state.updates).toEqual([])
		})

		it("sends a complete client signature set without requiring an ENP body field", async () => {
			meeting("in_session")
			state.user = { email: "enp@example.com" }
			state.project = { id: "project-1", signingProvider: "qsign", status: "pending_signatures" }
			state.requests.push({
				id: "req-enp",
				signerUserId: "enp-1",
				signerRole: "notary",
				signingProvider: "qsign",
			})
			state.fields = [signedField({ quicksignSignerId: null, signerUserId: "principal-1" })]
			await service().completeFieldPlacement("enp-1", meetingScope)
			expect(state.updates).toContainEqual({
				table: "quicksign_projects",
				values: { plotCompletedAt: expect.any(Date), updatedAt: expect.any(Date) },
			})
		})

		it("also accepts a complete client and ENP signature set", async () => {
			meeting("in_session")
			state.user = { email: "enp@example.com" }
			state.project = { id: "project-1", signingProvider: "qsign", status: "pending_signatures" }
			state.requests.push({
				id: "req-enp",
				signerUserId: "enp-1",
				signerRole: "notary",
				signingProvider: "qsign",
			})
			state.fields = [
				signedField({ quicksignSignerId: null, signerUserId: "principal-1" }),
				signedField({
					id: "notary",
					quicksignSignerId: null,
					signerUserId: "enp-1",
					role: "notary",
				}),
			]
			await service().completeFieldPlacement("enp-1", meetingScope)
			expect(state.updates).toContainEqual({
				table: "quicksign_projects",
				values: { plotCompletedAt: expect.any(Date), updatedAt: expect.any(Date) },
			})
		})
		it("refuses signing an autosaved draft before Complete plotting", async () => {
			meeting("in_session")
			state.user = { email: "ada@example.com" }
			state.fields = [signedField({ quicksignSignerId: null, signerUserId: "principal-1" })]
			await expect(
				service().signSigningField("principal-1", {
					scope: meetingScope,
					fieldId: "field-1",
					signatureType: "typed",
					signatureValue: "Ada Lovelace",
				})
			).rejects.toMatchObject({
				code: "CONFLICT",
				message: expect.stringContaining("Finish plotting"),
			})
			expect(state.updates).toEqual([])
		})
		it("rejects field edits after sending before any party signs", async () => {
			meeting("in_session")
			state.user = { email: "enp@example.com" }
			state.project = {
				id: "project-1",
				signingProvider: "qsign",
				plotCompletedAt: new Date(),
				status: "pending_signatures",
			}
			await expect(
				service().replaceSigningFields("enp-1", meetingScope, [meetingField])
			).rejects.toMatchObject({ code: "CONFLICT" })
			expect(state.deletes).toEqual([])
		})
		it("lets the assigned secretary place fields on a confirmed booking and opens the ENP review", async () => {
			meeting("confirmed")
			state.user = { email: "sec@example.com" }
			canActForEnp.mockResolvedValue(true)
			const result = await service().replaceSigningFields("sec-1", meetingScope, [meetingField])
			expect(canActForEnp).toHaveBeenCalledWith("sec-1", "enp-1")
			expect(result.fieldsConfirmationRequired).toBe(true)
			expect(state.updates).toContainEqual({
				table: "appointment_documents",
				values: {
					qsignFieldsSecretaryEditedAt: expect.any(Date),
					qsignFieldsSecretaryEditedBy: "sec-1",
				},
			})
			expect(state.inserts.find(insert => insert.table === "signing_audit_events")?.values).toEqual(
				[
					expect.objectContaining({
						event: "field_placed",
						actorUserId: "sec-1",
						createdAt: expect.any(Date),
						metadata: expect.objectContaining({
							actorRole: "secretary",
							appointmentStatus: "confirmed",
						}),
					}),
				]
			)
			// Placing fields never starts the session.
			expect(state.updates.some(update => update.table === "appointments")).toBe(false)
		})

		it("refuses an unassigned secretary and writes nothing", async () => {
			meeting("confirmed")
			state.user = { email: "other-sec@example.com" }
			await expect(
				service().replaceSigningFields("sec-2", meetingScope, [meetingField])
			).rejects.toMatchObject({ code: "FORBIDDEN" })
			expect(state.deletes).toEqual([])
			expect(state.inserts).toEqual([])
		})

		it("refuses a principal even when they are someone's secretary", async () => {
			meeting("confirmed")
			state.user = { email: "ada@example.com" }
			canActForEnp.mockResolvedValue(true)
			await expect(
				service().replaceSigningFields("principal-1", meetingScope, [meetingField])
			).rejects.toMatchObject({ code: "FORBIDDEN" })
			expect(state.deletes).toEqual([])
		})

		it("keeps the secretary to confirmed and in-session bookings", async () => {
			state.user = { email: "sec@example.com" }
			canActForEnp.mockResolvedValue(true)
			for (const status of ["pending", "quote_sent", "ended", "declined", "cancelled"]) {
				meeting(status)
				await expect(
					service().replaceSigningFields("sec-1", meetingScope, [meetingField])
				).rejects.toMatchObject({ code: "CONFLICT" })
			}
			expect(state.deletes).toEqual([])
			meeting("in_session")
			await expect(
				service().replaceSigningFields("sec-1", meetingScope, [meetingField])
			).resolves.toMatchObject({ fieldsConfirmationRequired: true })
		})

		it("refuses the ENP once the appointment is completed, declined or cancelled", async () => {
			state.user = { email: "enp@example.com" }
			for (const status of ["ended", "declined", "cancelled"]) {
				meeting(status)
				await expect(
					service().replaceSigningFields("enp-1", meetingScope, [meetingField])
				).rejects.toMatchObject({ code: "CONFLICT" })
			}
			expect(state.deletes).toEqual([])
		})

		it("needs no confirmation when the ENP placed the fields, and leaves the review state alone", async () => {
			meeting("confirmed")
			state.user = { email: "enp@example.com" }
			const result = await service().replaceSigningFields("enp-1", meetingScope, [meetingField])
			expect(result.fieldsConfirmationRequired).toBe(false)
			expect(state.updates.some(update => update.table === "appointment_documents")).toBe(false)
			expect(canActForEnp).not.toHaveBeenCalled()
		})

		it("locks field editing for the secretary once any signer has signed", async () => {
			meeting("in_session")
			state.user = { email: "sec@example.com" }
			canActForEnp.mockResolvedValue(true)
			state.fields = [{ id: "signed", signatureValue: "sig", signedAt: new Date() }]
			await expect(
				service().replaceSigningFields("sec-1", meetingScope, [meetingField])
			).rejects.toMatchObject({
				code: "CONFLICT",
				message: expect.stringContaining("already signed"),
			})
			expect(state.deletes).toEqual([])
		})

		it("lets only the ENP confirm, and records fields_confirmed once per pending review", async () => {
			meeting("confirmed")
			state.appointmentDocument = {
				secretaryEditedAt: new Date("2026-11-15T01:00:00.000Z"),
				secretaryEditedBy: "sec-1",
				confirmedAt: null,
				confirmedBy: null,
			}
			state.user = { email: "sec@example.com" }
			canActForEnp.mockResolvedValue(true)
			await expect(service().confirmSigningFields("sec-1", meetingScope)).rejects.toMatchObject({
				code: "FORBIDDEN",
			})
			expect(state.inserts).toEqual([])

			state.user = { email: "enp@example.com" }
			await service().confirmSigningFields("enp-1", meetingScope)
			expect(state.updates).toContainEqual({
				table: "appointment_documents",
				values: { qsignFieldsConfirmedAt: expect.any(Date), qsignFieldsConfirmedBy: "enp-1" },
			})
			expect(state.inserts.find(insert => insert.table === "signing_audit_events")?.values).toEqual(
				expect.objectContaining({
					event: "fields_confirmed",
					actorUserId: "enp-1",
					metadata: expect.objectContaining({ actorRole: "enp", secretaryEditedBy: "sec-1" }),
				})
			)

			state.inserts = []
			state.updates = []
			state.appointmentDocument = {
				...state.appointmentDocument,
				confirmedAt: new Date("2026-11-15T02:00:00.000Z"),
				confirmedBy: "enp-1",
			}
			await service().confirmSigningFields("enp-1", meetingScope)
			expect(state.inserts).toEqual([])
			expect(state.updates).toEqual([])
		})

		it("keeps signing closed to signers until the ENP confirms secretary-placed fields", async () => {
			meeting("in_session")
			state.user = { email: "ada@example.com" }
			state.appointmentDocument = {
				secretaryEditedAt: new Date("2026-11-15T01:00:00.000Z"),
				secretaryEditedBy: "sec-1",
				confirmedAt: null,
				confirmedBy: null,
			}
			state.fields = [signedField({ quicksignSignerId: null, signerUserId: "principal-1" })]
			await expect(
				service().signSigningField("principal-1", {
					scope: meetingScope,
					fieldId: "field-1",
					signatureType: "typed",
					signatureValue: "Ada Lovelace",
				})
			).rejects.toMatchObject({
				code: "CONFLICT",
				message: expect.stringContaining("confirm the signature fields"),
			})
			expect(state.updates).toEqual([])
		})
	})

	describe("QUA-666 consent is recorded before any signature", () => {
		const signInput = {
			scope: quicksignScope,
			fieldId: "field-1",
			signatureType: "typed" as const,
			signatureValue: "Ada Lovelace",
		}

		function party(role: "principal" | "witness" | "notary", userId: string, email: string) {
			ownerProject()
			state.user = { email }
			if (role === "principal") {
				state.signers = [{ id: "signer-1", role: "principal", email, userId }]
				return
			}
			if (role === "witness") {
				state.signers = [
					{ id: "witness-1", role: "witness", email, userId },
					{ id: "signer-1", role: "principal", email: "ada@example.com", signedAt: new Date() },
				]
				return
			}
			state.signers = [
				{ id: "notary-1", role: "notary", email, userId },
				{ id: "signer-1", role: "principal", email: "ada@example.com", signedAt: new Date() },
			]
		}

		it("rejects a signature and a completion that have no recorded consent", async () => {
			for (const [role, userId, email] of [
				["principal", "principal-1", "ada@example.com"],
				["witness", "witness-1", "witness@example.com"],
				["notary", "enp-1", "enp@example.com"],
			] as const) {
				party(role, userId, email)
				state.audits = []
				const signerId =
					role === "principal" ? "signer-1" : role === "witness" ? "witness-1" : "notary-1"
				state.fields = [signedField({ role, quicksignSignerId: signerId })]
				state.inserts = []
				state.updates = []
				await expect(service().signSigningField(userId, signInput)).rejects.toMatchObject({
					code: "BAD_REQUEST",
					message: expect.stringContaining("electronic signing consent"),
				})
				state.fields = [
					signedField({
						role,
						quicksignSignerId: signerId,
						signedAt: new Date("2026-01-02T00:00:00.000Z"),
						signatureValue: "Ada Lovelace",
					}),
				]
				await expect(
					service().completeSigning(userId, "session-1", {
						scope: quicksignScope,
						assentVersionId: "policy-v3",
						...(role === "notary"
							? { p12Base64: "not-a-real-keystore-base64", passphrase: "pw" }
							: {}),
					})
				).rejects.toMatchObject({
					code: "BAD_REQUEST",
					message: expect.stringContaining("electronic signing consent"),
				})
				expect(state.inserts).toEqual([])
				expect(state.updates).toEqual([])
			}
		})

		it("logs consent once, before Signed, for the principal, a witness and the ENP", async () => {
			for (const [role, userId, email] of [
				["principal", "principal-1", "ada@example.com"],
				["witness", "witness-1", "witness@example.com"],
				["notary", "enp-1", "enp@example.com"],
			] as const) {
				party(role, userId, email)
				state.audits = []
				state.fields = [
					signedField({
						role,
						quicksignSignerId:
							role === "principal" ? "signer-1" : role === "witness" ? "witness-1" : "notary-1",
					}),
				]
				state.inserts = []
				const accepted = await service().acceptSigningAssent(userId, {
					scope: quicksignScope,
					assentVersionId: "policy-v3",
					clientTimezone: "Asia/Manila",
				})
				expect(accepted.alreadyRecorded).toBe(false)
				expect(accepted.assentVersionId).toBe("policy-v3")
				const assentInsert = state.inserts.find(insert => insert.table === "signing_audit_events")
					?.values as Row
				expect(assentInsert).toEqual(
					expect.objectContaining({
						event: "assent_accepted",
						assentVersionId: "policy-v3",
						actorUserId: userId,
						clientTimezone: "Asia/Manila",
						createdAt: expect.any(Date),
					})
				)
				state.audits = [assentInsert]
				state.inserts = []
				const again = await service().acceptSigningAssent(userId, {
					scope: quicksignScope,
					assentVersionId: "policy-v3",
				})
				expect(again.alreadyRecorded).toBe(true)
				expect(again.acceptedAt).toBe(accepted.acceptedAt)
				expect(state.inserts).toEqual([])

				const signed = await service().signSigningField(userId, signInput)
				expect(signed.signed).toBe(true)
				const signedInsert = state.inserts.find(insert => insert.table === "signing_audit_events")
					?.values as Row
				expect(signedInsert.event).toBe("field_signed")
				expect((signedInsert.createdAt as Date) >= (assentInsert.createdAt as Date)).toBe(true)
				const history = [
					{
						id: "signing:assent",
						kind: "signing" as const,
						action: "assent_accepted",
						at: (assentInsert.createdAt as Date).toISOString(),
					},
					{
						id: "signing:signed",
						kind: "signing" as const,
						action: "field_signed",
						at: (signedInsert.createdAt as Date).toISOString(),
					},
				].sort(compareHistoryNewestFirst)
				if ((signedInsert.createdAt as Date) > (assentInsert.createdAt as Date)) {
					expect(history.map(row => row.action)).toEqual(["field_signed", "assent_accepted"])
					expect([...history].reverse().map(row => row.action)).toEqual([
						"assent_accepted",
						"field_signed",
					])
				}
				expect(
					state.inserts
						.filter(insert => insert.table === "signing_audit_events")
						.map(insert => insert.values)
				).toEqual([expect.objectContaining({ event: "field_signed" })])

				state.fields = [
					signedField({
						role,
						quicksignSignerId:
							role === "principal" ? "signer-1" : role === "witness" ? "witness-1" : "notary-1",
						signedAt: signedInsert.createdAt as Date,
						signatureValue: "Ada Lovelace",
					}),
				]
				state.inserts = []
				if (role === "notary") setOpenValidEnpKeystoreForTest(async () => undefined)
				const signing =
					role === "notary"
						? new QsignSigningService(files as never, undefined, undefined, undefined, {
								complete: async (_ctx, persistCeremony) => {
									await persistCeremony()
								},
							})
						: service()
				const completed = await signing.completeSigning(userId, "session-1", {
					scope: quicksignScope,
					assentVersionId: "policy-v3",
					...(role === "notary"
						? { p12Base64: "not-a-real-keystore-base64", passphrase: "pw" }
						: {}),
				})
				expect(completed.assentVersionId).toBe("policy-v3")
				const rawCompletion = state.inserts.find(
					insert => insert.table === "signing_audit_events"
				)?.values
				const completion = (Array.isArray(rawCompletion) ? rawCompletion[0] : rawCompletion) as Row
				expect(completion.event).toBe("completed")
				expect((completion.createdAt as Date) >= (assentInsert.createdAt as Date)).toBe(true)
			}
		})
	})
})

describe("qsign completeSigning ENB sync", () => {
	it("hooks meeting Complete into ENB progressive sync + auto-record", () => {
		const source = readFileSync(join(__dirname, "qsign-signing.service.ts"), "utf8")
		expect(source).toMatch(/syncMeetingEnbAfterComplete/)
		expect(source).toMatch(/QSIGN_ENB_SYNC/)
		expect(source).toMatch(/syncProgressiveEnbAfterDocumentSigning/)
		expect(source).toMatch(/autoRecordDoconchainEnbSignaturesIfDocumentComplete/)
	})
})

describe("the placement backdrop and preview stamp the frame over any content, and report only a too-small page (QUA-630)", () => {
	beforeEach(() => {
		state.project = null
		state.signers = []
		state.user = null
		state.fields = []
		state.inserts = []
		state.updates = []
		state.deletes = []
		database.select.mockImplementation(() => ({
			from: (table: unknown) => ({ where: () => chain(rowsFor(table)) }),
		}))
		process.env.NODE_ENV = "test"
	})

	async function backdropFor(
		draw: (page: PDFPage, font: PDFFont) => void,
		role: "enp" | "signer",
		size: [number, number] = [595.28, 841.89]
	) {
		const pdf = await PDFDocument.create()
		const font = await pdf.embedFont(StandardFonts.Helvetica)
		const page = pdf.addPage(size)
		page.drawText("Clause 1", { x: 72, y: 700, size: 12, font })
		draw(page, font)
		return backdropForBytes(await pdf.save(), role)
	}

	async function backdropForBytes(bytes: Uint8Array, role: "enp" | "signer") {
		files.openDownloadStreamById.mockResolvedValue({ stream: Readable.from([Buffer.from(bytes)]) })
		ownerProject()
		state.user = { email: role === "enp" ? "enp@example.com" : "ada@example.com" }
		const signing = new QsignSigningService(files as never)
		return signing.getNotarialBackdrop(role === "enp" ? "enp-1" : "principal-1", quicksignScope)
	}

	/** Image XObjects (logos, seal) in a page's own resources. */
	function pageImages(pdf: PDFDocument, index: number): number {
		const xobjects = pdf.getPage(index).node.Resources()?.lookup(PDFName.of("XObject"), PDFDict)
		if (!xobjects) return 0
		return xobjects.keys().filter(key => {
			const object = pdf.context.lookup(xobjects.get(key))
			const subtype = object instanceof PDFRawStream ? object.dict.get(PDFName.of("Subtype")) : null
			return subtype === PDFName.of("Image")
		}).length
	}

	const NOTARY_PROFILE = {
		rollNumber: "10001",
		commissionNumber: "FAKE-01",
		commissionValidUntil: "2028-01-01",
		ptrNumber: "PTR-FAKE",
		ptrDate: "2026-01-01",
		ptrPlace: "Test City",
		ibpNumber: "IBP-FAKE",
		ibpDate: "2026-01-01",
		ibpChapter: "Test",
		enpEmail: "ada@example.test",
		businessAddress: "1 Fixture Street",
		mcleComplianceNumber: "MCLE-FAKE",
		mcleComplianceDate: "2026-01-01",
		ulasCompliance: null,
		defaultMode: "REN",
		sealImagePath: null,
	} satisfies RenderedNotaryProfile

	describe("an unusual but valid upload (QUA-653)", () => {
		afterEach(() => {
			mockPlacementNotary = null
		})

		const unusual = () =>
			new Uint8Array(
				readFileSync(
					join(
						__dirname,
						"../../../../../../packages/signing/src/__fixtures__/pdf-structure/incremental-root-generation-1-with-trans.pdf"
					)
				)
			)

		it("still gets the logos, the seal and the certificate page", async () => {
			mockPlacementNotary = certificateNotaryPrefill({
				name: "Ada Lovelace",
				profile: NOTARY_PROFILE,
			})
			const backdrop = await backdropForBytes(unusual(), "enp")
			expect(backdrop.contentPageCount).toBe(2)
			expect(backdrop.frameSkips).toEqual([])
			const composed = await PDFDocument.load(Buffer.from(backdrop.pdfBase64, "base64"))
			expect(composed.getPageCount()).toBe(backdrop.pageCount)
			// The original pages plus the appended notarial certificate page(s).
			const certificatePages = backdrop.pageCount - backdrop.contentPageCount
			expect(certificatePages).toBeGreaterThanOrEqual(1)
			// Both header logos and the Supreme Court seal are on every original page.
			for (let index = 0; index < backdrop.contentPageCount; index += 1) {
				expect(pageImages(composed, index)).toBe(3)
			}
		})

		it("gets both logos on every original page even without a notary block", async () => {
			const backdrop = await backdropForBytes(unusual(), "signer")
			expect(backdrop.contentPageCount).toBe(2)
			expect(backdrop.pageCount).toBeGreaterThan(2)
			const composed = await PDFDocument.load(Buffer.from(backdrop.pdfBase64, "base64"))
			for (let index = 0; index < 2; index += 1) {
				expect(pageImages(composed, index)).toBe(2)
			}
		})
	})

	it("a footer rule through the card band no longer skips anything: the card goes on over it", async () => {
		const backdrop = await backdropFor((page, font) => {
			page.drawText("SAMPLE MEMORANDUM OF AGREEMENT - FOR REFERENCE ONLY", {
				x: 36,
				y: 28,
				size: 8,
				font,
			})
			page.drawLine({
				start: { x: 36, y: 22 },
				end: { x: 559, y: 22 },
				thickness: 0.5,
				color: rgb(0, 0, 0),
			})
		}, "signer")
		expect(backdrop.frameSkips).toEqual([])
		expect(backdrop.contentPageCount).toBe(1)
	})

	it("ink in the bottom-right corner (a '1/3') skips nothing for the ENP either", async () => {
		const backdrop = await backdropFor(page => {
			page.drawText("1/3", { x: 520, y: 20, size: 8 })
		}, "enp")
		expect(backdrop.frameSkips).toEqual([])
	})

	it("still reports a page too small to hold the card (the QUA-567 rule)", async () => {
		const backdrop = await backdropFor(() => undefined, "enp", [200, 400])
		expect(backdrop.frameSkips.map(skip => [skip.pageNumber, skip.part, skip.code])).toEqual([
			[1, "header", "PAGE_TOO_SMALL"],
			[1, "footer", "PAGE_TOO_SMALL"],
		])
		expect(backdrop.frameSkips[1]!.message).toBe(
			"Page 1: The seal card was left off because the page is too small to hold it."
		)
	})

	async function ctcStampRuns(backdrop: { pdfBase64: string; pageCount: number }) {
		const bytes = Buffer.from(backdrop.pdfBase64, "base64")
		const found: number[] = []
		for (let index = 0; index < backdrop.pageCount; index += 1) {
			const { runs } = await measurePdfStyle(bytes, index)
			if (runs.some(run => run.text.includes("CERTIFIED TRUE COPY"))) found.push(index + 1)
		}
		return found
	}

	it("RON-236: a CTC backdrop stamps CERTIFIED TRUE COPY on the copied pages only", async () => {
		state.reviewFiles = [{ notarizationType: "copy_certification" }]
		try {
			const backdrop = await backdropFor(() => undefined, "enp")
			expect(backdrop.contentPageCount).toBe(1)
			expect(backdrop.frameSkips).toEqual([])
			expect(await ctcStampRuns(backdrop)).toEqual([1])
			// The copied page is the sealed original: no second page label on it (RON-216).
			const { runs } = await measurePdfStyle(Buffer.from(backdrop.pdfBase64, "base64"), 0)
			expect(runs.some(run => /^Page \d+ of \d+$/.test(run.text.trim()))).toBe(false)
		} finally {
			state.reviewFiles = []
		}
	})

	it("RON-236: a non-CTC backdrop has no CERTIFIED TRUE COPY stamp", async () => {
		const backdrop = await backdropFor(() => undefined, "enp")
		expect(await ctcStampRuns(backdrop)).toEqual([])
	})

	it("reports nothing for a clean-margin page (AC3)", async () => {
		const backdrop = await backdropFor(() => undefined, "signer")
		expect(backdrop.frameSkips).toEqual([])
		expect(backdrop.pageCount).toBeGreaterThan(1)
	})
})

describe("a failed placement backdrop leaves as a typed error with a stable code, and is logged", () => {
	const SECRET = "SECRET-DOCUMENT-TEXT-123"
	// restoreAllMocks below also clears the factory mock's default prefill; put it back each time.
	const defaultPrefill = jest
		.mocked(renderAdapter.certificatePrefillForPlacement)
		.getMockImplementation()

	beforeEach(() => {
		state.project = null
		state.signers = []
		state.user = null
		state.fields = []
		state.inserts = []
		state.updates = []
		state.deletes = []
		database.select.mockImplementation(() => ({
			from: (table: unknown) => ({ where: () => chain(rowsFor(table)) }),
		}))
		files.openDownloadStreamById.mockReset()
		if (defaultPrefill) {
			jest.mocked(renderAdapter.certificatePrefillForPlacement).mockImplementation(defaultPrefill)
		}
		process.env.NODE_ENV = "test"
	})

	afterEach(() => jest.restoreAllMocks())

	async function openWith(bytes: Uint8Array, role: "enp" | "signer" = "signer") {
		files.openDownloadStreamById.mockResolvedValue({ stream: Readable.from([Buffer.from(bytes)]) })
		ownerProject()
		state.user = { email: role === "enp" ? "enp@example.com" : "ada@example.com" }
		const signing = new QsignSigningService(files as never)
		return signing.getNotarialBackdrop(role === "enp" ? "enp-1" : "principal-1", quicksignScope)
	}

	async function onePage() {
		const pdf = await PDFDocument.create()
		pdf.addPage([595.28, 841.89])
		return pdf.save()
	}

	async function failureOf(run: () => Promise<unknown>) {
		const error = await run().then(
			() => null,
			(caught: unknown) => caught as ORPCError<string, { code: string }>
		)
		expect(error).toBeInstanceOf(ORPCError)
		return error!
	}

	function logged(spy: jest.SpyInstance) {
		return spy.mock.calls.map(call => String(call[0])).join("\n")
	}

	it("still returns the backdrop for a good file (no behaviour change)", async () => {
		const backdrop = await openWith(await onePage())
		expect(backdrop.contentPageCount).toBe(1)
		expect(backdrop.pageCount).toBeGreaterThan(1)
	})

	it("a PDF the sanitizer refuses is a 400 with its PDF_* code, logged at the backdrop", async () => {
		const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
		const error = await failureOf(() => openWith(Buffer.from(`not a pdf ${SECRET}`)))
		expect(error).toMatchObject({ code: "BAD_REQUEST", status: 400 })
		expect(error.data.code).toBe("PDF_UNREADABLE")
		expect(logged(warn)).toContain("Backdrop failed [PDF_UNREADABLE] at sanitize")
		expect(logged(warn)).not.toContain(SECRET)
	})

	it("an original that cannot be opened is a 404 with BACKDROP_ORIGINAL_UNAVAILABLE", async () => {
		const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
		ownerProject()
		state.user = { email: "ada@example.com" }
		files.openDownloadStreamById.mockRejectedValue(new Error(SECRET))
		const error = await failureOf(() =>
			new QsignSigningService(files as never).getNotarialBackdrop("principal-1", quicksignScope)
		)
		expect(error).toMatchObject({
			code: "NOT_FOUND",
			status: 404,
			message: "The original PDF is not available.",
		})
		expect(error.data.code).toBe("BACKDROP_ORIGINAL_UNAVAILABLE")
		expect(logged(warn)).toContain("Backdrop failed [BACKDROP_ORIGINAL_UNAVAILABLE] at read")
		expect(logged(warn)).not.toContain(SECRET)
	})

	it("a prefill failure was a bare 500; it now carries BACKDROP_PREFILL_FAILED and logs no message", async () => {
		const error500 = jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined)
		jest
			.spyOn(renderAdapter, "certificatePrefillForPlacement")
			.mockRejectedValue(new Error(`connection refused ${SECRET}`))
		const error = await failureOf(async () => openWith(await onePage()))
		expect(error).toMatchObject({ code: "INTERNAL_SERVER_ERROR", status: 500 })
		expect(error.data.code).toBe("BACKDROP_PREFILL_FAILED")
		expect(error.message).not.toContain(SECRET)
		expect(logged(error500)).toContain(
			"Backdrop failed [BACKDROP_PREFILL_FAILED] at prefill: Error"
		)
		expect(logged(error500)).not.toContain(SECRET)
	})

	it("a notary field that matches no layout keeps its 409 and gains BACKDROP_LAYOUT_PIN_REFUSED", async () => {
		const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
		jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined)
		jest
			.spyOn(notaryField, "readNotaryCertificateField")
			.mockResolvedValue({ x: 500, y: 500, width: 10, height: 10 })
		const error = await failureOf(async () => openWith(await onePage(), "enp"))
		expect(error).toMatchObject({ code: "CONFLICT", status: 409 })
		expect(error.message).toContain("does not match any certificate layout")
		expect(error.data.code).toBe("BACKDROP_LAYOUT_PIN_REFUSED")
		expect(logged(warn)).toContain("Backdrop failed [BACKDROP_LAYOUT_PIN_REFUSED] at layout")
	})

	it("an unexpected failure while composing is a 500 with BACKDROP_COMPOSE_FAILED, logged as an error", async () => {
		const error500 = jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined)
		jest.spyOn(PDFDocument.prototype, "embedFont").mockRejectedValue(new Error(SECRET))
		const error = await failureOf(async () => openWith(await onePage()))
		expect(error).toMatchObject({ code: "INTERNAL_SERVER_ERROR", status: 500 })
		expect(error.data.code).toBe("BACKDROP_COMPOSE_FAILED")
		expect(logged(error500)).toContain("Backdrop failed [BACKDROP_COMPOSE_FAILED] at compose")
		expect(logged(error500)).not.toContain(SECRET)
	})

	it("a failure provisioning the notary field is a 500 with BACKDROP_FIELD_FAILED", async () => {
		const error500 = jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined)
		const proto = QsignSigningService.prototype as unknown as {
			ensureNotaryCertificateSignatureField: () => Promise<void>
		}
		jest.spyOn(proto, "ensureNotaryCertificateSignatureField").mockRejectedValue(new Error(SECRET))
		const error = await failureOf(async () => openWith(await onePage(), "enp"))
		expect(error.data.code).toBe("BACKDROP_FIELD_FAILED")
		expect(logged(error500)).toContain("Backdrop failed [BACKDROP_FIELD_FAILED] at field")
	})

	it("an unauthorised caller keeps the plain 403 (not a preview failure)", async () => {
		ownerProject()
		state.user = { email: "stranger@example.com" }
		await expect(
			new QsignSigningService(files as never).getNotarialBackdrop("stranger-1", quicksignScope)
		).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 })
	})
})

describe("IEN attestation gate covers the QuickSign copy (pre-signed seal)", () => {
	type Gate = {
		assertBeforeMeetingSign: jest.Mock
		assertBeforeQuicksignSign: jest.Mock
		ensureRecordedForMeetingSign?: jest.Mock
	}
	function withGate(gate: Gate) {
		const signing = new QsignSigningService({} as never)
		;(signing as unknown as { attestation: Gate }).attestation = gate
		return signing as unknown as {
			assertMeetingAttestation(userId: string, scope: unknown): Promise<void>
		}
	}

	it("asks the gate about the ENP on a QuickSign-scope document, and refuses with it", async () => {
		const refusal = new Error("Acknowledge the notarial certification before signing this document")
		const gate = {
			assertBeforeMeetingSign: jest.fn(),
			assertBeforeQuicksignSign: jest.fn().mockRejectedValue(refusal),
		}
		await expect(
			withGate(gate).assertMeetingAttestation("enp-1", {
				kind: "quicksign",
				quicksignProjectId: "project-g",
			})
		).rejects.toBe(refusal)
		expect(gate.assertBeforeQuicksignSign).toHaveBeenCalledWith({
			quicksignProjectId: "project-g",
			signerUserId: "enp-1",
		})
		expect(gate.assertBeforeMeetingSign).not.toHaveBeenCalled()
	})

	it("persists a missing meeting attestation before the hard gate", async () => {
		const gate = {
			assertBeforeMeetingSign: jest.fn().mockResolvedValue(undefined),
			assertBeforeQuicksignSign: jest.fn(),
			ensureRecordedForMeetingSign: jest.fn().mockResolvedValue(undefined),
		}
		await withGate(gate).assertMeetingAttestation("enp-1", {
			kind: "meeting",
			appointmentId: "apt-1",
			documentFileObjectId: "file-1",
		})
		expect(gate.ensureRecordedForMeetingSign).toHaveBeenCalledWith({
			appointmentId: "apt-1",
			documentFileObjectId: "file-1",
			signerUserId: "enp-1",
		})
		expect(gate.assertBeforeMeetingSign).toHaveBeenCalledWith({
			appointmentId: "apt-1",
			documentFileObjectId: "file-1",
			signerUserId: "enp-1",
		})
		expect(gate.assertBeforeQuicksignSign).not.toHaveBeenCalled()
	})
})
