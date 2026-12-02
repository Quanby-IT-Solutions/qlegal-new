import { readFileSync } from "node:fs"
import path from "node:path"
import { ORPCError } from "@orpc/server"

import {
	appointmentDocuments,
	appointmentDocumentTypes,
	appointments,
	documentReviewRequestFiles,
	quicksignProjectDocumentTypes,
	quicksignProjects,
	quicksignSigners,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { assertEnpSessionAccess } from "../auth-profile/lib/assert-enp-session-access"
import { resolveEffectiveQuicksignSigningMode } from "./lib/ensure-review-quicksign-link"
import { QuicksignService } from "./quicksign.service"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		readonly code: string
		readonly data: unknown

		constructor(code: string, options?: { message?: string; data?: unknown }) {
			super(options?.message ?? code)
			this.code = code
			this.data = options?.data
		}
	},
}))

jest.mock("@repo/contracts", () => {
	const schemas = jest.requireActual(
		"../../../../../../packages/contracts/src/modules/v1/shared/schemas.ts"
	)
	const sessionMode = jest.requireActual(
		"../../../../../../packages/contracts/src/modules/v1/appointments/session-mode.ts"
	)
	return {
		normalizeSessionSignerRoles: schemas.normalizeSessionSignerRoles,
		sessionParticipantRolesFromSignerRoles: schemas.sessionParticipantRolesFromSignerRoles,
		sessionUsesVideoMeeting: sessionMode.sessionUsesVideoMeeting,
		appointmentSupportsIenSigning: sessionMode.appointmentSupportsIenSigning,
		isStaleAllUnsignedUnderPreSignedMode: schemas.isStaleAllUnsignedUnderPreSignedMode,
	}
})

jest.mock("@repo/db/schema", () => {
	const table = (name: string, columns: string[]) =>
		Object.fromEntries(columns.map(column => [column, `${name}.${column}`]))
	return {
		appointmentDocumentTypes: table("appointmentDocumentTypes", [
			"appointmentId",
			"enpDocumentTypeId",
			"pricePhpSnapshot",
			"createdAt",
		]),
		appointmentDocuments: table("appointmentDocuments", [
			"appointmentId",
			"fileObjectId",
			"displayName",
			"documentType",
			"createdAt",
		]),
		appointments: table("appointments", [
			"id",
			"clientUserId",
			"enpUserId",
			"title",
			"description",
			"status",
			"scheduledAt",
			"durationMinutes",
			"kind",
			"notarizationType",
			"sessionMode",
			"enbSigningStatus",
			"confirmedAt",
			"canStart",
			"canRejoin",
			"createdAt",
			"updatedAt",
		]),
		clientProfiles: table("clientProfiles", ["userId"]),
		enpDocumentTypes: table("enpDocumentTypes", ["id", "name"]),
		enpProfiles: table("enpProfiles", [
			"userId",
			"prefix",
			"firstName",
			"lastName",
			"suffix",
			"email",
			"subOrgId",
		]),
		meetingSignatureRequests: table("meetingSignatureRequests", [
			"appointmentId",
			"documentFileObjectId",
			"status",
		]),
		quicksignProjectDocumentTypes: table("quicksignProjectDocumentTypes", [
			"projectId",
			"enpDocumentTypeId",
			"pricePhpSnapshot",
			"createdAt",
		]),
		quicksignProjects: table("quicksignProjects", [
			"id",
			"enpUserId",
			"documentFileObjectId",
			"title",
			"description",
			"status",
			"signingMode",
			"doconchainProjectUuid",
			"plotCompletedAt",
			"signersConfirmedAt",
			"principalSigningInviteSentAt",
			"witnessSigningInvitesSentAt",
			"enpSigningInviteSentAt",
			"appointmentId",
			"expiresAt",
			"completedAt",
			"createdAt",
			"updatedAt",
		]),
		quicksignSigners: table("quicksignSigners", [
			"id",
			"projectId",
			"firstName",
			"lastName",
			"email",
			"sequenceOrder",
			"signedAt",
			"createdAt",
			"updatedAt",
		]),
		registryActs: table("registryActs", ["id", "enpUserId", "appointmentId", "description"]),
		sessionPresenceAnchors: table("sessionPresenceAnchors", [
			"appointmentId",
			"livenessPassed",
			"locationVerified",
		]),
		documentReviewRequestFiles: table("documentReviewRequestFiles", [
			"reviewRequestId",
			"fileObjectId",
			"displayName",
			"sortOrder",
			"quicksignProjectId",
			"clientSigningDetails",
		]),
		documentReviewRequests: table("documentReviewRequests", [
			"id",
			"clientUserId",
			"enpUserId",
			"status",
			"approvedPath",
			"approvedAppointmentId",
			"quoteAppointmentId",
			"sessionMode",
			"signingMode",
			"notarizationType",
			"updatedAt",
			"createdAt",
		]),
		users: table("users", ["id", "email"]),
	}
})

jest.mock("./lib/ensure-review-quicksign-link", () => ({
	ensureReviewFileQuicksignLink: jest.fn().mockResolvedValue(undefined),
	resolveEffectiveQuicksignSigningMode: jest.fn().mockResolvedValue("live"),
}))

jest.mock("../appointments/lib/review-request-instrument-title", () => ({
	loadReviewRequestTitleForAppointment: jest.fn().mockResolvedValue(null),
}))

jest.mock("./lib/cancel-ien-review-requests", () => ({
	cancelIenReviewRequestsForProjects: jest.fn().mockResolvedValue(["review-1"]),
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		insert: jest.fn(),
		update: jest.fn(),
		select: jest.fn(),
	},
}))

jest.mock("@/config/env.config", () => ({
	doconchainOrgEmailFallback: jest.fn().mockReturnValue(null),
	env: {
		DOCONCHAIN_APP_URL: "https://doconchain.test",
		DOCUMENT_SIGNING_PROVIDER: "doconchain",
	},
	publicAppUrl: jest.fn().mockReturnValue("https://app.test"),
	docusignEmbeddedReturnUrl: jest
		.fn()
		.mockReturnValue("https://app.test/quicksign/docusign-return"),
	usesDocusignForLiveSigning: jest.fn().mockReturnValue(false),
}))

jest.mock("@/services/doconchain/doconchain-adapter.service", () => ({
	DoconchainAdapterService: class DoconchainAdapterService {},
	isDoconchainProjectCompleted: jest.fn().mockReturnValue(false),
}))

jest.mock("@/services/doconchain/doconchain-project-provision.service", () => ({
	DoconchainProjectProvisionService: class DoconchainProjectProvisionService {},
}))

jest.mock("@/services/doconchain/generate-sign-link", () => ({
	generateDoconchainSignLink: jest.fn().mockResolvedValue("https://app.test/sign"),
}))

jest.mock("@/services/doconchain/generate-plot-link", () => ({
	generateDoconchainPlotLink: jest.fn().mockResolvedValue("https://app.test/plot"),
}))

jest.mock("@/services/email/email-adapter", () => ({
	EMAIL_ADAPTER: Symbol("EMAIL_ADAPTER"),
}))

jest.mock("@/services/email/notarized-pdf-delivery.service", () => ({
	NotarizedPdfDeliveryService: class NotarizedPdfDeliveryService {},
}))

jest.mock("@/services/notarized-pdf/notarized-pdf-archive.service", () => ({
	NotarizedPdfArchiveService: class NotarizedPdfArchiveService {
		scheduleArchiveToS3 = jest.fn()
		probeQuicksignNotarizedPdfReady = jest.fn().mockResolvedValue(false)
	},
}))

jest.mock("@/services/email/quicksign-session-invite-email", () => ({
	buildQuicksignSessionInviteEmail: jest.fn().mockReturnValue({
		subject: "Invite",
		html: "",
		text: "",
	}),
}))

jest.mock("../auth-profile/lib/assert-enp-commission-active", () => ({
	assertEnpCommissionAllowsNotarialActs: jest.fn().mockResolvedValue({ ok: true }),
}))

jest.mock("../auth-profile/lib/assert-enp-session-access", () => ({
	assertEnpSessionAccess: jest.fn(),
}))

jest.mock("../auth-profile/lib/assert-government-id-allows-notarial-acts", () => ({
	assertGovernmentIdAllowsNotarialActs: jest.fn().mockResolvedValue({ ok: true }),
}))

jest.mock("../events/events.service", () => ({
	EventsService: class EventsService {},
}))

jest.mock("../files/files.service", () => ({
	FilesService: class FilesService {},
}))

jest.mock("../ien-attestation/ien-attestation.service", () => ({
	IenAttestationService: class IenAttestationService {},
}))

jest.mock("../registry/registry.service", () => ({
	RegistryService: class RegistryService {},
}))

jest.mock("../sessions/meeting-signers.service", () => ({
	MeetingSignersService: class MeetingSignersService {},
}))

jest.mock("../sessions/sessions.service", () => ({
	SessionsService: class SessionsService {},
}))

jest.mock("../enp-document-types/enp-document-types.service", () => ({
	EnpDocumentTypesService: class EnpDocumentTypesService {},
}))

jest.mock("../wallet/wallet.service", () => ({
	WalletService: class WalletService {},
}))

jest.mock("../messages/messages.service", () => ({
	MessagesService: class MessagesService {},
}))

jest.mock("../appointments/appointments.service", () => ({
	AppointmentsService: class AppointmentsService {},
}))

type DbMock = {
	insert: jest.Mock
	update: jest.Mock
	select: jest.Mock
}

const mockDb = db as unknown as DbMock

const ctx = {
	userId: "enp-1",
	sessionId: "session-1",
	role: "enp" as const,
	subOrgIds: ["sub-1"],
	complianceAuditAccess: false,
	activeContext: "personal" as const,
	activeSubOrgId: null,
	availableContexts: { personal: true, firm: null },
}

const baseProject = {
	id: "qs-1",
	enpUserId: "enp-1",
	documentFileObjectId: "file-1",
	title: "Document",
	description: null,
	status: "pending_signatures" as const,
	signingMode: "live" as const,
	doconchainProjectUuid: "dc-1",
	notarizedFileObjectId: null,
	plotCompletedAt: null,
	principalSigningInviteSentAt: null,
	witnessSigningInvitesSentAt: null,
	enpSigningInviteSentAt: null,
	appointmentId: null,
	expiresAt: new Date("2026-06-29T00:00:00.000Z"),
	completedAt: null,
	notarizedPdfEmailedAt: null,
	createdAt: new Date("2026-06-15T00:00:00.000Z"),
	updatedAt: new Date("2026-06-15T00:00:00.000Z"),
}

const completedProject = {
	...baseProject,
	plotCompletedAt: new Date("2026-06-15T01:00:00.000Z"),
}

function createService() {
	const files = {}
	const dc = {
		getAccessToken: jest.fn().mockResolvedValue("token"),
		addSigner: jest.fn().mockResolvedValue(undefined),
		ensureGuestParticipantRole: jest.fn().mockResolvedValue(undefined),
		removeSignersExceptOwner: jest.fn().mockResolvedValue(undefined),
		getProjectDetails: jest.fn().mockResolvedValue({ signers: [] }),
	}
	const doconchainProvision = {
		createProjectUuidFromPdfFile: jest.fn().mockResolvedValue({
			uuid: "dc-1",
			documentPassword: "test-pass-12",
		}),
	}
	const email = {
		sendQuicksignSessionInvite: jest.fn().mockResolvedValue(undefined),
	}
	const events = {
		emitToUser: jest.fn(),
	}
	const appointments = {
		completeIenQuicksignAppointmentForNotarialBook: jest.fn().mockResolvedValue(false),
		cancelAppointment: jest.fn().mockResolvedValue({ status: "cancelled" }),
	}
	const sessions = {
		ensureRoomForAppointment: jest.fn().mockResolvedValue(undefined),
	}
	const meetingSigners = {
		setMeetingDocumentSigners: jest.fn().mockResolvedValue(undefined),
		ensureMeetingSignatureRequestsForQuicksignDocument: jest.fn().mockResolvedValue(undefined),
	}
	const registry = {
		resolveNotarialBookStampForDoconchain: jest.fn().mockResolvedValue({
			notarialBook: {
				docNo: "1",
				pageNo: "1",
				bookNo: "7",
				seriesOf: "2026",
			},
			entryNumber: "1-001-07-2026",
		}),
		attachDoconchainProjectToRegistryAct: jest.fn().mockResolvedValue(undefined),
		linkDocumentRegistryActToAppointment: jest.fn().mockResolvedValue(true),
		ensureNotarizedDocumentUrlForDocument: jest.fn().mockResolvedValue(undefined),
	}
	const notarizedPdfDelivery = {}
	const notarizedArchive = {
		scheduleArchiveToS3: jest.fn(),
		probeQuicksignNotarizedPdfReady: jest.fn().mockResolvedValue(false),
	}
	const docusign = {
		isConfigured: jest.fn().mockReturnValue(false),
		createDraftEnvelopeFromPdf: jest.fn(),
		updateDraftSigners: jest.fn(),
		createSenderView: jest.fn(),
		createRecipientView: jest.fn(),
		sendEnvelope: jest.fn(),
		getEnvelopeStatus: jest.fn(),
		downloadCombinedPdf: jest.fn(),
	}
	const ienAttestation = {
		assertEnpAttestationBeforeFinalize: jest.fn().mockResolvedValue(undefined),
		linkProjectAttestationsToAppointment: jest.fn().mockResolvedValue(undefined),
		buildIenSignPageUrl: jest.fn(
			(appointmentId: string, documentFileId: string, role: string) =>
				`https://app.test/ien/${appointmentId}/${documentFileId}/${role}`
		),
	}
	const enpDocumentTypes = {
		resolveAndValidateSelection: jest.fn(),
	}
	const messages = {
		sendDirectTextMessage: jest.fn().mockResolvedValue(true),
	}

	const service = new QuicksignService(
		files as never,
		dc as never,
		doconchainProvision as never,
		docusign as never,
		email as never,
		events as never,
		appointments as never,
		sessions as never,
		meetingSigners as never,
		registry as never,
		notarizedPdfDelivery as never,
		notarizedArchive as never,
		ienAttestation as never,
		enpDocumentTypes as never,
		messages as never,
		{ assertNoTokenDebt: jest.fn().mockResolvedValue(undefined) } as never
	)

	jest.spyOn(service as any, "assertEnp").mockResolvedValue(ctx)
	jest.spyOn(service as any, "assertCommissionForNotarialActs").mockResolvedValue(undefined)
	jest.spyOn(service as any, "resolveSubOrgIds").mockResolvedValue(["sub-1"])
	jest.spyOn(service as any, "assertQsDocumentFile").mockResolvedValue(undefined)
	jest.spyOn(service as any, "loadEnpRow").mockResolvedValue({
		prefix: null,
		firstName: "Erin",
		lastName: "Notary",
		suffix: null,
		email: "enp@example.com",
	})
	jest.spyOn(service as any, "loadProjectForEnp").mockResolvedValue(completedProject)
	jest.spyOn(service as any, "loadSigners").mockResolvedValue([
		{
			id: "signer-1",
			projectId: "qs-1",
			firstName: "Priya",
			lastName: "Client",
			email: "client@example.com",
			role: "principal",
			sequenceOrder: 1,
			signedAt: null,
			createdAt: new Date("2026-06-15T00:00:00.000Z"),
			updatedAt: new Date("2026-06-15T00:00:00.000Z"),
		},
	])
	jest.spyOn(service as any, "resolveClientUserIdForSigner").mockResolvedValue("client-1")
	jest.spyOn(service as any, "syncSigningProgressForProject").mockResolvedValue({
		signingComplete: false,
		registrySynced: false,
	})
	jest.spyOn(service as any, "resolveSignDocumentUrl").mockResolvedValue("https://app.test/sign")
	jest.spyOn(service as any, "resolveSessionSignerQuoteForProject").mockResolvedValue(null)
	jest.spyOn(service as any, "loadReviewBookingAppointment").mockResolvedValue(null)
	// Hybrid finalize now also tries the shared review-booking attach; default null keeps
	// existing "create a fresh appointment" finalize fixtures working.
	jest.spyOn(service as any, "resolveReviewQueueSharedAppointmentId").mockResolvedValue(null)

	return {
		service,
		appointmentService: appointments,
		dc,
		doconchainProvision,
		email,
		sessions,
		meetingSigners,
		ienAttestation,
		enpDocumentTypes,
		events,
		messages,
	}
}

function mockInsertReturning(table: unknown, rows: unknown[]) {
	const returning = jest.fn().mockResolvedValue(rows)
	const values = jest.fn().mockReturnValue({ returning })
	mockDb.insert.mockImplementationOnce((receivedTable: unknown) => {
		expect(receivedTable).toBe(table)
		return { values }
	})
	return { values, returning }
}

function mockInsertValues(table: unknown) {
	const values = jest.fn().mockResolvedValue(undefined)
	mockDb.insert.mockImplementationOnce((receivedTable: unknown) => {
		expect(receivedTable).toBe(table)
		return { values }
	})
	return { values }
}

function mockUpdateReturning(table: unknown, rows: unknown[]) {
	const returning = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ returning })
	const set = jest.fn().mockReturnValue({ where })
	mockDb.update.mockImplementationOnce((receivedTable: unknown) => {
		expect(receivedTable).toBe(table)
		return { set }
	})
	return { set, where, returning }
}

function mockUpdateWhere(table: unknown) {
	const where = jest.fn().mockResolvedValue(undefined)
	const set = jest.fn().mockReturnValue({ where })
	mockDb.update.mockImplementationOnce((receivedTable: unknown) => {
		expect(receivedTable).toBe(table)
		return { set }
	})
	return { set, where }
}

function mockSelectRows(rows: unknown[]) {
	const orderBy = jest.fn().mockResolvedValue(rows)
	const joinedWhere = jest.fn().mockReturnValue({ orderBy })
	const innerJoin = jest.fn().mockReturnValue({ where: joinedWhere })
	const where = jest.fn().mockResolvedValue(rows)
	const from = jest.fn().mockReturnValue({ where, innerJoin })
	mockDb.select.mockReturnValueOnce({ from })
	return { from, where, innerJoin, joinedWhere, orderBy }
}

function mockSelectLimitRows(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
	return { from, where, limit }
}

function mockSelectOrderedRows(rows: unknown[]) {
	const orderBy = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ orderBy })
	const innerJoin = jest.fn().mockReturnValue({ where })
	const from = jest.fn().mockReturnValue({ where, innerJoin })
	mockDb.select.mockReturnValueOnce({ from })
	return { from, where, innerJoin, orderBy }
}

/** Fallback chain for unqueued selects (e.g. buildMeetingSignerAssignments email lookup). */
function fallbackSelectChain(rows: unknown[] = []) {
	const resolved = Promise.resolve(rows)
	const chain = {
		where: jest.fn(),
		limit: jest.fn(),
		orderBy: jest.fn(),
		innerJoin: jest.fn(),
		leftJoin: jest.fn(),
		then: resolved.then.bind(resolved),
	}
	chain.where.mockReturnValue(chain)
	chain.limit.mockReturnValue(chain)
	chain.orderBy.mockReturnValue(chain)
	chain.innerJoin.mockReturnValue(chain)
	chain.leftJoin.mockReturnValue(chain)
	return { from: jest.fn().mockReturnValue(chain) }
}

describe("QuicksignService", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.select.mockReset()
		mockDb.update.mockReset()
		mockDb.insert.mockReset()
		mockDb.select.mockImplementation(() => fallbackSelectChain([]))
	})

	describe("list", () => {
		it("batches signers and document types per project with a single ENP lookup", async () => {
			const { service } = createService()
			const olderProject = { ...baseProject, id: "qs-2", title: "Older" }
			mockSelectOrderedRows([baseProject, olderProject])
			mockSelectOrderedRows([
				{
					id: "signer-1",
					projectId: "qs-1",
					firstName: "Priya",
					lastName: "Client",
					email: "p@example.com",
					role: "principal",
					sequenceOrder: 1,
					signedAt: null,
				},
				{
					id: "signer-2",
					projectId: "qs-2",
					firstName: "Wes",
					lastName: "Witness",
					email: "w@example.com",
					role: "witness",
					sequenceOrder: 1,
					signedAt: null,
				},
			])
			mockSelectOrderedRows([
				{ projectId: "qs-2", id: "dt-1", name: "Affidavit", pricePhpSnapshot: 250 },
			])

			const result = await service.list(ctx)

			expect(result.map(p => p.id)).toEqual(["qs-1", "qs-2"])
			expect(result[0]).toMatchObject({
				ownerName: expect.stringContaining("Erin"),
				signatories: [expect.objectContaining({ id: "signer-1", email: "p@example.com" })],
				documentTypes: [],
			})
			expect(result[1]).toMatchObject({
				signatories: [expect.objectContaining({ id: "signer-2", role: "witness" })],
				documentTypes: [{ id: "dt-1", name: "Affidavit", pricePhpSnapshot: 250 }],
			})
			expect((service as any).loadEnpRow).toHaveBeenCalledTimes(1)
			expect((service as any).loadSigners).not.toHaveBeenCalled()
			expect(mockDb.select).toHaveBeenCalledTimes(3)
		})
	})

	describe("create", () => {
		it("creates a project with the first signer and document type snapshots", async () => {
			const { service, dc, doconchainProvision, enpDocumentTypes } = createService()
			enpDocumentTypes.resolveAndValidateSelection.mockResolvedValue([
				{ id: "dt-1", pricePhp: 250 },
				{ id: "dt-2", pricePhp: 400 },
			])
			const projectInsert = mockInsertReturning(quicksignProjects, [
				{ ...baseProject, status: "draft" },
			])
			mockUpdateReturning(quicksignProjects, [baseProject])
			const documentTypeInsert = mockInsertValues(quicksignProjectDocumentTypes)
			const signerInsert = mockInsertReturning(quicksignSigners, [
				{
					id: "signer-1",
					projectId: "qs-1",
					firstName: "Priya",
					lastName: "Client",
					email: "client@example.com",
					sequenceOrder: 1,
					signedAt: null,
					createdAt: new Date("2026-06-15T00:00:00.000Z"),
					updatedAt: new Date("2026-06-15T00:00:00.000Z"),
				},
			])
			mockSelectRows([
				{ id: "dt-1", name: "Affidavit", pricePhpSnapshot: 250 },
				{ id: "dt-2", name: "Acknowledgment", pricePhpSnapshot: 400 },
			])

			const result = await service.create(ctx, {
				title: "Document",
				documentFileId: "file-1",
				signer: {
					firstName: "Priya",
					lastName: "Client",
					email: "client@example.com",
				},
				enpDocumentTypeIds: ["dt-1", "dt-2"],
			})

			expect(enpDocumentTypes.resolveAndValidateSelection).toHaveBeenCalledWith({
				enpId: "enp-1",
				documentTypeIds: ["dt-1", "dt-2"],
			})
			expect(doconchainProvision.createProjectUuidFromPdfFile).toHaveBeenCalledWith(
				expect.objectContaining({
					fileObjectId: "file-1",
					documentName: "Document",
					stampLayout: "live",
					notarialBook: {
						docNo: "1",
						pageNo: "1",
						bookNo: "7",
						seriesOf: "2026",
					},
					entryNumber: "1-001-07-2026",
				})
			)
			expect(projectInsert.values).toHaveBeenCalledWith(
				expect.objectContaining({ signingMode: "live" })
			)
			expect(documentTypeInsert.values).toHaveBeenCalledWith([
				expect.objectContaining({
					projectId: "qs-1",
					enpDocumentTypeId: "dt-1",
					pricePhpSnapshot: 250,
				}),
				expect.objectContaining({
					projectId: "qs-1",
					enpDocumentTypeId: "dt-2",
					pricePhpSnapshot: 400,
				}),
			])
			// Standalone QuickSign defers DocOnChain signer sync until plotting completes.
			expect(dc.addSigner).not.toHaveBeenCalled()
			expect(signerInsert.values).toHaveBeenCalledWith(
				expect.objectContaining({
					projectId: "qs-1",
					firstName: "Priya",
					lastName: "Client",
					email: "client@example.com",
					sequenceOrder: 1,
				})
			)
			expect(result.documentTypes).toEqual([
				{ id: "dt-1", name: "Affidavit", pricePhpSnapshot: 250 },
				{ id: "dt-2", name: "Acknowledgment", pricePhpSnapshot: 400 },
			])
			expect(result.signingMode).toBe("live")
		})

		it("keeps legacy create behavior when signer and document types are omitted", async () => {
			const { service, dc, enpDocumentTypes } = createService()
			const projectInsert = mockInsertReturning(quicksignProjects, [
				{ ...baseProject, status: "draft" },
			])
			mockUpdateReturning(quicksignProjects, [baseProject])
			mockSelectRows([])

			const result = await service.create(ctx, {
				title: "Document",
				documentFileId: "file-1",
			})

			expect(enpDocumentTypes.resolveAndValidateSelection).not.toHaveBeenCalled()
			expect(dc.addSigner).not.toHaveBeenCalled()
			expect(projectInsert.values).toHaveBeenCalledWith(
				expect.objectContaining({ signingMode: "live" })
			)
			expect(mockDb.insert).toHaveBeenCalledTimes(1)
			expect(result.documentTypes).toEqual([])
		})

		it("persists pre-signed mode when provided", async () => {
			const { service } = createService()
			const projectInsert = mockInsertReturning(quicksignProjects, [
				{ ...baseProject, status: "draft", signingMode: "pre_signed" },
			])
			mockUpdateReturning(quicksignProjects, [{ ...baseProject, signingMode: "pre_signed" }])
			mockSelectRows([])

			const result = await service.create(ctx, {
				title: "Document",
				documentFileId: "file-1",
				signingMode: "pre_signed",
			})

			expect(projectInsert.values).toHaveBeenCalledWith(
				expect.objectContaining({ signingMode: "pre_signed" })
			)
			expect(result.signingMode).toBe("pre_signed")
		})

		it("rejects invalid document type selections before creating a project", async () => {
			const { service, enpDocumentTypes } = createService()
			enpDocumentTypes.resolveAndValidateSelection.mockRejectedValue(
				new ORPCError("BAD_REQUEST", { message: "Invalid document type" })
			)

			await expect(
				service.create(ctx, {
					title: "Document",
					documentFileId: "file-1",
					enpDocumentTypeIds: ["foreign-dt"],
				})
			).rejects.toBeInstanceOf(ORPCError)

			expect(mockDb.insert).not.toHaveBeenCalled()
		})
	})

	describe("finalize", () => {
		it("copies quicksign document type snapshots onto the appointment", async () => {
			const { service } = createService()
			mockInsertReturning(appointments, [
				{
					id: "apt-1",
				},
			])
			mockInsertValues(appointmentDocuments)
			mockSelectRows([
				{ enpDocumentTypeId: "dt-1", pricePhpSnapshot: 250 },
				{ enpDocumentTypeId: "dt-2", pricePhpSnapshot: 400 },
			])
			const appointmentTypeInsert = mockInsertValues(appointmentDocumentTypes)
			mockUpdateWhere(quicksignProjects)

			await service.finalize(ctx, {
				id: "qs-1",
				scheduledAt: "2026-06-15T02:00:00.000Z",
				durationMinutes: 60,
				notarizationType: "acknowledgment",
				sessionMode: "hybrid",
			})

			expect(appointmentTypeInsert.values).toHaveBeenCalledWith([
				expect.objectContaining({
					appointmentId: "apt-1",
					enpDocumentTypeId: "dt-1",
					pricePhpSnapshot: 250,
				}),
				expect.objectContaining({
					appointmentId: "apt-1",
					enpDocumentTypeId: "dt-2",
					pricePhpSnapshot: 400,
				}),
			])
		})

		it("skips appointment document type rows for legacy quicksign projects", async () => {
			const { service } = createService()
			mockInsertReturning(appointments, [
				{
					id: "apt-1",
				},
			])
			mockInsertValues(appointmentDocuments)
			mockSelectRows([])
			mockUpdateWhere(quicksignProjects)

			await service.finalize(ctx, {
				id: "qs-1",
				scheduledAt: "2026-06-15T02:00:00.000Z",
				durationMinutes: 60,
				notarizationType: "acknowledgment",
				sessionMode: "hybrid",
			})

			expect(mockDb.insert).toHaveBeenCalledTimes(2)
			expect(mockDb.insert).not.toHaveBeenCalledWith(appointmentDocumentTypes)
		})

		it("prepares live in-person IEN without sending the principal link", async () => {
			const { service, email } = createService()
			jest
				.spyOn(service as any, "resolveInstrumentDocumentTypeForAppointment")
				.mockResolvedValue("Document")
			mockInsertReturning(appointments, [{ id: "apt-1" }])
			mockInsertValues(appointmentDocuments)
			mockSelectLimitRows([])
			mockSelectRows([])
			mockUpdateWhere(quicksignProjects)

			const result = await service.finalize(ctx, {
				id: "qs-1",
				scheduledAt: "2026-06-15T02:00:00.000Z",
				durationMinutes: 60,
				notarizationType: "acknowledgment",
				sessionMode: "in_person",
				prepareOnly: true,
			})

			expect(result.appointmentId).toBe("apt-1")
			expect(result.signingLinksSent).toBe(false)
			expect(email.sendQuicksignSessionInvite).not.toHaveBeenCalled()
		})

		it("does not require a LiveKit room when enrolling IEN in-person witnesses", async () => {
			const { service, sessions } = createService()
			mockSelectLimitRows([{ sessionMode: "in_person" }])

			await expect(
				(
					service as unknown as {
						ensureWitnessSessionParticipants: (
							appointmentId: string,
							witnessUserIds: string[]
						) => Promise<void>
					}
				).ensureWitnessSessionParticipants("apt-1", ["witness-user-1"])
			).resolves.toBeUndefined()

			expect(sessions.ensureRoomForAppointment).not.toHaveBeenCalled()
		})

		it("returns valid sign URLs when the project is already linked to an appointment", async () => {
			const { service, meetingSigners } = createService()
			jest.spyOn(service as any, "loadProjectForEnp").mockResolvedValue({
				...completedProject,
				appointmentId: "apt-existing",
				signingMode: "pre_signed",
			})
			jest.spyOn(service as any, "resolveReviewClientContextForProject").mockResolvedValue({
				email: "client@example.com",
				firstName: "Priya",
				lastName: "Client",
				clientUserId: "client-1",
			})
			mockSelectLimitRows([{ clientUserId: "client-1" }])
			mockSelectLimitRows([
				{
					clientUserId: "client-1",
					kind: "quicksign",
					notarizationType: "acknowledgment",
					sessionMode: "in_person",
					title: "Document",
				},
			])
			mockSelectLimitRows([{ livenessPassed: true, locationVerified: true }])

			const result = await service.finalize(ctx, {
				id: "qs-1",
				scheduledAt: "2026-06-15T02:00:00.000Z",
				durationMinutes: 60,
				notarizationType: "acknowledgment",
				sessionMode: "hybrid",
			})

			expect(
				meetingSigners.ensureMeetingSignatureRequestsForQuicksignDocument
			).toHaveBeenCalledWith("apt-existing", "file-1", "enp-1", "client-1")
			expect(result.signDocumentUrl).toBe("https://app.test/ien/apt-existing/file-1/enp")
			expect(result.clientSignDocumentUrl).toBe("https://app.test/appointments/apt-existing/lobby")
			expect(result.enpSignDocumentUrl).toBe(result.signDocumentUrl)
		})

		describe("ENP sign link (finalize results)", () => {
			type BuildUrls = (args: {
				appointmentId: string
				documentFileId: string
				isPreSigned: boolean
				lobbyUrl: string
				signingProvider: string | null
				sessionMode: string | null | undefined
			}) => { signDocumentUrl: string; clientSignDocumentUrl: string; enpSignDocumentUrl: string }
			const build = (
				service: unknown,
				args: { isPreSigned: boolean; signingProvider: string | null; sessionMode: string | null }
			) =>
				(service as { buildLinkedProjectSignUrls: BuildUrls }).buildLinkedProjectSignUrls.call(
					service,
					{
						appointmentId: "apt-1",
						documentFileId: "file-1",
						lobbyUrl: "https://app.test/appointments/apt-1/lobby",
						...args,
					}
				)
			const deepLink =
				"https://app.test/ien-session?appointmentId=apt-1&documentFileId=file-1&action=enp-sign"

			it.each([true, false])(
				"QSign in person (pre-signed=%s): the /ien-session deep link",
				isPreSigned => {
					const { service } = createService()
					const urls = build(service, {
						isPreSigned,
						signingProvider: "qsign",
						sessionMode: "in_person",
					})
					expect(urls.enpSignDocumentUrl).toBe(deepLink)
					// Unchanged links.
					expect(urls.signDocumentUrl).toBe(
						isPreSigned
							? "https://app.test/ien/apt-1/file-1/enp"
							: "https://app.test/ien/apt-1/file-1/principal"
					)
				}
			)

			it.each([
				[true, "doconchain", "in_person"],
				[false, "doconchain", "in_person"],
				[false, "qsign", "hybrid"],
			])(
				"pre-signed=%s, %s / %s: keeps the old ENP page",
				(isPreSigned, signingProvider, sessionMode) => {
					const { service } = createService()
					const urls = build(service, { isPreSigned, signingProvider, sessionMode })
					expect(urls.enpSignDocumentUrl).toBe("https://app.test/ien/apt-1/file-1/enp")
				}
			)
		})

		it("sends the principal link for linked live in-person IEN after anchor capture", async () => {
			const { service, email } = createService()
			jest.spyOn(service as any, "loadProjectForEnp").mockResolvedValue({
				...completedProject,
				appointmentId: "apt-existing",
				signingMode: "live",
				principalSigningInviteSentAt: null,
			})
			jest.spyOn(service as any, "assertFreshEnpPresenceAnchor").mockResolvedValue(undefined)
			jest.spyOn(service as any, "resolveAppointmentDocumentOrdinal").mockResolvedValue(null)
			jest.spyOn(service as any, "resolveReviewQueueSharedAppointmentId").mockResolvedValue(null)
			jest.spyOn(service as any, "sendIenSigningLinkDm").mockResolvedValue(undefined)
			jest.spyOn(service as any, "loadAppointmentSignerScheduleContext").mockResolvedValue(null)
			jest.spyOn(service as any, "sendIenWitnessSigningInvites").mockResolvedValue(undefined)
			jest.spyOn(service as any, "claimInviteSentFlag").mockResolvedValue(new Date())
			mockSelectLimitRows([{ clientUserId: "client-1" }])
			mockSelectLimitRows([
				{
					clientUserId: "client-1",
					kind: "quicksign",
					notarizationType: "acknowledgment",
					sessionMode: "in_person",
					title: "Document",
				},
			])
			mockSelectLimitRows([
				{
					id: "qs-1",
					documentFileObjectId: "file-1",
					principalSigningInviteSentAt: null,
					witnessSigningInvitesSentAt: new Date("2026-06-15T01:00:00.000Z"),
				},
			])

			const result = await service.finalize(ctx, {
				id: "qs-1",
				scheduledAt: "2026-06-15T02:00:00.000Z",
				durationMinutes: 60,
				notarizationType: "acknowledgment",
				sessionMode: "in_person",
			})

			expect(result.signingLinksSent).toBe(true)
			expect(email.sendQuicksignSessionInvite).toHaveBeenCalledWith(
				"client@example.com",
				expect.objectContaining({
					subject: expect.stringContaining("Document"),
				})
			)
		})
	})

	describe("pre-finalize IEN cancellation booking", () => {
		const booking = {
			id: "apt-review",
			enpUserId: "enp-1",
			clientUserId: "client-1",
			sessionMode: "in_person",
			kind: "standard",
			status: "confirmed",
		}

		it("exposes the review booking without advancing a plotting project's appointmentId", async () => {
			const { service } = createService()
			jest.spyOn(service as any, "loadReviewBookingAppointment").mockResolvedValue(booking)
			const result = await (service as any).shapeProject(baseProject, [], undefined, {
				ownerName: "Notary",
				documentTypes: [],
			})
			expect(result.appointmentId).toBeNull()
			expect(result.cancellationAppointmentId).toBe("apt-review")
			expect(result.plotCompletedAt).toBeNull()
		})

		it.each(["cancelled", "declined"])(
			"rejects resume against a %s review booking",
			async status => {
				const { service } = createService()
				jest
					.spyOn(service as any, "loadReviewBookingAppointment")
					.mockResolvedValue({ ...booking, status })
				jest.spyOn(service as any, "loadEnpRow").mockResolvedValue({})
				jest.spyOn(service as any, "loadProjectDocumentTypes").mockResolvedValue([])
				mockSelectLimitRows([{ status }])
				await expect(service.getOne(ctx, "qs-1")).rejects.toMatchObject({ code: "CONFLICT" })
			}
		)

		it("omits a cancelled review booking from the resumable IEN list", async () => {
			const { service } = createService()
			jest
				.spyOn(service as any, "loadReviewBookingAppointment")
				.mockResolvedValue({ ...booking, status: "cancelled" })
			const query: any = {}
			for (const method of ["from", "leftJoin", "where"])
				query[method] = jest.fn().mockReturnValue(query)
			query.orderBy = jest.fn().mockResolvedValue([{ row: baseProject }])
			mockDb.select.mockReturnValueOnce(query)
			expect(await service.listInPersonSessions(ctx)).toEqual([])
		})
		it("does not finalize against an already-cancelled review booking", async () => {
			const { service } = createService()
			jest
				.spyOn(service as any, "loadReviewBookingAppointment")
				.mockResolvedValue({ ...booking, status: "cancelled" })
			await expect(
				service.finalize(ctx, {
					id: "qs-1",
					scheduledAt: "2026-06-15T02:00:00.000Z",
					durationMinutes: 60,
					notarizationType: "acknowledgment",
					sessionMode: "in_person",
				})
			).rejects.toMatchObject({ code: "CONFLICT" })
			expect(mockDb.insert).not.toHaveBeenCalled()
		})

		it("does not finalize a cancelled project into a fresh appointment", async () => {
			const { service } = createService()
			jest
				.spyOn(service as any, "loadProjectForEnp")
				.mockResolvedValue({ ...baseProject, status: "cancelled" })
			await expect(
				service.finalize(ctx, {
					id: "qs-1",
					scheduledAt: "2026-06-15T02:00:00.000Z",
					durationMinutes: 60,
					notarizationType: "acknowledgment",
					sessionMode: "in_person",
				})
			).rejects.toMatchObject({ code: "CONFLICT" })
			expect(mockDb.insert).not.toHaveBeenCalled()
		})

		it.each([true, false])(
			"verifies the review booking client matches (match=%s)",
			async matches => {
				const { service } = createService()
				;(service as any).loadReviewBookingAppointment.mockRestore()
				const limit = jest.fn().mockResolvedValue([
					{
						approvedAppointmentId: null,
						quoteAppointmentId: "apt-review",
						enpUserId: "enp-1",
						clientUserId: "client-1",
						sessionMode: "in_person",
					},
				])
				mockDb.select.mockReturnValueOnce({
					from: () => ({ innerJoin: () => ({ where: () => ({ limit }) }) }),
				})
				mockSelectLimitRows([
					{ ...booking, clientUserId: matches ? "client-1" : "unrelated-client" },
				])
				expect(await (service as any).loadReviewBookingAppointment("qs-1", "enp-1")).toEqual(
					matches ? booking : null
				)
			}
		)

		it("never exposes another ENP's review booking", async () => {
			const { service } = createService()
			;(service as any).loadReviewBookingAppointment.mockRestore()
			const limit = jest.fn().mockResolvedValue([
				{
					quoteAppointmentId: "apt-review",
					enpUserId: "other-enp",
					sessionMode: "in_person",
				},
			])
			mockDb.select.mockReturnValueOnce({
				from: () => ({ innerJoin: () => ({ where: () => ({ limit }) }) }),
			})
			expect(await (service as any).loadReviewBookingAppointment("qs-1", "enp-1")).toBeNull()
		})

		it("completes in-person QuickSign docs via appointmentSupportsIenSigning (hybrid included)", () => {
			const source = readFileSync(path.join(__dirname, "quicksign.service.ts"), "utf8")
			const start = source.indexOf("private async tryCompleteInPersonQuicksignDocument(")
			const end = source.indexOf("private async loadQuicksignRowForMeetingSignatureSync(")
			expect(start).toBeGreaterThan(-1)
			expect(end).toBeGreaterThan(start)
			const method = source.slice(start, end)
			expect(method).toContain("appointmentSupportsIenSigning(apt)")
			expect(method).not.toContain('sessionMode !== "in_person"')
			expect(source).toContain(
				'input.sessionMode === "in_person" || input.sessionMode === "hybrid"'
			)
		})

		it("attaches hybrid review bookings the same way as pure IEN", async () => {
			const { service } = createService()
			;(service as any).loadReviewBookingAppointment.mockRestore()
			const hybridBooking = {
				...booking,
				sessionMode: "hybrid" as const,
			}
			const limit = jest.fn().mockResolvedValue([
				{
					approvedAppointmentId: null,
					quoteAppointmentId: "apt-review",
					enpUserId: "enp-1",
					clientUserId: "client-1",
					sessionMode: "hybrid",
				},
			])
			mockDb.select.mockReturnValueOnce({
				from: () => ({ innerJoin: () => ({ where: () => ({ limit }) }) }),
			})
			mockSelectLimitRows([hybridBooking])
			expect(await (service as any).loadReviewBookingAppointment("qs-1", "enp-1")).toEqual(
				hybridBooking
			)
		})

		it("ignores remote review bookings for the IEN shared-appointment attach", async () => {
			const { service } = createService()
			;(service as any).loadReviewBookingAppointment.mockRestore()
			const limit = jest.fn().mockResolvedValue([
				{
					quoteAppointmentId: "apt-review",
					enpUserId: "enp-1",
					clientUserId: "client-1",
					sessionMode: "remote",
				},
			])
			mockDb.select.mockReturnValueOnce({
				from: () => ({ innerJoin: () => ({ where: () => ({ limit }) }) }),
			})
			expect(await (service as any).loadReviewBookingAppointment("qs-1", "enp-1")).toBeNull()
		})
	})

	describe("setSigningMode", () => {
		it("updates signing mode for the authenticated ENP project", async () => {
			const { service } = createService()
			mockDb.update.mockReset()
			mockDb.select.mockReset()
			const loadProjectForEnp = jest
				.spyOn(service as any, "loadProjectForEnp")
				.mockResolvedValue(baseProject)
			const update = mockUpdateReturning(quicksignProjects, [
				{ ...baseProject, signingMode: "pre_signed" },
			])
			mockSelectRows([])

			const result = await service.setSigningMode(ctx, "qs-1", "pre_signed")

			expect(loadProjectForEnp).toHaveBeenCalledWith("qs-1", "enp-1")
			expect(update.set).toHaveBeenCalledWith(
				expect.objectContaining({ signingMode: "pre_signed" })
			)
			expect(result.signingMode).toBe("pre_signed")
		})

		it("rejects a project outside the authenticated ENP scope", async () => {
			const { service } = createService()
			jest
				.spyOn(service as any, "loadProjectForEnp")
				.mockRejectedValueOnce(new ORPCError("NOT_FOUND", { message: "QuickSign not found" }))

			await expect(service.setSigningMode(ctx, "qs-foreign", "pre_signed")).rejects.toBeInstanceOf(
				ORPCError
			)

			expect(mockDb.update).not.toHaveBeenCalled()
		})
	})

	describe("syncQuicksignPlotSigners (pre-signed Viewer)", () => {
		it("restores the ENP when a legacy project is missing the owner recipient", async () => {
			const { service, dc } = createService()

			await (service as any).syncQuicksignPlotSigners("enp-1", "dc-live-legacy", [
				{
					id: "signer-1",
					projectId: "qs-1",
					email: "client@example.com",
					firstName: "Priya",
					lastName: "Client",
					role: "principal",
					sequenceOrder: 1,
					signedAt: null,
					createdAt: new Date(),
					updatedAt: new Date(),
				},
			])

			expect(dc.addSigner).toHaveBeenNthCalledWith(
				1,
				expect.objectContaining({
					projectUuid: "dc-live-legacy",
					email: "enp@example.com",
					signerType: "ME",
				})
			)
			expect(dc.addSigner).toHaveBeenNthCalledWith(
				2,
				expect.objectContaining({
					email: "client@example.com",
					signerType: "GUEST",
				})
			)
		})

		it("replaces stamp-enrolled Signers with Viewers via ensureGuestParticipantRole", async () => {
			const { service, dc } = createService()
			dc.getProjectDetails.mockResolvedValue({
				signers: [
					{
						id: "dc-signer-1",
						email: "invited@example.com",
						isViewer: false,
					},
				],
			})

			await (
				service as unknown as {
					syncQuicksignPlotSigners: (
						enpUserId: string,
						projectUuid: string,
						signers: Array<{
							id: string
							projectId: string
							email: string
							firstName: string
							lastName: string
							role: "witness"
							sequenceOrder: number
							signedAt: Date | null
							createdAt: Date
							updatedAt: Date
						}>,
						opts?: { preSignedEnpOnly?: boolean }
					) => Promise<void>
				}
			).syncQuicksignPlotSigners(
				"enp-1",
				"dc-presigned-plot",
				[
					{
						id: "signer-invited",
						projectId: "qs-1",
						email: "invited@example.com",
						firstName: "Invited",
						lastName: "Witness",
						role: "witness",
						sequenceOrder: 2,
						signedAt: null,
						createdAt: new Date("2026-06-15T00:00:00.000Z"),
						updatedAt: new Date("2026-06-15T00:00:00.000Z"),
					},
				],
				{ preSignedEnpOnly: true }
			)

			expect(dc.removeSignersExceptOwner).toHaveBeenCalledWith(
				expect.objectContaining({
					projectUuid: "dc-presigned-plot",
					ownerEmail: "enp@example.com",
				})
			)
			expect(dc.ensureGuestParticipantRole).toHaveBeenCalledWith(
				expect.objectContaining({
					projectUuid: "dc-presigned-plot",
					email: "invited@example.com",
					signerRole: "Viewer",
					existing: expect.objectContaining({
						email: "invited@example.com",
						isViewer: false,
					}),
				})
			)
			expect(dc.addSigner).not.toHaveBeenCalled()
		})
	})

	describe("addSigner (pre-signed Viewer)", () => {
		it("registers an invited pre-signed party as a DocOnChain Viewer", async () => {
			const { service, dc } = createService()
			mockDb.select.mockReset()
			mockDb.insert.mockReset()
			jest.spyOn(service as any, "loadProjectForEnp").mockResolvedValue({
				...completedProject,
				signingMode: "pre_signed",
				appointmentId: "apt-1",
				doconchainProjectUuid: "dc-presigned-1",
			})
			const maxWhere = jest.fn().mockResolvedValue([{ maxSeq: 1 }])
			const maxFrom = jest.fn().mockReturnValue({ where: maxWhere })
			mockDb.select.mockReturnValueOnce({ from: maxFrom })
			mockInsertReturning(quicksignSigners, [
				{
					id: "signer-2",
					projectId: "qs-1",
					firstName: "Invited",
					lastName: "Witness",
					email: "invited@example.com",
					role: "witness",
					sequenceOrder: 2,
					signedAt: null,
					createdAt: new Date("2026-06-15T00:00:00.000Z"),
					updatedAt: new Date("2026-06-15T00:00:00.000Z"),
				},
			])
			jest.spyOn(service as any, "loadSigners").mockResolvedValue([
				{
					id: "signer-1",
					projectId: "qs-1",
					firstName: "Priya",
					lastName: "Client",
					email: "client@example.com",
					role: "principal",
					sequenceOrder: 1,
					signedAt: null,
					createdAt: new Date("2026-06-15T00:00:00.000Z"),
					updatedAt: new Date("2026-06-15T00:00:00.000Z"),
				},
				{
					id: "signer-2",
					projectId: "qs-1",
					firstName: "Invited",
					lastName: "Witness",
					email: "invited@example.com",
					role: "witness",
					sequenceOrder: 2,
					signedAt: null,
					createdAt: new Date("2026-06-15T00:00:00.000Z"),
					updatedAt: new Date("2026-06-15T00:00:00.000Z"),
				},
			])
			jest.spyOn(service as any, "shapeProject").mockResolvedValue({
				id: "qs-1",
				signingMode: "pre_signed",
			})

			await service.addSigner(ctx, {
				id: "qs-1",
				firstName: "Invited",
				lastName: "Witness",
				email: "invited@example.com",
				role: "witness",
			})

			expect(dc.ensureGuestParticipantRole).toHaveBeenCalledWith(
				expect.objectContaining({
					projectUuid: "dc-presigned-1",
					email: "invited@example.com",
					signerRole: "Viewer",
					signerType: "GUEST",
				})
			)
			expect(dc.addSigner).not.toHaveBeenCalled()
		})
	})

	describe("cancelInPersonSession", () => {
		const activeProject = {
			...baseProject,
			status: "pending_signatures" as const,
			appointmentId: "apt-1",
			completedAt: null,
			notarizedFileObjectId: null,
		}

		it("cancels an active in-person session and unlinks the review file", async () => {
			const { service } = createService()
			jest
				.spyOn(service as any, "loadProjectForEnp")
				.mockResolvedValue({ ...activeProject, appointmentId: null })
			mockSelectLimitRows([])
			const projectUpdate = mockUpdateWhere(quicksignProjects)
			const reviewUnlink = mockUpdateWhere(documentReviewRequestFiles)

			const result = await service.cancelInPersonSession(ctx, "qs-1", {
				reason: "Cannot proceed",
				reasonCode: "other",
			})

			expect(result).toEqual({ id: "qs-1", status: "cancelled" })
			expect(projectUpdate.set).toHaveBeenCalledWith(
				expect.objectContaining({
					status: "cancelled",
					cancelReason: "Cannot proceed",
					cancelReasonCode: "other",
					updatedAt: expect.any(Date),
				})
			)
			expect(projectUpdate.where).toHaveBeenCalled()
			expect(reviewUnlink.set).toHaveBeenCalledWith({ quicksignProjectId: null })
			expect(reviewUnlink.where).toHaveBeenCalled()
		})

		it("closes the approved IEN review card when a zero-booking project is cancelled (840e… regression)", async () => {
			const { cancelIenReviewRequestsForProjects } = jest.requireMock(
				"./lib/cancel-ien-review-requests"
			) as { cancelIenReviewRequestsForProjects: jest.Mock }
			cancelIenReviewRequestsForProjects.mockClear()
			const { service } = createService()
			jest
				.spyOn(service as any, "loadProjectForEnp")
				.mockResolvedValue({ ...activeProject, appointmentId: null })
			mockSelectLimitRows([])
			mockUpdateWhere(quicksignProjects)
			mockUpdateWhere(documentReviewRequestFiles)

			await service.cancelInPersonSession(ctx, "qs-1", {
				reason: "Client left",
				reasonCode: "other",
			})

			expect(cancelIenReviewRequestsForProjects).toHaveBeenCalledWith(["qs-1"], {
				reason: "Client left",
				now: expect.any(Date),
			})
		})

		it("delegates an already-booked IEN session to the REN cancellation service", async () => {
			const { service, appointmentService } = createService()
			jest.spyOn(service as any, "loadProjectForEnp").mockResolvedValue(activeProject)
			await expect(
				service.cancelInPersonSession(ctx, "qs-1", {
					reason: "Cannot proceed",
					reasonCode: "other",
				})
			).resolves.toEqual({ id: "qs-1", status: "cancelled" })
			expect(appointmentService.cancelAppointment).toHaveBeenCalledWith(ctx, {
				id: activeProject.appointmentId,
				reason: "Cannot proceed",
				reasonCode: "other",
			})
			expect(mockDb.update).not.toHaveBeenCalled()
		})

		it("returns a conflict when the session is already cancelled", async () => {
			const { service } = createService()
			jest.spyOn(service as any, "loadProjectForEnp").mockResolvedValue({
				...activeProject,
				status: "cancelled",
			})

			await expect(service.cancelInPersonSession(ctx, "qs-1")).rejects.toMatchObject({
				code: "CONFLICT",
				message: "This in-person session is already cancelled",
			})

			expect(mockDb.update).not.toHaveBeenCalled()
			expect(mockDb.select).not.toHaveBeenCalled()
		})

		it("returns a handled error when the session is already completed", async () => {
			const { service } = createService()
			jest.spyOn(service as any, "loadProjectForEnp").mockResolvedValue({
				...activeProject,
				status: "completed",
				appointmentId: null,
				completedAt: new Date("2026-06-16T00:00:00.000Z"),
			})

			await expect(service.cancelInPersonSession(ctx, "qs-1")).rejects.toMatchObject({
				code: "BAD_REQUEST",
				message: "A finished in-person session cannot be cancelled",
			})

			expect(mockDb.update).not.toHaveBeenCalled()
		})

		it("returns not found when the project is missing or owned by another ENP", async () => {
			const { service } = createService()
			jest.spyOn(service as any, "loadProjectForEnp").mockRestore()
			mockSelectLimitRows([])

			await expect(service.cancelInPersonSession(ctx, "missing")).rejects.toMatchObject({
				code: "NOT_FOUND",
				message: "QuickSign project missing not found",
			})

			mockSelectLimitRows([{ ...activeProject, enpUserId: "other-enp" }])

			await expect(service.cancelInPersonSession(ctx, "qs-1")).rejects.toMatchObject({
				code: "NOT_FOUND",
				message: "QuickSign project qs-1 not found",
			})

			expect(mockDb.update).not.toHaveBeenCalled()
		})

		it("returns unauthorized when the caller has no session", async () => {
			const { service } = createService()
			jest.spyOn(service as any, "assertEnp").mockRestore()
			;(assertEnpSessionAccess as jest.Mock).mockImplementationOnce(async (sessionCtx: unknown) => {
				const userId = (sessionCtx as { userId?: string } | null)?.userId
				if (!userId) {
					throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
				}
				return sessionCtx
			})

			await expect(service.cancelInPersonSession(null, "qs-1")).rejects.toMatchObject({
				code: "UNAUTHORIZED",
				message: "Authentication required",
			})

			expect(mockDb.update).not.toHaveBeenCalled()
			expect(mockDb.select).not.toHaveBeenCalled()
		})
	})

	describe("meeting roster sync user link (QUA-657)", () => {
		const signer = (id: string, role: "principal" | "witness" | "notary", email: string) => ({
			id,
			projectId: "qs-1",
			firstName: "A",
			lastName: "B",
			email,
			role,
			sequenceOrder: 1,
			userId: null,
			signedAt: null,
			createdAt: new Date("2026-06-15T00:00:00.000Z"),
			updatedAt: new Date("2026-06-15T00:00:00.000Z"),
		})

		it("records the user each project signer row was assigned to on the rows it persists", async () => {
			const { service } = createService()
			const setSigners = jest.fn().mockResolvedValue(undefined)
			;(service as any).meetingSigners = { setMeetingDocumentSigners: setSigners }
			jest.spyOn(service as any, "ensureWitnessSessionParticipants").mockResolvedValue(undefined)
			jest
				.spyOn(service as any, "resolveOptionalPlatformUserIdForWitnessEmail")
				.mockImplementation(async (email: unknown) =>
					email === "witness@example.com"
						? "witness-user"
						: email === "not-a-user@example.com"
							? "registered-after-invite-user"
							: null
				)

			await (service as any).applyMeetingSignersForFinalize(
				ctx,
				"appt-1",
				"file-1",
				[
					signer("s-principal", "principal", "client-old-address@example.com"),
					signer("s-witness", "witness", "witness@example.com"),
					signer("s-unknown", "witness", "not-a-user@example.com"),
					signer("s-enp", "notary", "enp@example.com"),
				],
				"client-1",
				false,
				false,
				"enp@example.com"
			)

			type PersistedRow = { email: string; userId: string | null }
			const [, , , assignments, options] = setSigners.mock.calls[0] as [
				unknown,
				unknown,
				unknown,
				unknown,
				{ quicksignSignerRows: PersistedRow[] },
			]
			expect(assignments).toEqual([
				{ userId: "client-1", role: "principal" },
				{ userId: "witness-user", role: "witness" },
				{ userId: "registered-after-invite-user", role: "witness" },
				{ userId: "enp-1", role: "notary" },
			])
			const byEmail = new Map<string, string | null>(
				options.quicksignSignerRows.map(row => [row.email, row.userId])
			)
			// The principal row maps to the booking client although its email is not theirs.
			expect(byEmail.get("client-old-address@example.com")).toBe("client-1")
			expect(byEmail.get("witness@example.com")).toBe("witness-user")
			expect(byEmail.get("not-a-user@example.com")).toBe("registered-after-invite-user")
			expect(byEmail.get("enp@example.com")).toBe("enp-1")
			expect(byEmail.get("not-a-user@example.com")).toBe("registered-after-invite-user")
		})

		it("blocks live session preparation when an additional signer has no account", async () => {
			const { service } = createService()
			jest.spyOn(service as any, "ensureWitnessSessionParticipants").mockResolvedValue(undefined)
			jest
				.spyOn(service as any, "resolveOptionalPlatformUserIdForWitnessEmail")
				.mockResolvedValue(null)

			await expect(
				(service as any).applyMeetingSignersForFinalize(
					ctx,
					"appt-1",
					"file-1",
					[
						signer("s-principal", "principal", "client@example.com"),
						signer("s-witness", "witness", "pending@example.com"),
					],
					"client-1",
					false,
					false,
					"enp@example.com"
				)
			).rejects.toMatchObject({
				message: expect.stringContaining("pending@example.com"),
			})
		})
	})

	describe("assertEnpLocationReadyForInvites (QUA-659)", () => {
		const row = {
			...baseProject,
			appointmentId: "appt-1",
			witnessSigningInvitesSentAt: null as Date | null,
		}

		afterEach(() => {
			// A skipped branch leaves its queued select result behind.
			mockDb.select.mockReset()
		})

		function rowsOnce(rows: unknown[]) {
			const limit = jest.fn().mockResolvedValue(rows)
			const where = jest.fn().mockReturnValue({ limit })
			mockDb.select.mockReturnValueOnce({ from: jest.fn().mockReturnValue({ where }) })
		}

		function arrange(opts?: {
			project?: Partial<typeof row>
			targets?: unknown[]
			sequentialInvites?: boolean
		}) {
			const { service } = createService()
			rowsOnce([{ ...row, ...opts?.project }])
			rowsOnce([{ sessionMode: "in_person", kind: "quicksign", notarizationType: "ien" }])
			jest.spyOn(service as any, "loadEnpRow").mockResolvedValue({ email: "enp@example.com" })
			jest.spyOn(service as any, "loadSigners").mockResolvedValue([])
			jest
				.spyOn(service as any, "isIenSequentialInviteAppointment")
				.mockResolvedValue(opts?.sequentialInvites ?? true)
			jest
				.spyOn(service as any, "resolveWitnessInviteTargets")
				.mockResolvedValue(opts?.targets ?? [{ userId: "witness-1" }])
			const anchor = jest
				.spyOn(service as any, "assertFreshEnpPresenceAnchor")
				.mockRejectedValue(
					new Error("Set the ENP signing location before sending IEN signing links.")
				)
			return { service, anchor }
		}

		it("raises the signing-location error when the witness invites are due and no anchor is fresh", async () => {
			const { service, anchor } = arrange()
			await expect((service as any).assertEnpLocationReadyForInvites("qs-1")).rejects.toThrow(
				"Set the ENP signing location"
			)
			expect(anchor).toHaveBeenCalledWith("appt-1")
		})

		it.each([
			[
				"the witness invites already went out",
				{ project: { witnessSigningInvitesSentAt: new Date() } },
			],
			["there is no witness to email", { targets: [] }],
			["the appointment sends no sequential invites", { sequentialInvites: false }],
			["the project is not linked to a meeting", { project: { appointmentId: null } }],
		])("does not check the location when %s", async (_name, opts) => {
			const { service, anchor } = arrange(opts as Parameters<typeof arrange>[0])
			await expect(
				(service as any).assertEnpLocationReadyForInvites("qs-1")
			).resolves.toBeUndefined()
			expect(anchor).not.toHaveBeenCalled()
		})
	})

	describe("pre-signed QSign: the ENP's turn email after attestation", () => {
		// The invite round stamps enpSigningInviteSentAt on the row it is given: a fresh row per test.
		const preSignedRow = () => ({
			...baseProject,
			id: "qs-pre",
			appointmentId: "appt-1",
			documentFileObjectId: "file-pre",
			signingMode: "pre_signed",
			signingProvider: "qsign",
			plotCompletedAt: new Date("2026-06-15T01:00:00.000Z"),
			enpSigningInviteSentAt: null as Date | null,
		})

		function arrange(partyAttestationsComplete: boolean | undefined) {
			const ctxService = createService()
			const { service, ienAttestation, email } = ctxService
			;(resolveEffectiveQuicksignSigningMode as jest.Mock).mockResolvedValueOnce("pre_signed")
			const limit = jest
				.fn()
				.mockResolvedValue([
					{ sessionMode: "in_person", kind: "quicksign", notarizationType: "acknowledgment" },
				])
			mockDb.select.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({ where: jest.fn().mockReturnValue({ limit }) }),
			})
			mockSelectRows([
				{ status: "signed", signerRole: "principal" },
				{ status: "pending", signerRole: "notary" },
			])
			jest.spyOn(service as any, "isIenSequentialInviteAppointment").mockResolvedValue(true)
			const claim = jest
				.spyOn(service as any, "claimInviteSentFlag")
				.mockResolvedValue(new Date("2026-06-15T02:00:00.000Z"))
			;(ienAttestation as Record<string, jest.Mock>).listForProject = jest
				.fn()
				.mockResolvedValue({ attestations: [], partyAttestationsComplete })
			return { service, email, claim, ienAttestation }
		}

		it("emails the ENP once every party attested, with the /ien-session deep link", async () => {
			const { service, email, claim } = arrange(true)
			await (service as any).maybeSendSequentialIenSigningInvites(preSignedRow(), "enp@example.com")
			expect(claim).toHaveBeenCalledWith("qs-pre", "enpSigningInviteSentAt")
			expect(email.sendQuicksignSessionInvite).toHaveBeenCalledTimes(1)
			const [to, invite] = email.sendQuicksignSessionInvite.mock.calls[0]
			expect(to).toBe("enp@example.com")
			expect(JSON.stringify(invite)).toContain(
				"https://app.test/ien-session?appointmentId=appt-1&documentFileId=file-pre&action=enp-sign"
			)
		})

		it("waits while a party has not attested", async () => {
			const { service, email, claim } = arrange(false)
			await (service as any).maybeSendSequentialIenSigningInvites(preSignedRow(), "enp@example.com")
			expect(claim).not.toHaveBeenCalled()
			expect(email.sendQuicksignSessionInvite).not.toHaveBeenCalled()
		})

		it("keeps the DocOnChain pre-signed rule (no attestation lookup)", async () => {
			const { service, email, ienAttestation } = arrange(false)
			await (service as any).maybeSendSequentialIenSigningInvites(
				{ ...preSignedRow(), signingProvider: "doconchain" },
				"enp@example.com"
			)
			expect((ienAttestation as Record<string, jest.Mock>).listForProject).not.toHaveBeenCalled()
			expect(email.sendQuicksignSessionInvite).toHaveBeenCalledTimes(1)
		})
	})

	describe("sendIenSigningLinkDm", () => {
		it("notifies the recipient in realtime after sending the signing link DM", async () => {
			const { service, events, messages } = createService()

			await (service as any).sendIenSigningLinkDm({
				enpUserId: "enp-1",
				recipientUserId: "client-1",
				signDocumentUrl: " https://app.test/sign ",
				documentTitle: "Secretary Certificate",
				role: "principal",
				documentIndex: 1,
				documentCount: 2,
			})

			expect(messages.sendDirectTextMessage).toHaveBeenCalled()
			expect(events.emitToUser).toHaveBeenCalledWith("client-1", "quicksign:signing-link-sent", {
				documentTitle: "Secretary Certificate",
				role: "principal",
				signDocumentUrl: "https://app.test/sign",
				documentIndex: 1,
				documentCount: 2,
				reviewRequestId: null,
			})
		})

		it("links the booking client to their upload details page", async () => {
			const { service, events } = createService()
			const limit = jest
				.fn()
				.mockResolvedValue([{ reviewRequestId: "review-1", clientUserId: "client-1" }])
			const where = jest.fn().mockReturnValue({ limit })
			const innerJoin = jest.fn().mockReturnValue({ where })
			mockDb.select.mockReturnValueOnce({ from: jest.fn().mockReturnValue({ innerJoin }) })

			await (service as any).sendIenSigningLinkDm({
				enpUserId: "enp-1",
				recipientUserId: "client-1",
				signDocumentUrl: "https://app.test/sign",
				documentTitle: "Doc",
				role: "principal",
				projectId: "qs-1",
			})

			expect(events.emitToUser).toHaveBeenCalledWith(
				"client-1",
				"quicksign:signing-link-sent",
				expect.objectContaining({ reviewRequestId: "review-1" })
			)
		})

		it("does not link other signers to the client's upload details page", async () => {
			const { service, events } = createService()
			const limit = jest
				.fn()
				.mockResolvedValue([{ reviewRequestId: "review-1", clientUserId: "client-1" }])
			const where = jest.fn().mockReturnValue({ limit })
			const innerJoin = jest.fn().mockReturnValue({ where })
			mockDb.select.mockReturnValueOnce({ from: jest.fn().mockReturnValue({ innerJoin }) })

			await (service as any).sendIenSigningLinkDm({
				enpUserId: "enp-1",
				recipientUserId: "witness-1",
				signDocumentUrl: "https://app.test/sign",
				documentTitle: "Doc",
				role: "witness",
				projectId: "qs-1",
			})

			expect(events.emitToUser).toHaveBeenCalledWith(
				"witness-1",
				"quicksign:signing-link-sent",
				expect.objectContaining({ reviewRequestId: null })
			)
		})

		it("still notifies the recipient when the DM fails", async () => {
			const { service, events, messages } = createService()
			messages.sendDirectTextMessage.mockRejectedValueOnce(new Error("dm down"))

			await (service as any).sendIenSigningLinkDm({
				enpUserId: "enp-1",
				recipientUserId: "witness-1",
				signDocumentUrl: "https://app.test/sign",
				documentTitle: "",
				role: "witness",
			})

			expect(events.emitToUser).toHaveBeenCalledWith("witness-1", "quicksign:signing-link-sent", {
				documentTitle: "Untitled document",
				role: "witness",
				signDocumentUrl: "https://app.test/sign",
				documentIndex: null,
				documentCount: null,
				reviewRequestId: null,
			})
		})

		it("does not notify the ENP about their own signing link", async () => {
			const { service, events } = createService()

			await (service as any).sendIenSigningLinkDm({
				enpUserId: "enp-1",
				recipientUserId: "enp-1",
				signDocumentUrl: "https://app.test/sign",
				documentTitle: "Doc",
				role: "enp",
			})

			expect(events.emitToUser).not.toHaveBeenCalled()
		})
	})
})

describe("QuicksignService resolveSubOrgIds source contract", () => {
	const { readFileSync } = jest.requireActual("node:fs") as typeof import("node:fs")
	const { join } = jest.requireActual("node:path") as typeof import("node:path")
	const source = readFileSync(join(__dirname, "quicksign.service.ts"), "utf8")

	it("unions enpProfiles.subOrgId into tenant ids even when ctx.subOrgIds is set", () => {
		const resolveFn = source.slice(
			source.indexOf("private async resolveSubOrgIds"),
			source.indexOf("private async assertEnp")
		)
		expect(resolveFn).toContain("enpProfiles.subOrgId")
		expect(resolveFn).toContain("practiceId")
		expect(resolveFn).toMatch(/if \(practiceId && !fromCtx\.includes\(practiceId\)\)/)
	})

	it("blocks markPlotComplete when document_password is missing", () => {
		const method = source.slice(
			source.indexOf("async markPlotComplete("),
			source.indexOf("private formatNotarizationLabel(")
		)
		expect(method).toMatch(/documentPassword\?\.trim\(\)/)
		expect(method).toMatch(/Document open-password is missing/)
		const doconchainBranch = method.slice(method.indexOf("if (row.appointmentId"))
		expect(doconchainBranch.indexOf("documentPassword?.trim()")).toBeLessThan(
			doconchainBranch.indexOf("plotCompletedAt")
		)
	})
})
