import { ORPCError } from "@orpc/server"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { markQsignPreSignedPartiesSigned } from "@/modules/v1/quicksign/lib/complete-pre-signed-document-signing"
import { reviewFileSigningDetailsForAppointmentFile } from "@/modules/v1/quicksign/lib/review-file-signing-mode"
import { isPresenceGateOpenForUser } from "@/modules/v1/sessions/session-presence.service"

import { IenAttestationService } from "./ien-attestation.service"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		readonly code: string

		constructor(code: string, options?: { message?: string }) {
			super(options?.message ?? code)
			this.code = code
		}
	},
}))

jest.mock("@repo/contracts", () => ({
	documentSigningInputFromUnknown: (details: unknown) => {
		const parties = (details as { parties?: unknown } | null)?.parties
		return Array.isArray(parties) ? { mode: "live", parties } : null
	},
	isRequesterOnlyParty: (party: unknown) =>
		Boolean(party && (party as { requesterOnly?: unknown }).requesterOnly === true),
	meetingAttestationRoleForUser: jest.fn(),
	normalizeNotarialAttestationText: (text: string) => text,
	notarialActAttestationHeading: ({
		notarizationType,
		role,
	}: {
		notarizationType: string
		role: string
	}) => {
		const actLabels: Record<string, string> = {
			acknowledgment: "Acknowledgment",
			jurat: "Jurat",
			oath_affirmation: "Oath / affirmation",
			copy_certification: "Copy certification",
			signature_witnessing: "Signature witnessing",
		}
		const roleLabels: Record<string, string> = {
			enp: "Electronic Notary Public (ENP)",
			principal: "Principal",
			witness: "Witness",
		}
		return `${actLabels[notarizationType]} (${roleLabels[role]})`
	},
	notarialAttestationTextFor: jest.fn(
		(args: { notarizationType: string; signingMode?: string; role: string }) => {
			if (
				args.signingMode === "pre_signed" &&
				(args.notarizationType === "jurat" ||
					args.notarizationType === "signature_witnessing" ||
					args.notarizationType === "copy_certification")
			) {
				return null
			}
			return `System ${args.notarizationType} ${args.role} text`
		}
	),
	requiresNotarialAttestation: jest.fn(() => true),
	witnessAttestationApplies: jest.fn(() => true),
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		delete: jest.fn(),
	},
}))

jest.mock("@/config/env.config", () => ({
	publicAppUrl: () => "https://app.example.test",
}))

jest.mock("@/modules/v1/quicksign/lib/pre-signed-meeting-document", () => ({
	ensurePreSignedMeetingQuicksignRow: jest.fn(),
}))

jest.mock("@/modules/v1/quicksign/lib/review-file-signing-mode", () => ({
	reviewFileSigningDetailsForAppointmentFile: jest.fn().mockResolvedValue(null),
}))

jest.mock("@/modules/v1/quicksign/lib/complete-pre-signed-document-signing", () => ({
	markQsignPreSignedPartiesSigned: jest.fn(),
}))

jest.mock("@/modules/v1/sessions/session-presence.service", () => ({
	hasCapturedInPersonPresence: jest.fn(),
	isPresenceGateOpenForUser: jest.fn(),
}))

const mockDb = db as unknown as {
	select: jest.Mock
	insert: jest.Mock
	delete: jest.Mock
}

const ctx: QlegalSessionContext = {
	userId: "enp-1",
	sessionId: "session-1",
	role: "enp",
	subOrgIds: [],
	complianceAuditAccess: false,
	activeContext: "personal" as const,
	activeSubOrgId: null,
	availableContexts: { personal: true, firm: null },
}

function createService() {
	return new IenAttestationService({
		initiateMeetingSigning: jest.fn(),
	} as never)
}

type Internals = {
	assertTemplatesReadyForAppointmentDocument: jest.Mock
	resolveUserAttestationRole: jest.Mock
	loadProjectForAppointmentDocument: jest.Mock
	loadAttestationRows: jest.Mock
	resolveAttestationText: jest.Mock
	findEnpSessionAttestation: jest.Mock
	resolveDocumentAttestationSignerCount: jest.Mock
	loadAppointment: jest.Mock
	assertCanViewAppointmentAttestations: jest.Mock
	buildListResponse: jest.Mock
	loadAppointmentOptional: jest.Mock
	listPreSignedPartyAttestations: jest.Mock
	assertPreSignedPartyAttestationsComplete: jest.Mock
	assertNonNotarySignersComplete: jest.Mock
	handOffPreSignedQsignDocumentToEnp: jest.Mock
	assertRoleAllowedForUser: jest.Mock
	resolveSignerDisplayName: jest.Mock
	resolveAttestationTextPlaceholders: jest.Mock
}

const apt = {
	id: "apt-1",
	clientUserId: "client-1",
	enpUserId: "enp-1",
	kind: "quicksign",
	notarizationType: "acknowledgment",
	sessionMode: "in_person",
}

/** Document B of the session; the ENP certified on document A (project-a / file-a). */
const projectB = {
	id: "project-b",
	enpUserId: "enp-1",
	documentFileObjectId: "file-b",
	signingMode: "live",
}

const priorEnpRow = {
	id: "att-a",
	quicksignProjectId: "project-a",
	appointmentId: "apt-1",
	documentFileObjectId: "file-a",
	role: "enp",
	userId: "enp-1",
	signerEmail: "enp@example.test",
	signerName: "Atty. Elena Reyes",
	acknowledgmentText: "I certify that Juan Dela Cruz appeared before me; ID: passport.",
	confirmedAt: new Date("2026-11-18T01:00:00.000Z"),
	createdAt: new Date("2026-11-18T01:00:00.000Z"),
}

function setup(opts: {
	role: "enp" | "principal" | "witness"
	rowsForDocument?: unknown[]
	sessionRow?: unknown
	resolvedText?: string | Error
	signerCount?: "individual" | "multiple"
}) {
	const service = createService()
	const internals = service as unknown as Internals
	jest
		.spyOn(internals, "assertTemplatesReadyForAppointmentDocument" as never)
		.mockResolvedValue(undefined as never)
	jest.spyOn(internals, "resolveUserAttestationRole" as never).mockResolvedValue(opts.role as never)
	jest
		.spyOn(internals, "loadProjectForAppointmentDocument" as never)
		.mockResolvedValue(projectB as never)
	jest
		.spyOn(internals, "loadAttestationRows" as never)
		.mockResolvedValue((opts.rowsForDocument ?? []) as never)
	const find = jest
		.spyOn(internals, "findEnpSessionAttestation" as never)
		.mockResolvedValue((opts.sessionRow ?? null) as never)
	const countSigners = jest
		.spyOn(internals, "resolveDocumentAttestationSignerCount" as never)
		.mockResolvedValue((opts.signerCount ?? "individual") as never)
	const resolveText = jest.spyOn(internals, "resolveAttestationText" as never)
	if (opts.resolvedText instanceof Error) resolveText.mockRejectedValue(opts.resolvedText as never)
	else
		resolveText.mockResolvedValue(
			(opts.resolvedText ?? "I certify that Maria Santos appeared before me.") as never
		)
	const onConflictDoNothing = jest.fn().mockResolvedValue(undefined)
	const values = jest.fn().mockReturnValue({ onConflictDoNothing })
	mockDb.insert.mockReturnValue({ values })
	return { service, find, values, onConflictDoNothing, resolveText, countSigners }
}

function assertSign(service: IenAttestationService, signerUserId: string) {
	return service.assertUserAttestationBeforeMeetingSign({
		apt: apt as never,
		documentFileId: "file-b",
		signerUserId,
	})
}

describe("IEN ENP notarial certification: once per session", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.insert.mockReset()
	})

	it("lets the ENP sign document B on the certification recorded on document A, carrying it onto B", async () => {
		const { service, find, values, onConflictDoNothing } = setup({
			role: "enp",
			sessionRow: priorEnpRow,
		})

		await expect(assertSign(service, "enp-1")).resolves.toBeUndefined()

		expect(find).toHaveBeenCalledWith("apt-1", "enp-1")
		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				quicksignProjectId: "project-b",
				appointmentId: "apt-1",
				documentFileObjectId: "file-b",
				role: "enp",
				userId: "enp-1",
				signerEmail: "enp@example.test",
				// Resolved for document B (its principal), not copied from A.
				acknowledgmentText: "I certify that Maria Santos appeared before me.",
				// When the ENP actually acknowledged.
				confirmedAt: priorEnpRow.confirmedAt,
			})
		)
		expect(onConflictDoNothing).toHaveBeenCalled()
	})

	it("keeps the ENP's confirmed text when this document's statement still has hand-filled blanks", async () => {
		const { service, values } = setup({
			role: "enp",
			sessionRow: priorEnpRow,
			resolvedText: "I certify that {{PRINCIPAL_NAME}} appeared before me.",
		})
		await expect(assertSign(service, "enp-1")).resolves.toBeUndefined()
		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({ acknowledgmentText: priorEnpRow.acknowledgmentText })
		)
	})

	it("keeps the ENP's confirmed text when no template resolves for this document", async () => {
		const { service, values } = setup({
			role: "enp",
			sessionRow: priorEnpRow,
			resolvedText: new Error("No attestation template is configured for role enp"),
		})
		await expect(assertSign(service, "enp-1")).resolves.toBeUndefined()
		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({ acknowledgmentText: priorEnpRow.acknowledgmentText })
		)
	})

	it("still refuses the ENP when they have not certified anything this session", async () => {
		const { service, values } = setup({ role: "enp", sessionRow: null })
		await expect(assertSign(service, "enp-1")).rejects.toThrow(
			"Acknowledge the notarial certification before signing this document"
		)
		expect(values).not.toHaveBeenCalled()
	})

	it("does not look further when the ENP already certified this document", async () => {
		const { service, find, values } = setup({
			role: "enp",
			rowsForDocument: [{ userId: "enp-1", role: "enp" }],
		})
		await expect(assertSign(service, "enp-1")).resolves.toBeUndefined()
		expect(find).not.toHaveBeenCalled()
		expect(values).not.toHaveBeenCalled()
	})

	it.each(["principal", "witness"] as const)(
		"keeps the per-document rule for the %s",
		async role => {
			const { service, find, values } = setup({ role, sessionRow: priorEnpRow })
			await expect(assertSign(service, "client-1")).rejects.toThrow(
				"Acknowledge the notarial certification before signing this document"
			)
			expect(find).not.toHaveBeenCalled()
			expect(values).not.toHaveBeenCalled()
		}
	)

	it("reports viewerEnpSessionAttested to the assigned ENP only", async () => {
		const service = createService()
		const internals = service as unknown as Internals
		jest.spyOn(internals, "loadAppointment" as never).mockResolvedValue(apt as never)
		jest
			.spyOn(internals, "assertCanViewAppointmentAttestations" as never)
			.mockResolvedValue(undefined as never)
		jest
			.spyOn(internals, "loadProjectForAppointmentDocument" as never)
			.mockResolvedValue(projectB as never)
		jest.spyOn(internals, "loadAttestationRows" as never).mockResolvedValue([] as never)
		jest
			.spyOn(internals, "buildListResponse" as never)
			.mockImplementation((async () => ({ attestations: [] })) as never)
		const find = jest
			.spyOn(internals, "findEnpSessionAttestation" as never)
			.mockResolvedValue(priorEnpRow as never)

		const forEnp = await service.listForAppointmentDocument(ctx, "apt-1", "file-b")
		expect(forEnp.viewerEnpSessionAttested).toBe(true)

		const clientCtx = { ...ctx, userId: "client-1", role: "client" } as QlegalSessionContext
		const forClient = await service.listForAppointmentDocument(clientCtx, "apt-1", "file-b")
		expect(forClient.viewerEnpSessionAttested).toBeUndefined()
		expect(find).toHaveBeenCalledTimes(1)
	})

	it.each(["individual", "multiple"] as const)(
		"re-resolves the carried text with document B's own signer count (%s)",
		async signerCount => {
			const { service, values, resolveText, countSigners } = setup({
				role: "enp",
				sessionRow: priorEnpRow,
				signerCount,
				resolvedText: `${signerCount} certificate text for document B`,
			})
			await expect(assertSign(service, "enp-1")).resolves.toBeUndefined()
			expect(countSigners).toHaveBeenCalledWith("apt-1", "file-b", "project-b")
			expect(resolveText).toHaveBeenCalledWith(
				expect.objectContaining({ role: "enp", documentFileId: "file-b", signerCount })
			)
			expect(values).toHaveBeenCalledWith(
				expect.objectContaining({
					acknowledgmentText: `${signerCount} certificate text for document B`,
				})
			)
		}
	)

	describe("resolveDocumentAttestationSignerCount", () => {
		function mockSelectRows(rows: unknown[]) {
			const where = jest.fn().mockResolvedValue(rows)
			const from = jest.fn().mockReturnValue({ where })
			mockDb.select.mockReturnValueOnce({ from })
		}

		it("counts distinct principals on the document's signature requests", async () => {
			mockSelectRows([{ signerUserId: "p-1" }, { signerUserId: "p-1" }])
			await expect(
				createService().resolveDocumentAttestationSignerCount("apt-1", "file-b", "project-b")
			).resolves.toBe("individual")
			mockSelectRows([{ signerUserId: "p-1" }, { signerUserId: "p-2" }])
			await expect(
				createService().resolveDocumentAttestationSignerCount("apt-1", "file-b", "project-b")
			).resolves.toBe("multiple")
		})

		it("falls back to the project's principal slots (witnesses and notary excluded)", async () => {
			mockSelectRows([])
			mockSelectRows([{ role: "principal" }, { role: "witness" }, { role: "notary" }])
			await expect(
				createService().resolveDocumentAttestationSignerCount("apt-1", "file-b", "project-b")
			).resolves.toBe("individual")
			mockSelectRows([])
			mockSelectRows([{ role: "principal" }, { role: "principal" }, { role: "notary" }])
			await expect(
				createService().resolveDocumentAttestationSignerCount("apt-1", "file-b", "project-b")
			).resolves.toBe("multiple")
		})
	})

	it("findEnpSessionAttestation reads the newest ENP row for the appointment", async () => {
		const limit = jest.fn().mockResolvedValue([priorEnpRow])
		const orderBy = jest.fn().mockReturnValue({ limit })
		const where = jest.fn().mockReturnValue({ orderBy })
		const from = jest.fn().mockReturnValue({ where })
		mockDb.select.mockReturnValueOnce({ from })

		await expect(createService().findEnpSessionAttestation("apt-1", "enp-1")).resolves.toEqual(
			priorEnpRow
		)
		expect(limit).toHaveBeenCalledWith(1)
	})
})

/** Session G: a pre-signed QSign document, sealed on its QuickSign copy. */
const projectG = {
	id: "project-g",
	appointmentId: "apt-1",
	enpUserId: "enp-1",
	documentFileObjectId: "file-g",
	signingMode: "pre_signed",
	signingProvider: "qsign",
	status: "pending_signatures",
	enpSigningInviteSentAt: null,
}

const principalRowG = { userId: "client-1", role: "principal", quicksignProjectId: "project-g" }

function mockProjectLookup(row: unknown) {
	const limit = jest.fn().mockResolvedValue(row ? [row] : [])
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
}

describe("pre-signed documents: the ENP certification before the seal on the QuickSign copy", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.insert.mockReset()
		mockDb.select.mockReset()
	})

	function setupPreSigned(opts: { sessionRow?: unknown; enpRowOnDocument?: boolean }) {
		const service = createService()
		const internals = service as unknown as Internals
		mockProjectLookup({
			appointmentId: projectG.appointmentId,
			documentFileObjectId: projectG.documentFileObjectId,
			enpUserId: projectG.enpUserId,
		})
		jest.spyOn(internals, "loadAppointmentOptional" as never).mockResolvedValue(apt as never)
		jest
			.spyOn(internals, "assertTemplatesReadyForAppointmentDocument" as never)
			.mockResolvedValue(undefined as never)
		jest.spyOn(internals, "resolveUserAttestationRole" as never).mockResolvedValue("enp" as never)
		jest
			.spyOn(internals, "loadProjectForAppointmentDocument" as never)
			.mockResolvedValue(projectG as never)
		jest
			.spyOn(internals, "loadAttestationRows" as never)
			.mockResolvedValue(
				(opts.enpRowOnDocument
					? [principalRowG, { userId: "enp-1", role: "enp" }]
					: [principalRowG]) as never
			)
		jest
			.spyOn(internals, "assertPreSignedPartyAttestationsComplete" as never)
			.mockResolvedValue(undefined as never)
		jest
			.spyOn(internals, "listPreSignedPartyAttestations" as never)
			.mockResolvedValue([
				{ userId: "client-1", role: "principal", name: "Juan", attested: true },
			] as never)
		jest
			.spyOn(internals, "assertNonNotarySignersComplete" as never)
			.mockResolvedValue(undefined as never)
		const find = jest
			.spyOn(internals, "findEnpSessionAttestation" as never)
			.mockResolvedValue((opts.sessionRow ?? null) as never)
		jest
			.spyOn(internals, "resolveDocumentAttestationSignerCount" as never)
			.mockResolvedValue("individual" as never)
		jest
			.spyOn(internals, "resolveAttestationText" as never)
			.mockResolvedValue("I certify that Juan Dela Cruz appeared before me." as never)
		const onConflictDoNothing = jest.fn().mockResolvedValue(undefined)
		const values = jest.fn().mockReturnValue({ onConflictDoNothing })
		mockDb.insert.mockReturnValue({ values })
		return { service, find, values }
	}

	it("refuses to seal a pre-signed document when the ENP has no certification this session (session G)", async () => {
		const { service, find, values } = setupPreSigned({ sessionRow: null })
		await expect(
			service.assertEnpAttestationBeforeQuicksignSign({
				quicksignProjectId: "project-g",
				signerUserId: "enp-1",
			})
		).rejects.toThrow("Acknowledge the notarial certification before signing this document")
		expect(find).toHaveBeenCalledWith("apt-1", "enp-1")
		expect(values).not.toHaveBeenCalled()
	})

	it("carries the ENP's certification from another document of the same session onto the pre-signed document", async () => {
		const { service, values } = setupPreSigned({ sessionRow: priorEnpRow })
		await expect(
			service.assertEnpAttestationBeforeQuicksignSign({
				quicksignProjectId: "project-g",
				signerUserId: "enp-1",
			})
		).resolves.toBeUndefined()
		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				quicksignProjectId: "project-g",
				appointmentId: "apt-1",
				documentFileObjectId: "file-g",
				role: "enp",
				userId: "enp-1",
				confirmedAt: priorEnpRow.confirmedAt,
			})
		)
	})

	it("accepts the ENP's certification recorded on the pre-signed document itself", async () => {
		const { service, find, values } = setupPreSigned({ enpRowOnDocument: true })
		await expect(
			service.assertEnpAttestationBeforeQuicksignSign({
				quicksignProjectId: "project-g",
				signerUserId: "enp-1",
			})
		).resolves.toBeUndefined()
		expect(find).not.toHaveBeenCalled()
		expect(values).not.toHaveBeenCalled()
	})

	it("leaves other signers and projects with no IEN appointment to the project's own rules", async () => {
		const service = createService()
		const internals = service as unknown as Internals
		const gate = jest.spyOn(service, "assertUserAttestationBeforeMeetingSign")
		const loadApt = jest.spyOn(internals, "loadAppointmentOptional" as never)

		mockProjectLookup({
			appointmentId: "apt-1",
			documentFileObjectId: "file-g",
			enpUserId: "enp-1",
		})
		await service.assertEnpAttestationBeforeQuicksignSign({
			quicksignProjectId: "project-g",
			signerUserId: "client-1",
		})
		mockProjectLookup({ appointmentId: null, documentFileObjectId: "file-g", enpUserId: "enp-1" })
		await service.assertEnpAttestationBeforeQuicksignSign({
			quicksignProjectId: "project-g",
			signerUserId: "enp-1",
		})
		mockProjectLookup({
			appointmentId: "apt-ren",
			documentFileObjectId: "file-g",
			enpUserId: "enp-1",
		})
		loadApt.mockResolvedValueOnce({ ...apt, id: "apt-ren", kind: "standard" } as never)
		await service.assertEnpAttestationBeforeQuicksignSign({
			quicksignProjectId: "project-g",
			signerUserId: "enp-1",
		})
		expect(gate).not.toHaveBeenCalled()
	})
})

describe("pre-signed QSign: hand-off to the ENP once every party attested", () => {
	const afterPreSignedPartiesAttested = jest.fn()
	const markParties = markQsignPreSignedPartiesSigned as jest.Mock

	beforeEach(() => {
		jest.clearAllMocks()
		afterPreSignedPartiesAttested.mockResolvedValue(undefined)
	})

	function serviceWithParties(parties: { attested: boolean }[]) {
		const service = new IenAttestationService({ afterPreSignedPartiesAttested } as never)
		const internals = service as unknown as Internals
		jest
			.spyOn(internals, "listPreSignedPartyAttestations" as never)
			.mockResolvedValue(
				parties.map((p, i) => ({ userId: `p-${i}`, role: "principal", name: "P", ...p })) as never
			)
		return service
	}

	it("stamps the parties signed and gives the ENP their turn (email + refresh)", async () => {
		markParties.mockResolvedValue(1)
		const service = serviceWithParties([{ attested: true }])
		await expect(
			service.handOffPreSignedQsignDocumentToEnp(apt as never, "file-g", projectG as never, [])
		).resolves.toBe(true)
		expect(markParties).toHaveBeenCalledWith({
			projectId: "project-g",
			appointmentId: "apt-1",
			documentFileId: "file-g",
		})
		expect(afterPreSignedPartiesAttested).toHaveBeenCalledWith({
			appointmentId: "apt-1",
			documentFileObjectId: "file-g",
			quicksignProjectId: "project-g",
			signingUpdated: true,
		})
	})

	it("refreshes the ENP's open page on the last attestation even when rows were already signed", async () => {
		markParties.mockResolvedValue(0)
		const service = serviceWithParties([{ attested: true }, { attested: true }])
		await expect(
			service.handOffPreSignedQsignDocumentToEnp(
				apt as never,
				"file-g",
				{ ...projectG, enpSigningInviteSentAt: null } as never,
				[]
			)
		).resolves.toBe(true)
		expect(afterPreSignedPartiesAttested).toHaveBeenCalledWith(
			expect.objectContaining({ signingUpdated: true })
		)
	})

	it("waits while a presigned principal has not attested yet", async () => {
		const service = serviceWithParties([{ attested: true }, { attested: false }])
		await expect(
			service.handOffPreSignedQsignDocumentToEnp(apt as never, "file-g", projectG as never, [])
		).resolves.toBe(false)
		expect(afterPreSignedPartiesAttested).not.toHaveBeenCalled()
	})

	it("hands a Certified True Copy (no parties) straight to the ENP (RON-129)", async () => {
		markParties.mockResolvedValue(0)
		const service = serviceWithParties([])
		jest
			.spyOn(service as unknown as Internals, "isCtcDocument" as never)
			.mockResolvedValue(true as never)
		await expect(
			service.handOffPreSignedQsignDocumentToEnp(apt as never, "file-g", projectG as never, [])
		).resolves.toBe(true)
		expect(afterPreSignedPartiesAttested).toHaveBeenCalled()
	})

	it("does not hand off a non-CTC document with no parties", async () => {
		const service = serviceWithParties([])
		jest
			.spyOn(service as unknown as Internals, "isCtcDocument" as never)
			.mockResolvedValue(false as never)
		await expect(
			service.handOffPreSignedQsignDocumentToEnp(apt as never, "file-g", projectG as never, [])
		).resolves.toBe(false)
		expect(afterPreSignedPartiesAttested).not.toHaveBeenCalled()
	})

	it("waits while a party has not attested", async () => {
		const service = serviceWithParties([{ attested: true }, { attested: false }])
		await expect(
			service.handOffPreSignedQsignDocumentToEnp(apt as never, "file-g", projectG as never, [])
		).resolves.toBe(false)
		expect(markParties).not.toHaveBeenCalled()
		expect(afterPreSignedPartiesAttested).not.toHaveBeenCalled()
	})

	it.each([
		["DocOnChain", { signingProvider: "doconchain" }],
		["live", { signingMode: "live" }],
		["sealed", { status: "completed" }],
	])("leaves %s documents alone", async (_label, patch) => {
		const service = serviceWithParties([{ attested: true }])
		await expect(
			service.handOffPreSignedQsignDocumentToEnp(
				apt as never,
				"file-g",
				{ ...projectG, ...patch } as never,
				[]
			)
		).resolves.toBe(false)
		expect(markParties).not.toHaveBeenCalled()
		expect(afterPreSignedPartiesAttested).not.toHaveBeenCalled()
	})

	it("does nothing more once the parties are stamped and the ENP was invited", async () => {
		markParties.mockResolvedValue(0)
		const service = serviceWithParties([{ attested: true }])
		await expect(
			service.handOffPreSignedQsignDocumentToEnp(
				apt as never,
				"file-g",
				{ ...projectG, enpSigningInviteSentAt: new Date() } as never,
				[]
			)
		).resolves.toBe(false)
		expect(afterPreSignedPartiesAttested).not.toHaveBeenCalled()
	})

	it("never fails the attestation when the hand-off fails", async () => {
		markParties.mockRejectedValue(new Error("db down"))
		const service = serviceWithParties([{ attested: true }])
		await expect(
			service.handOffPreSignedQsignDocumentToEnp(apt as never, "file-g", projectG as never, [])
		).resolves.toBe(false)
	})

	it("runs after a party records their attestation (lobby flow)", async () => {
		const service = new IenAttestationService({ afterPreSignedPartiesAttested } as never)
		const internals = service as unknown as Internals
		jest.spyOn(internals, "loadAppointment" as never).mockResolvedValue(apt as never)
		jest
			.spyOn(internals, "loadProjectForAppointmentDocument" as never)
			.mockResolvedValue(projectG as never)
		jest.spyOn(internals, "assertRoleAllowedForUser" as never).mockResolvedValue(undefined as never)
		jest.spyOn(internals, "resolveSignerDisplayName" as never).mockResolvedValue("Juan" as never)
		jest.spyOn(internals, "resolveAttestationText" as never).mockResolvedValue("text" as never)
		jest
			.spyOn(internals, "loadAttestationRows" as never)
			.mockResolvedValue([principalRowG] as never)
		jest
			.spyOn(internals, "buildListResponse" as never)
			.mockResolvedValue({ attestations: [] } as never)
		const handOff = jest
			.spyOn(internals, "handOffPreSignedQsignDocumentToEnp" as never)
			.mockResolvedValue(true as never)
		;(isPresenceGateOpenForUser as jest.Mock).mockResolvedValue(true)
		const limit = jest.fn().mockResolvedValue([{ email: "client@example.test" }])
		const where = jest.fn().mockReturnValue({ limit })
		mockDb.select.mockReturnValueOnce({ from: jest.fn().mockReturnValue({ where }) })
		const onConflictDoUpdate = jest.fn().mockResolvedValue(undefined)
		mockDb.insert.mockReturnValue({ values: jest.fn().mockReturnValue({ onConflictDoUpdate }) })

		const clientCtx = { ...ctx, userId: "client-1", role: "client" } as QlegalSessionContext
		await service.recordAppointmentAttestation(clientCtx, "apt-1", "file-g", "principal")
		expect(onConflictDoUpdate).toHaveBeenCalled()
		expect(handOff).toHaveBeenCalledWith(apt, "file-g", projectG, [principalRowG])
	})
})

describe("ENP resolveAttestationText ignores a wrong individual signerCount", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.select.mockReset()
	})

	it("loads the multiple template and names every principal when the document has several", async () => {
		const service = createService()
		const internals = service as unknown as Internals & {
			resolveAttestationText: (args: unknown) => Promise<string>
			systemDefaultText: jest.Mock
		}
		jest
			.spyOn(internals, "resolveDocumentAttestationSignerCount" as never)
			.mockResolvedValue("multiple" as never)
		jest
			.spyOn(internals, "resolveAttestationTextPlaceholders" as never)
			.mockImplementation((async (content: string) => content) as never)
		const systemDefault = jest
			.spyOn(internals, "systemDefaultText" as never)
			.mockReturnValue("personally appeared {{PRINCIPAL_NAME}}, who" as never)

		// Custom template lookup returns nothing so the system default is used.
		const limit = jest.fn().mockResolvedValue([])
		mockDb.select.mockReturnValueOnce({
			from: jest.fn().mockReturnValue({ where: jest.fn().mockReturnValue({ limit }) }),
		})

		await expect(
			internals.resolveAttestationText({
				enpUserId: "enp-1",
				notarizationType: "acknowledgment",
				sessionMode: "remote",
				role: "enp",
				signingMode: "pre_signed",
				appointmentId: "apt-1",
				documentFileId: "file-1",
				signerUserId: "enp-1",
				// Lobby / client still sends the old default.
				signerCount: "individual",
			})
		).resolves.toBe("personally appeared {{PRINCIPAL_NAME}}, who")

		expect(systemDefault).toHaveBeenCalledWith(
			expect.objectContaining({ role: "enp", signerCount: "multiple" })
		)
	})
})

describe("{{PRINCIPAL_NAME}} in the ENP's certification", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.select.mockReset()
	})

	const names: Record<string, string> = {
		"client-1": "QA ClientOne",
		"client-2": "QA ClientTwo",
		"client-3": "QA ClientThree",
		"enp-1": "Atty. Elena Reyes",
	}

	function arrange(principalRequests: string[]) {
		const service = createService()
		const internals = service as unknown as Internals
		jest
			.spyOn(internals, "resolveSignerDisplayName" as never)
			.mockImplementation((async (userId: string) => names[userId] ?? userId) as never)
		// The principal's ID type (clientProfiles), then the document's principal requests.
		const limit = jest.fn().mockResolvedValue([{ governmentIdType: "passport" }])
		mockDb.select.mockReturnValueOnce({
			from: jest.fn().mockReturnValue({ where: jest.fn().mockReturnValue({ limit }) }),
		})
		const orderBy = jest
			.fn()
			.mockResolvedValue(principalRequests.map(signerUserId => ({ signerUserId })))
		mockDb.select.mockReturnValueOnce({
			from: jest.fn().mockReturnValue({ where: jest.fn().mockReturnValue({ orderBy }) }),
		})
		return (args: { role: string; signerCount: string }) =>
			(
				internals.resolveAttestationTextPlaceholders as unknown as (
					content: string,
					args: unknown
				) => Promise<string>
			).call(service, "personally appeared {{PRINCIPAL_NAME}}, who", {
				enpUserId: "enp-1",
				appointmentId: "apt-1",
				documentFileId: "file-1",
				signerUserId: "enp-1",
				principalUserId: "client-1",
				...args,
			})
	}

	it.each([
		[["client-1", "client-2"], "QA ClientOne and QA ClientTwo"],
		[
			["client-1", "client-2", "client-3", "client-2"],
			"QA ClientOne, QA ClientTwo and QA ClientThree",
		],
	])("a 'multiple' certification names every principal (%j)", async (requests, expected) => {
		const resolve = arrange(requests)
		await expect(resolve({ role: "enp", signerCount: "multiple" })).resolves.toBe(
			`personally appeared ${expected}, who`
		)
	})

	it("keeps the one principal for 'individual' (no extra lookup)", async () => {
		const resolve = arrange(["client-1", "client-2"])
		await expect(resolve({ role: "enp", signerCount: "individual" })).resolves.toBe(
			"personally appeared QA ClientOne, who"
		)
		expect(mockDb.select).toHaveBeenCalledTimes(1)
	})

	it("falls back to the one principal when the document lists fewer than two", async () => {
		const resolve = arrange(["client-1"])
		await expect(resolve({ role: "enp", signerCount: "multiple" })).resolves.toBe(
			"personally appeared QA ClientOne, who"
		)
	})

	it("leaves a party's own statement alone", async () => {
		const resolve = arrange(["client-1", "client-2"])
		await expect(resolve({ role: "principal", signerCount: "multiple" })).resolves.toBe(
			"personally appeared QA ClientOne, who"
		)
	})
})

describe("requester-only staff who booked a pre-signed document", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.select.mockReset()
	})

	const staffApt = {
		...apt,
		clientUserId: "staff-1",
	}
	const requesterOnlyDetails = {
		parties: [
			{ partyIndex: 0, name: "Staff Member", requesterOnly: true },
			{ partyIndex: 1, name: "Real Principal" },
		],
	}
	const selfBookedDetails = {
		parties: [{ partyIndex: 0, name: "Client One" }],
	}

	function mockAssignedRows(
		rows: { signerUserId: string; status: string; signingOrder: number }[]
	) {
		const orderBy = jest
			.fn()
			.mockResolvedValue(rows.map(row => ({ ...row, signerRole: "principal" })))
		mockDb.select.mockReturnValueOnce({
			from: jest.fn().mockReturnValue({ where: jest.fn().mockReturnValue({ orderBy }) }),
		})
	}

	function arrangeList(details: unknown) {
		const service = createService()
		const internals = service as unknown as Internals & {
			isCtcDocument: jest.Mock
			filterPreSignedPartiesByRoleNeed: jest.Mock
		}
		jest.spyOn(internals, "isCtcDocument" as never).mockResolvedValue(false as never)
		const filter = jest
			.spyOn(internals, "filterPreSignedPartiesByRoleNeed" as never)
			.mockImplementation(
				(async (_apt: unknown, _doc: string, parties: unknown[]) => parties) as never
			)
		jest
			.spyOn(internals, "resolveSignerDisplayName" as never)
			.mockImplementation((async (userId: string) => `name:${userId}`) as never)
		;(reviewFileSigningDetailsForAppointmentFile as jest.Mock).mockResolvedValue(details)
		return { service, filter }
	}

	it("skips the booking-client fallback when the booker is requester-only", async () => {
		mockAssignedRows([{ signerUserId: "principal-1", status: "pending", signingOrder: 1 }])
		const { service } = arrangeList(requesterOnlyDetails)
		const result = await service.listPreSignedPartyAttestations(staffApt as never, "file-1", [])
		expect(result.map(p => p.userId)).toEqual(["principal-1"])
	})

	it("drops an unsigned principal row seeded for the staff booker", async () => {
		mockAssignedRows([
			{ signerUserId: "staff-1", status: "pending", signingOrder: 1 },
			{ signerUserId: "principal-1", status: "pending", signingOrder: 2 },
		])
		const { service } = arrangeList(requesterOnlyDetails)
		const result = await service.listPreSignedPartyAttestations(staffApt as never, "file-1", [])
		expect(result.map(p => p.userId)).toEqual(["principal-1"])
	})

	it("adds no extra party and waits on no one when the document has no other principal row", async () => {
		mockAssignedRows([])
		const { service } = arrangeList(requesterOnlyDetails)
		await expect(
			service.listPreSignedPartyAttestations(staffApt as never, "file-1", [])
		).resolves.toEqual([])
	})

	it("keeps the booking client as a pending principal when they booked for themselves", async () => {
		mockAssignedRows([])
		const { service } = arrangeList(selfBookedDetails)
		const result = await service.listPreSignedPartyAttestations(apt as never, "file-1", [])
		expect(result).toEqual([
			{ userId: "client-1", role: "principal", name: "name:client-1", attested: false },
		])
	})

	it("names the document's real principal in {{PRINCIPAL_NAME}}, not the staff booker", async () => {
		const service = createService()
		const principalOf = (
			service as unknown as {
				attestationPrincipalUserId: (apt: unknown, documentFileId: string) => Promise<string>
			}
		).attestationPrincipalUserId.bind(service)
		;(reviewFileSigningDetailsForAppointmentFile as jest.Mock).mockResolvedValue(
			requesterOnlyDetails
		)
		const orderBy = jest
			.fn()
			.mockResolvedValue([{ signerUserId: "staff-1" }, { signerUserId: "principal-1" }])
		mockDb.select.mockReturnValueOnce({
			from: jest.fn().mockReturnValue({ where: jest.fn().mockReturnValue({ orderBy }) }),
		})
		await expect(principalOf(staffApt, "file-1")).resolves.toBe("principal-1")
		;(reviewFileSigningDetailsForAppointmentFile as jest.Mock).mockResolvedValue(selfBookedDetails)
		await expect(principalOf(apt, "file-1")).resolves.toBe("client-1")
	})
})
