import { ORPCError } from "@orpc/server"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { resolveGuestInviteIntendedRoleForAppointment } from "@/modules/v1/sessions/lib/guest-invite-intended-role"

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

jest.mock("@/modules/v1/sessions/lib/guest-invite-intended-role", () => ({
	resolveGuestInviteIntendedRoleForAppointment: jest.fn().mockResolvedValue(null),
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

function selectRows(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const orderBy = jest.fn().mockResolvedValue(rows)
	const whereResult = Object.assign([...rows], { limit, orderBy })
	const where = jest.fn().mockReturnValue(whereResult)
	const from = jest.fn().mockReturnValue({ where, orderBy })
	mockDb.select.mockReturnValueOnce({ from })
	return { from, where, limit, orderBy }
}

describe("IenAttestationService attestation templates", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("upserts ENP template content scoped by the attestation key", async () => {
		const now = new Date("2026-08-24T00:00:00.000Z")
		const returning = jest.fn().mockResolvedValue([
			{
				id: "template-1",
				enpUserId: "enp-1",
				notarizationType: "jurat",
				sessionMode: "remote",
				signingMode: "live",
				role: "principal",
				content: "Custom jurat text",
				createdAt: now,
				updatedAt: now,
			},
		])
		const onConflictDoUpdate = jest.fn().mockReturnValue({ returning })
		const values = jest.fn().mockReturnValue({ onConflictDoUpdate })
		mockDb.insert.mockReturnValueOnce({ values })

		const result = await createService().upsertTemplate(ctx, {
			notarizationType: "jurat",
			sessionMode: "remote",
			signingMode: "live",
			role: "principal",
			signerCount: "individual",
			principalCapacity: "individual",
			content: "  Custom jurat text  ",
		})

		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				enpUserId: "enp-1",
				notarizationType: "jurat",
				sessionMode: "remote",
				signingMode: "live",
				role: "principal",
				content: "Custom jurat text",
			})
		)
		expect(result).toMatchObject({
			id: "template-1",
			content: "Custom jurat text",
			customized: true,
		})
	})

	it("resolves readiness as ready when an ENP custom template covers a missing system default", async () => {
		selectRows([
			{
				id: "template-1",
				enpUserId: "enp-1",
				notarizationType: "jurat",
				sessionMode: "in_person",
				signingMode: "pre_signed",
				role: "principal",
				signerCount: "individual",
				principalCapacity: "individual",
				content: "Custom pre-signed jurat text",
				createdAt: new Date("2026-08-24T00:00:00.000Z"),
				updatedAt: new Date("2026-08-24T00:00:00.000Z"),
			},
		])

		const result = await createService().resolveTemplateReadiness(ctx, {
			selected: [
				{
					notarizationType: "jurat",
					sessionMode: "in_person",
					signingMode: "pre_signed",
					role: "principal",
					signerCount: "individual",
					principalCapacity: "individual",
				},
			],
		})

		expect(result).toEqual({ ready: true, missing: [] })
	})

	it("reports missing readiness when neither custom nor system text exists", async () => {
		selectRows([])

		const result = await createService().resolveTemplateReadiness(ctx, {
			selected: [
				{
					notarizationType: "signature_witnessing",
					sessionMode: "remote",
					signingMode: "pre_signed",
					role: "principal",
					signerCount: "individual",
					principalCapacity: "individual",
				},
			],
		})

		expect(result).toEqual({
			ready: false,
			missing: [
				{
					notarizationType: "signature_witnessing",
					sessionMode: "remote",
					signingMode: "pre_signed",
					role: "principal",
					signerCount: "individual",
					principalCapacity: "individual",
					label: "Signature witnessing (Principal)",
				},
			],
		})
	})

	it("throws a hard error when recording would snapshot an unresolved template", async () => {
		const appointment = {
			id: "apt-1",
			clientUserId: "client-1",
			enpUserId: "enp-1",
			kind: "standard",
			notarizationType: "jurat",
			sessionMode: "in_person",
		}
		// assertTemplatesReady loads appointment, then resolveTemplateReadiness loads it again.
		selectRows([appointment])
		selectRows([appointment])
		selectRows([
			{
				id: "project-1",
				enpUserId: "enp-1",
				documentFileObjectId: "file-1",
				signingMode: "pre_signed",
			},
		])
		selectRows([])
		selectRows([]) // principal signature requests (signer count)
		selectRows([]) // principal slots (signer count fallback)
		selectRows([])

		await expect(
			createService().assertTemplatesReadyForAppointmentDocument(ctx, "apt-1", "file-1")
		).rejects.toThrow(ORPCError)
	})

	it("checks ENP templates when the caller is the principal (IEN sign URL)", async () => {
		const principalCtx: QlegalSessionContext = {
			userId: "client-1",
			sessionId: "session-client",
			role: "client",
			subOrgIds: [],
			complianceAuditAccess: false,
			activeContext: "personal" as const,
			activeSubOrgId: null,
			availableContexts: { personal: true, firm: null },
		}
		const appointment = {
			id: "apt-1",
			clientUserId: "client-1",
			enpUserId: "enp-1",
			kind: "quicksign",
			notarizationType: "acknowledgment",
			sessionMode: "in_person",
		}
		selectRows([appointment])
		selectRows([appointment])
		selectRows([
			{
				id: "project-1",
				enpUserId: "enp-1",
				documentFileObjectId: "file-1",
				signingMode: "live",
			},
		])
		selectRows([]) // quicksignSigners
		selectRows([]) // principal signature requests (signer count)
		selectRows([]) // principal slots (signer count fallback)
		selectRows([]) // ENP custom templates (system defaults cover acknowledgment)

		await expect(
			createService().assertTemplatesReadyForAppointmentDocument(principalCtx, "apt-1", "file-1")
		).resolves.toBeUndefined()
	})

	it("allows a document-assigned principal to record principal attestation", async () => {
		const service = createService() as unknown as {
			resolveUserAttestationRole(
				apt: {
					id: string
					enpUserId: string
					clientUserId: string
				},
				documentFileId: string,
				userId: string
			): Promise<string | null>
		}
		selectRows([{ signerRole: "principal" }])

		await expect(
			service.resolveUserAttestationRole(
				{
					id: "apt-1",
					enpUserId: "enp-1",
					clientUserId: "client-1",
				},
				"file-1",
				"assigned-principal-1"
			)
		).resolves.toBe("principal")
	})

	it("allows a QuickSign email-matched principal to record principal attestation", async () => {
		const service = createService() as unknown as {
			resolveUserAttestationRole(
				apt: {
					id: string
					enpUserId: string
					clientUserId: string
				},
				documentFileId: string,
				userId: string
			): Promise<string | null>
		}
		selectRows([])
		selectRows([{ email: "principal@example.test" }])
		selectRows([{ id: "project-1", appointmentId: "apt-1", enpUserId: "enp-1" }])
		selectRows([{ email: " Principal@Example.Test ", role: "principal" }])

		await expect(
			service.resolveUserAttestationRole(
				{
					id: "apt-1",
					enpUserId: "enp-1",
					clientUserId: "client-1",
				},
				"file-1",
				"assigned-principal-1"
			)
		).resolves.toBe("principal")
	})

	it("allows a guest-invite principal to record attestation before MSR exists", async () => {
		const service = createService() as unknown as {
			resolveUserAttestationRole(
				apt: {
					id: string
					enpUserId: string
					clientUserId: string
				},
				documentFileId: string,
				userId: string
			): Promise<string | null>
		}
		;(resolveGuestInviteIntendedRoleForAppointment as jest.Mock).mockResolvedValueOnce(
			"principal"
		)
		selectRows([])
		selectRows([{ email: "invitee-principal@example.test" }])

		await expect(
			service.resolveUserAttestationRole(
				{
					id: "apt-1",
					enpUserId: "enp-1",
					clientUserId: "client-1",
				},
				"file-1",
				"invited-principal-1"
			)
		).resolves.toBe("principal")
	})

	it("allows a guest-invite witness to record attestation before MSR exists", async () => {
		const service = createService() as unknown as {
			resolveUserAttestationRole(
				apt: {
					id: string
					enpUserId: string
					clientUserId: string
				},
				documentFileId: string,
				userId: string
			): Promise<string | null>
		}
		;(resolveGuestInviteIntendedRoleForAppointment as jest.Mock).mockResolvedValueOnce("witness")
		selectRows([])
		selectRows([{ email: "invitee-witness@example.test" }])

		await expect(
			service.resolveUserAttestationRole(
				{
					id: "apt-1",
					enpUserId: "enp-1",
					clientUserId: "client-1",
				},
				"file-1",
				"invited-witness-1"
			)
		).resolves.toBe("witness")
	})

	it("allows a document-assigned principal to view appointment attestations", async () => {
		const service = createService() as unknown as {
			assertCanViewAppointmentAttestations(
				ctx: QlegalSessionContext,
				apt: {
					id: string
					enpUserId: string
					clientUserId: string
				},
				documentFileId: string
			): Promise<void>
		}
		selectRows([{ signerRole: "principal" }])

		await expect(
			service.assertCanViewAppointmentAttestations(
				{
					userId: "assigned-principal-1",
					sessionId: "session-principal",
					role: "client",
					subOrgIds: [],
					complianceAuditAccess: false,
					activeContext: "personal" as const,
					activeSubOrgId: null,
					availableContexts: { personal: true, firm: null },
				},
				{
					id: "apt-1",
					enpUserId: "enp-1",
					clientUserId: "client-1",
				},
				"file-1"
			)
		).resolves.toBeUndefined()
	})
})
