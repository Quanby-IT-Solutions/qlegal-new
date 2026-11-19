import { ORPCError } from "@orpc/server"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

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
	meetingAttestationRoleForUser: jest.fn(),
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
