import { forwardRef, Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, desc, eq, inArray } from "drizzle-orm"

import {
	appointmentSupportsIenSigning,
	documentSigningInputFromUnknown,
	isRequesterOnlyParty,
	meetingAttestationRoleForUser,
	notarialActAttestationHeading,
	notarialAttestationTextFor,
	requiresNotarialAttestation,
	signerUsesIenSigningPath,
	witnessAttestationApplies,
	type AttestationPrincipalCapacity,
	type AttestationSignerCount,
	type AttestationTemplate,
	type AttestationTemplateKey,
	type IenAttestationRole,
	type ListAttestationTemplatesResponse,
	type ListIenAttestationsResponse,
	type NotarialAttestationActType,
	type NotarialAttestationSessionMode,
	type ResolveIenSignUrlResponse,
	type SignerAppearanceMode,
	type SigningMode,
	type TemplateReadinessInput,
	type TemplateReadinessResponse,
	type UpsertAttestationTemplate,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	clientProfiles,
	enpNotarialAttestationTemplates,
	enpProfiles,
	ienNotarialAttestations,
	meetingSignatureRequests,
	quicksignProjects,
	quicksignSigners,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { env, publicAppUrl } from "@/config/env.config"
import { attestationTemplateRolesFor } from "@/modules/v1/ien-attestation/attestation-template-roles"
import { markQsignPreSignedPartiesSigned } from "@/modules/v1/quicksign/lib/complete-pre-signed-document-signing"
import { ensurePreSignedMeetingQuicksignRow } from "@/modules/v1/quicksign/lib/pre-signed-meeting-document"
import { reviewFileSigningDetailsForAppointmentFile } from "@/modules/v1/quicksign/lib/review-file-signing-mode"
import { resolveGuestInviteIntendedRoleForAppointment } from "@/modules/v1/sessions/lib/guest-invite-intended-role"
import {
	findSignerSlotScheduledAt,
	formatSignerScheduleNotOpenMessage,
	isSignerScheduleWindowOpen,
} from "@/modules/v1/sessions/lib/signer-schedule-window"
import type { MeetingSignersService } from "@/modules/v1/sessions/meeting-signers.service"
import {
	hasCapturedInPersonPresence,
	hasFreshEnpPresenceAnchor,
	isPresenceGateOpenForUser,
} from "@/modules/v1/sessions/session-presence.service"

import {
	confirmedToSignForAttestation,
	partyRequiresIenAttestation,
	partyRequiresLiveSignatureOnPreSignedDocument,
	reviewSigningStatusForEmail,
} from "./lib/pre-signed-party-attestation-filter"
import {
	formatAttestationDate,
	joinPrincipalNames,
	resolveAttestationPlaceholders,
} from "./lib/resolve-attestation-placeholders"

type AppointmentRow = typeof appointments.$inferSelect
type TemplateRow = typeof enpNotarialAttestationTemplates.$inferSelect

const NOTARIAL_ATTESTATION_ACT_TYPES: NotarialAttestationActType[] = [
	"acknowledgment",
	"jurat",
	"oath_affirmation",
	"copy_certification",
	"signature_witnessing",
	"inspection_request",
	"reproduction_request",
]
const NOTARIAL_ATTESTATION_SESSION_MODES: NotarialAttestationSessionMode[] = [
	"remote",
	"in_person",
	"hybrid",
]
const SIGNING_MODES: SigningMode[] = ["live", "pre_signed"]
const IEN_ATTESTATION_ROLES: IenAttestationRole[] = ["enp", "principal", "witness"]
const ATTESTATION_SIGNER_COUNTS: AttestationSignerCount[] = ["individual", "multiple"]
const ATTESTATION_PRINCIPAL_CAPACITIES: AttestationPrincipalCapacity[] = [
	"individual",
	"representative",
]

/** Breaks circular import with meeting-signers.service.ts at module load time. */
const lazyMeetingSignersService = () =>
	require("../sessions/meeting-signers.service")
		.MeetingSignersService as typeof import("../sessions/meeting-signers.service").MeetingSignersService

@Injectable()
export class IenAttestationService {
	private readonly log = new Logger(IenAttestationService.name)

	constructor(
		@Inject(forwardRef(lazyMeetingSignersService))
		private readonly meetingSigners: MeetingSignersService
	) {}

	buildIenSignPageUrl(
		appointmentId: string,
		documentFileId: string,
		role: IenAttestationRole,
		signerCount: AttestationSignerCount = "individual",
		principalCapacity: AttestationPrincipalCapacity = "individual"
	): string {
		const base = publicAppUrl().replace(/\/$/, "")
		const params = new URLSearchParams({
			documentFileId,
			role,
		})
		return `${base}/appointments/${encodeURIComponent(appointmentId)}/ien-sign?${params.toString()}`
	}

	async listTemplates(ctx: QlegalSessionContext | null): Promise<ListAttestationTemplatesResponse> {
		const enpUserId = this.requireUserId(ctx)
		const customRows = await this.loadCustomTemplateRows(enpUserId)
		const byKey = this.indexTemplateRows(customRows)
		const keys = new Map<string, AttestationTemplateKey>()

		for (const notarizationType of NOTARIAL_ATTESTATION_ACT_TYPES) {
			for (const sessionMode of NOTARIAL_ATTESTATION_SESSION_MODES) {
				for (const signingMode of SIGNING_MODES) {
					for (const signerCount of ATTESTATION_SIGNER_COUNTS) {
						for (const principalCapacity of ATTESTATION_PRINCIPAL_CAPACITIES) {
							for (const role of IEN_ATTESTATION_ROLES) {
								const key = {
									notarizationType,
									sessionMode,
									signingMode,
									role,
									signerCount,
									principalCapacity,
								}
								if (this.systemDefaultText(key)) keys.set(this.templateKey(key), key)
							}
						}
					}
				}
			}
		}
		for (const row of customRows) keys.set(this.templateKey(row), this.templateKeyFromRow(row))

		return {
			templates: [...keys.values()]
				.map(key => this.templateResponseForKey(key, byKey.get(this.templateKey(key)) ?? null))
				.sort(
					(a, b) =>
						[
							a.notarizationType.localeCompare(b.notarizationType),
							a.sessionMode.localeCompare(b.sessionMode),
							a.signingMode.localeCompare(b.signingMode),
							a.role.localeCompare(b.role),
						].find(result => result !== 0) ?? 0
				),
		}
	}

	async upsertTemplate(
		ctx: QlegalSessionContext | null,
		input: UpsertAttestationTemplate
	): Promise<AttestationTemplate> {
		const enpUserId = this.requireUserId(ctx)
		const now = new Date()
		const content = input.content.trim()
		const [row] = await db
			.insert(enpNotarialAttestationTemplates)
			.values({
				enpUserId,
				notarizationType: input.notarizationType,
				sessionMode: input.sessionMode,
				signingMode: input.signingMode,
				role: input.role,
				signerCount: input.signerCount,
				principalCapacity: input.principalCapacity,
				content,
				createdAt: now,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: [
					enpNotarialAttestationTemplates.enpUserId,
					enpNotarialAttestationTemplates.notarizationType,
					enpNotarialAttestationTemplates.sessionMode,
					enpNotarialAttestationTemplates.signingMode,
					enpNotarialAttestationTemplates.role,
					enpNotarialAttestationTemplates.signerCount,
					enpNotarialAttestationTemplates.principalCapacity,
				],
				set: {
					content,
					updatedAt: now,
				},
			})
			.returning()

		if (!row) {
			throw new ORPCError("BAD_REQUEST", { message: "Could not save attestation template" })
		}
		return this.templateResponseForKey(this.templateKeyFromRow(row), row)
	}

	async resetTemplate(
		ctx: QlegalSessionContext | null,
		input: AttestationTemplateKey
	): Promise<AttestationTemplate> {
		const enpUserId = this.requireUserId(ctx)
		const systemDefaultContent = this.systemDefaultText(input)
		if (!systemDefaultContent) {
			throw new ORPCError("BAD_REQUEST", {
				message: "No system default exists for this attestation template",
			})
		}

		await db
			.delete(enpNotarialAttestationTemplates)
			.where(
				and(
					eq(enpNotarialAttestationTemplates.enpUserId, enpUserId),
					eq(enpNotarialAttestationTemplates.notarizationType, input.notarizationType),
					eq(enpNotarialAttestationTemplates.sessionMode, input.sessionMode),
					eq(enpNotarialAttestationTemplates.signingMode, input.signingMode),
					eq(enpNotarialAttestationTemplates.role, input.role),
					eq(enpNotarialAttestationTemplates.signerCount, input.signerCount),
					eq(enpNotarialAttestationTemplates.principalCapacity, input.principalCapacity)
				)
			)

		return this.templateResponseForKey(input, null)
	}

	async resolveTemplateReadiness(
		ctx: QlegalSessionContext | null,
		input: TemplateReadinessInput
	): Promise<TemplateReadinessResponse> {
		const enpUserId = this.requireUserId(ctx)
		return this.templateReadinessForEnp(enpUserId, input)
	}

	private async templateReadinessForEnp(
		enpUserId: string,
		input: TemplateReadinessInput
	): Promise<TemplateReadinessResponse> {
		const keys = await this.templateReadinessKeys(enpUserId, input)
		const customRows = await this.loadCustomTemplateRows(enpUserId)
		const custom = this.indexTemplateRows(customRows)
		const missing = keys
			.filter(key => !this.resolveTextFromIndex(key, custom))
			.map(key => ({
				...key,
				label: notarialActAttestationHeading({
					notarizationType: key.notarizationType,
					role: key.role,
				}),
			}))

		return { ready: missing.length === 0, missing }
	}

	async assertTemplatesReadyForAppointmentDocument(
		_ctx: QlegalSessionContext | null,
		appointmentId: string,
		documentFileId: string
	): Promise<void> {
		// Readiness is always against the assigned ENP's templates — principals/witnesses
		// open sign URLs with their own session and must not be treated as the notary.
		const apt = await this.loadAppointment(appointmentId)
		const readiness = await this.resolveTemplateReadiness(
			{ userId: apt.enpUserId } as QlegalSessionContext,
			{ appointmentId, documentFileId }
		)
		if (readiness.ready) return
		throw new ORPCError("BAD_REQUEST", {
			message: "Configure required notarial attestation template text before continuing",
		})
	}

	async assertCommissionApprovalTemplatesReady(enpUserId: string): Promise<void> {
		const selected: AttestationTemplateKey[] = []
		for (const notarizationType of NOTARIAL_ATTESTATION_ACT_TYPES) {
			for (const sessionMode of NOTARIAL_ATTESTATION_SESSION_MODES) {
				for (const signingMode of SIGNING_MODES) {
					for (const role of IEN_ATTESTATION_ROLES) {
						selected.push({
							notarizationType,
							sessionMode,
							signingMode,
							role,
							signerCount: "individual",
							principalCapacity: "individual",
						})
					}
				}
			}
		}

		const readiness = await this.templateReadinessForEnp(enpUserId, { selected })
		if (readiness.ready) return

		throw new ORPCError("BAD_REQUEST", {
			message: "Set all required notarial attestation template text before approving this notary.",
		})
	}

	async assertSelectedTemplatesReady(
		enpUserId: string,
		selected: AttestationTemplateKey[]
	): Promise<void> {
		const readiness = await this.templateReadinessForEnp(enpUserId, { selected })
		if (readiness.ready) return

		throw new ORPCError("BAD_REQUEST", {
			message: "Set required notarial attestation template text before approving this request.",
		})
	}

	async recordQuicksignEnpAttestation(
		ctx: QlegalSessionContext | null,
		projectId: string,
		notarizationType?: NotarialAttestationActType
	): Promise<ListIenAttestationsResponse> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const project = await this.loadProjectForEnp(projectId, ctx.userId)
		const actType = notarizationType ?? "acknowledgment"

		const [enpUser] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, ctx.userId))
			.limit(1)
		if (!enpUser?.email) {
			throw new ORPCError("BAD_REQUEST", { message: "ENP email is required" })
		}

		const signerName = await this.resolveSignerDisplayName(ctx.userId, "enp")
		const acknowledgmentText = await this.resolveAttestationText({
			enpUserId: project.enpUserId,
			notarizationType: actType,
			sessionMode: "in_person",
			role: "enp",
			signingMode: project.signingMode,
			appointmentId: project.appointmentId,
			documentFileId: project.documentFileObjectId,
			signerUserId: ctx.userId,
		})
		const now = new Date()
		await db
			.insert(ienNotarialAttestations)
			.values({
				quicksignProjectId: project.id,
				appointmentId: project.appointmentId,
				documentFileObjectId: project.documentFileObjectId,
				role: "enp",
				userId: ctx.userId,
				signerEmail: enpUser.email.trim(),
				signerName,
				acknowledgmentText,
				confirmedAt: now,
				createdAt: now,
			})
			.onConflictDoUpdate({
				target: [
					ienNotarialAttestations.quicksignProjectId,
					ienNotarialAttestations.role,
					ienNotarialAttestations.userId,
				],
				set: {
					confirmedAt: now,
					signerEmail: enpUser.email.trim(),
					signerName,
					acknowledgmentText,
				},
			})

		return this.listForProject(project.id)
	}

	async listForProject(projectId: string): Promise<ListIenAttestationsResponse> {
		const project = await this.loadProjectById(projectId)
		const apt = project.appointmentId
			? await this.loadAppointmentOptional(project.appointmentId)
			: null
		return this.buildListResponse(project, await this.loadAttestationRows(project.id), apt)
	}

	async listForAppointmentDocument(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		documentFileId: string
	): Promise<ListIenAttestationsResponse> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const apt = await this.loadAppointment(appointmentId)
		await this.assertCanViewAppointmentAttestations(ctx, apt, documentFileId)

		const project = await this.loadProjectForAppointmentDocument(apt, documentFileId)
		const response = await this.buildListResponse(
			project,
			await this.loadAttestationRows(project.id),
			apt
		)
		// The assigned ENP certifies once per session: tell the web it need not ask again.
		if (ctx.userId === apt.enpUserId) {
			response.viewerEnpSessionAttested = Boolean(
				await this.findEnpSessionAttestation(apt.id, ctx.userId)
			)
			// Heals a pre-signed document whose parties attested before the hand-off existed.
			if (response.partyAttestationsComplete === true) {
				await this.handOffPreSignedQsignDocumentToEnp(apt, documentFileId, project)
			}
		}
		return response
	}

	async recordAppointmentAttestation(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		documentFileId: string,
		role: IenAttestationRole,
		signerCount: AttestationSignerCount = "individual",
		principalCapacity: AttestationPrincipalCapacity = "individual",
		acknowledgmentText?: string
	): Promise<ListIenAttestationsResponse> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const apt = await this.loadAppointment(appointmentId)
		const appearanceMode = await this.loadSignerAppearanceMode(
			appointmentId,
			documentFileId,
			ctx.userId
		)
		// Hybrid-REN (and pure REN) skip IEN attestation; return the current list instead of 400.
		if (!this.isAttestationRequired(apt, appearanceMode)) {
			const project = await this.loadProjectForAppointmentDocument(apt, documentFileId)
			return this.buildListResponse(project, await this.loadAttestationRows(project.id), apt)
		}

		const project = await this.loadProjectForAppointmentDocument(apt, documentFileId)
		const [user] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, ctx.userId))
			.limit(1)
		if (!user?.email) {
			throw new ORPCError("BAD_REQUEST", { message: "Signer email is required" })
		}

		await this.assertRoleAllowedForUser(ctx, apt, documentFileId, role)
		if (acknowledgmentText?.trim() && role !== "enp") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Only the assigned ENP may edit the notarial acknowledgment text",
			})
		}

		if (
			project.signingMode === "pre_signed" &&
			role !== "enp" &&
			apt.kind === "quicksign" &&
			apt.sessionMode === "in_person" &&
			!(await isPresenceGateOpenForUser(ctx.userId, appointmentId))
		) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Complete today's liveness and your location check near the ENP before confirming your attestation.",
			})
		}

		const signerName = await this.resolveSignerDisplayName(ctx.userId, role)
		const resolvedAcknowledgmentText = await this.resolveAttestationText({
			enpUserId: apt.enpUserId,
			notarizationType: apt.notarizationType,
			sessionMode: apt.sessionMode,
			role,
			signingMode: project.signingMode,
			appointmentId: apt.id,
			documentFileId,
			signerUserId: ctx.userId,
			principalUserId: await this.attestationPrincipalUserId(apt, documentFileId),
			principalCapacity,
			signerCount,
		})
		const finalAcknowledgmentText = acknowledgmentText?.trim() || resolvedAcknowledgmentText
		const now = new Date()
		await db
			.insert(ienNotarialAttestations)
			.values({
				quicksignProjectId: project.id,
				appointmentId: apt.id,
				documentFileObjectId: documentFileId,
				role,
				userId: ctx.userId,
				signerEmail: user.email.trim(),
				signerName,
				acknowledgmentText: finalAcknowledgmentText,
				confirmedAt: now,
				createdAt: now,
			})
			.onConflictDoUpdate({
				target: [
					ienNotarialAttestations.quicksignProjectId,
					ienNotarialAttestations.role,
					ienNotarialAttestations.userId,
				],
				set: {
					confirmedAt: now,
					appointmentId: apt.id,
					signerEmail: user.email.trim(),
					signerName,
					acknowledgmentText: finalAcknowledgmentText,
				},
			})

		const rows = await this.loadAttestationRows(project.id)
		if (role !== "enp")
			await this.handOffPreSignedQsignDocumentToEnp(apt, documentFileId, project, rows)
		return this.buildListResponse(project, rows, apt)
	}

	async previewAppointmentAttestation(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		documentFileId: string,
		role: IenAttestationRole,
		signingMode: SigningMode = "live",
		signerCount: AttestationSignerCount = "individual",
		principalCapacity: AttestationPrincipalCapacity = "individual"
	): Promise<{ content: string }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const apt = await this.loadAppointment(appointmentId)
		const appearanceMode = await this.loadSignerAppearanceMode(
			appointmentId,
			documentFileId,
			ctx.userId
		)
		if (!this.isAttestationRequired(apt, appearanceMode)) {
			return { content: "" }
		}

		await this.assertCanViewAppointmentAttestations(ctx, apt, documentFileId)
		await this.assertRoleAllowedForUser(ctx, apt, documentFileId, role)
		let resolvedSigningMode = signingMode
		try {
			resolvedSigningMode = (await this.loadProjectForAppointmentDocument(apt, documentFileId))
				.signingMode
		} catch (error) {
			if (!(error instanceof ORPCError) || error.code !== "NOT_FOUND") throw error
		}

		return {
			content: await this.resolveAttestationText({
				enpUserId: apt.enpUserId,
				notarizationType: apt.notarizationType,
				sessionMode: apt.sessionMode,
				role,
				signingMode: resolvedSigningMode,
				appointmentId: apt.id,
				documentFileId,
				signerUserId: ctx.userId,
				principalUserId: await this.attestationPrincipalUserId(apt, documentFileId),
				principalCapacity,
				signerCount,
			}),
		}
	}

	/** Records a notarial attestation when required; no-op if already recorded or not applicable. */
	async recordAppointmentAttestationIfRequired(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		documentFileId: string,
		role: IenAttestationRole
	): Promise<void> {
		if (!ctx?.userId) return

		const apt = await this.loadAppointment(appointmentId)
		const appearanceMode = await this.loadSignerAppearanceMode(
			appointmentId,
			documentFileId,
			ctx.userId
		)
		if (!this.isAttestationRequired(apt, appearanceMode)) return

		const project = await this.loadProjectForAppointmentDocument(apt, documentFileId)
		const rows = await this.loadAttestationRows(project.id)
		if (rows.some(r => r.userId === ctx.userId && r.role === role)) return

		await this.recordAppointmentAttestation(ctx, appointmentId, documentFileId, role)
	}

	/**
	 * IEN live in-person: ENP hands the device to the principal. After the principal checks the
	 * acknowledgment, the notary submits — record the attestation under the principal’s user id.
	 */
	async recordFacilitatedPrincipalAttestationIfRequired(
		enpCtx: QlegalSessionContext | null,
		appointmentId: string,
		documentFileId: string,
		principalUserId: string
	): Promise<void> {
		if (!enpCtx?.userId) return

		const apt = await this.loadAppointment(appointmentId)
		const appearanceMode = await this.loadSignerAppearanceMode(
			appointmentId,
			documentFileId,
			principalUserId
		)
		if (!this.isAttestationRequired(apt, appearanceMode)) return
		if (enpCtx.userId !== apt.enpUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned notary can facilitate principal notarial book acknowledgment",
			})
		}
		if (principalUserId === enpCtx.userId) return

		const project = await this.loadProjectForAppointmentDocument(apt, documentFileId)
		const rows = await this.loadAttestationRows(project.id)
		if (rows.some(r => r.userId === principalUserId && r.role === "principal")) return

		const [user] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, principalUserId))
			.limit(1)
		if (!user?.email) {
			throw new ORPCError("BAD_REQUEST", { message: "Principal email is required" })
		}

		const signerName = await this.resolveSignerDisplayName(principalUserId, "principal")
		const acknowledgmentText = await this.resolveAttestationText({
			enpUserId: apt.enpUserId,
			notarizationType: apt.notarizationType,
			sessionMode: apt.sessionMode,
			role: "principal",
			signingMode: project.signingMode,
			appointmentId: apt.id,
			documentFileId,
			signerUserId: principalUserId,
			principalUserId,
		})
		const now = new Date()
		await db
			.insert(ienNotarialAttestations)
			.values({
				quicksignProjectId: project.id,
				appointmentId: apt.id,
				documentFileObjectId: documentFileId,
				role: "principal",
				userId: principalUserId,
				signerEmail: user.email.trim(),
				signerName,
				acknowledgmentText,
				confirmedAt: now,
				createdAt: now,
			})
			.onConflictDoUpdate({
				target: [
					ienNotarialAttestations.quicksignProjectId,
					ienNotarialAttestations.role,
					ienNotarialAttestations.userId,
				],
				set: {
					confirmedAt: now,
					appointmentId: apt.id,
					signerEmail: user.email.trim(),
					signerName,
					acknowledgmentText,
				},
			})
		await this.handOffPreSignedQsignDocumentToEnp(apt, documentFileId, project)
	}

	async resolveSignUrl(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		documentFileId: string,
		role: IenAttestationRole
	): Promise<ResolveIenSignUrlResponse> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const apt = await this.loadAppointment(appointmentId)
		const appearanceMode = await this.loadSignerAppearanceMode(
			appointmentId,
			documentFileId,
			ctx.userId
		)
		if (
			!(
				appointmentSupportsIenSigning(apt) &&
				signerUsesIenSigningPath(apt.sessionMode, appearanceMode)
			)
		) {
			throw new ORPCError("BAD_REQUEST", {
				message: "IEN sign URLs apply only to in-person signers",
			})
		}

		const scheduleIso = findSignerSlotScheduledAt({
			slots: apt.sessionSignerSlots,
			role,
		})
		const scheduledAt = scheduleIso ? new Date(scheduleIso) : apt.scheduledAt
		if (
			!isSignerScheduleWindowOpen({
				scheduledAt,
				leadMinutes: env.APPOINTMENT_SESSION_LEAD_MINUTES,
			})
		) {
			throw new ORPCError("BAD_REQUEST", {
				message: formatSignerScheduleNotOpenMessage(scheduledAt),
			})
		}

		const project = await this.loadProjectForAppointmentDocument(apt, documentFileId)
		await this.assertRoleAllowedForUser(ctx, apt, documentFileId, role)
		await this.assertTemplatesReadyForAppointmentDocument(ctx, appointmentId, documentFileId)

		const attestationRows = await this.loadAttestationRows(project.id)
		const hasAttestation = attestationRows.some(r => r.role === role && r.userId === ctx.userId)
		if (this.isAttestationRequired(apt, appearanceMode) && !hasAttestation) {
			return {
				signDocumentUrl: null,
				attestationRequired: true,
				attestationComplete: false,
			}
		}

		// Pure pre-signed viewers only attest (they still must attest). Mixed to-sign
		// parties still open DocOnChain after attestation, same as REN live signers.
		if (project.signingMode === "pre_signed" && role !== "enp") {
			const needsLiveSignature = await this.partyNeedsLiveSignatureOnPreSignedDocument(
				apt,
				documentFileId,
				ctx.userId
			)
			if (!needsLiveSignature) {
				return {
					signDocumentUrl: null,
					attestationRequired: false,
					attestationComplete: hasAttestation,
				}
			}
		}

		if (role === "enp") {
			if (project.signingMode === "pre_signed") {
				await this.assertPreSignedPartyAttestationsComplete(apt, documentFileId, attestationRows)
				const toSignParties = await this.listPreSignedPartyAttestations(
					apt,
					documentFileId,
					attestationRows
				)
				if (toSignParties.length) {
					await this.assertNonNotarySignersComplete(appointmentId, documentFileId, apt.enpUserId)
				}
			} else {
				await this.assertNonNotarySignersComplete(appointmentId, documentFileId, apt.enpUserId)
			}
			const gateOpen = await isPresenceGateOpenForUser(ctx.userId, appointmentId)
			const priorPresence = await hasCapturedInPersonPresence(ctx.userId, appointmentId)
			const freshAnchor = await hasFreshEnpPresenceAnchor(appointmentId)
			if (!gateOpen && !priorPresence && !freshAnchor) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"Complete your in-person presence check near the ENP before opening the document to sign.",
				})
			}
		} else {
			if (role === "witness") {
				await this.assertPrincipalSignedBeforeWitness(appointmentId, documentFileId)
			}

			// Re-checked server-side so the client cannot skip the UI gate by calling resolve directly.
			const gateOpen = await isPresenceGateOpenForUser(ctx.userId, appointmentId)
			if (!gateOpen) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"Complete your in-person presence check near the ENP before opening the document to sign.",
				})
			}
		}

		const [user] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, ctx.userId))
			.limit(1)
		if (!user?.email?.trim()) {
			throw new ORPCError("BAD_REQUEST", { message: "Signer email is required" })
		}

		try {
			const result = await this.meetingSigners.initiateMeetingSigning(
				ctx,
				appointmentId,
				documentFileId,
				user.email.trim()
			)
			return {
				signDocumentUrl: result.link,
				attestationRequired: false,
				attestationComplete: true,
			}
		} catch (e) {
			if (e instanceof ORPCError) throw e
			const msg = e instanceof Error ? e.message : String(e)
			throw new ORPCError("BAD_REQUEST", {
				message: `Could not open signing: ${msg.slice(0, 240)}`,
			})
		}
	}

	/**
	 * Persist the caller's meeting attestation when required and still missing.
	 * Recovers from lobby/sessionStorage-only acks that never wrote `ien_notarial_attestations`
	 * (empty document list on enter, direct `/qsign-sign` reopen, etc.).
	 */
	async ensureUserAttestationForMeetingSign(args: {
		appointmentId: string
		documentFileId: string
		signerUserId: string
	}): Promise<void> {
		const apt = await this.loadAppointment(args.appointmentId)
		const appearanceMode = await this.loadSignerAppearanceMode(
			args.appointmentId,
			args.documentFileId,
			args.signerUserId
		)
		if (!this.isAttestationRequired(apt, appearanceMode)) return
		const role = await this.resolveUserAttestationRole(apt, args.documentFileId, args.signerUserId)
		if (!role) return
		await this.recordAppointmentAttestationIfRequired(
			{ userId: args.signerUserId } as QlegalSessionContext,
			apt.id,
			args.documentFileId,
			role
		)
	}

	async assertUserAttestationBeforeMeetingSign(args: {
		apt: AppointmentRow
		documentFileId: string
		signerUserId: string
	}): Promise<void> {
		const appearanceMode = await this.loadSignerAppearanceMode(
			args.apt.id,
			args.documentFileId,
			args.signerUserId
		)
		if (!this.isAttestationRequired(args.apt, appearanceMode)) return
		await this.assertTemplatesReadyForAppointmentDocument(
			{ userId: args.apt.enpUserId } as QlegalSessionContext,
			args.apt.id,
			args.documentFileId
		)

		const role = await this.resolveUserAttestationRole(
			args.apt,
			args.documentFileId,
			args.signerUserId
		)
		if (!role) return

		const project = await this.loadProjectForAppointmentDocument(args.apt, args.documentFileId)
		const rows = await this.loadAttestationRows(project.id)
		if (role === "enp" && project.signingMode === "pre_signed") {
			await this.assertPreSignedPartyAttestationsComplete(args.apt, args.documentFileId, rows)
			const toSignParties = await this.listPreSignedPartyAttestations(
				args.apt,
				args.documentFileId,
				rows
			)
			if (toSignParties.length) {
				await this.assertNonNotarySignersComplete(
					args.apt.id,
					args.documentFileId,
					args.apt.enpUserId
				)
			}
		}
		if (rows.some(r => r.userId === args.signerUserId && r.role === role)) return
		// ENP: one notarial certification per IEN session. A certification the ENP already
		// recorded on another document of this appointment covers this one (it is carried
		// onto this document so its registry/ENB audit still has a row). Principals and
		// witnesses keep the per-document rule.
		if (
			role === "enp" &&
			(await this.carryEnpSessionAttestation({
				apt: args.apt,
				projectId: project.id,
				signingMode: project.signingMode,
				documentFileId: args.documentFileId,
				enpUserId: args.signerUserId,
			}))
		) {
			return
		}

		throw new ORPCError("BAD_REQUEST", {
			message: "Acknowledge the notarial certification before signing this document",
		})
	}

	/**
	 * The QuickSign-project copy of a document (pre-signed IEN documents are signed and sealed
	 * there, not on the meeting copy): the appointment's ENP owes the same notarial
	 * certification as on the meeting copy, on this document or carried from this session.
	 * Projects with no IEN appointment, and every other signer, keep the project's own rules.
	 */
	async assertEnpAttestationBeforeQuicksignSign(args: {
		quicksignProjectId: string
		signerUserId: string
	}): Promise<void> {
		const [project] = await db
			.select({
				appointmentId: quicksignProjects.appointmentId,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
				enpUserId: quicksignProjects.enpUserId,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, args.quicksignProjectId))
			.limit(1)
		if (!project?.appointmentId || !project.documentFileObjectId) return
		if (args.signerUserId !== project.enpUserId) return
		const apt = await this.loadAppointmentOptional(project.appointmentId)
		if (!apt || apt.kind !== "quicksign" || apt.enpUserId !== args.signerUserId) return
		await this.assertUserAttestationBeforeMeetingSign({
			apt,
			documentFileId: project.documentFileObjectId,
			signerUserId: args.signerUserId,
		})
	}

	/**
	 * QSign pre-signed: once every party kept on the document has attested, the parties who
	 * signed the upload are stamped signed (the ENP signs last against those rows) and the ENP
	 * gets their turn: the "your turn" email with the /ien-session link, and a signing-updated
	 * event so open cards refetch. DocOnChain and live documents are untouched. Idempotent: the
	 * stamps skip signed rows and the email is claimed once. Never fails the caller.
	 */
	/**
	 * RON-129: the meeting document's own act decides — a mixed upload keeps attestation for its
	 * other documents. Falls back to the appointment's act when the document has none.
	 */
	private async isCtcDocument(apt: AppointmentRow, documentFileId: string): Promise<boolean> {
		const [doc] = await db
			.select({ notarizationType: appointmentDocuments.notarizationType })
			.from(appointmentDocuments)
			.where(
				and(
					eq(appointmentDocuments.appointmentId, apt.id),
					eq(appointmentDocuments.fileObjectId, documentFileId)
				)
			)
			.limit(1)
		return (doc?.notarizationType ?? apt.notarizationType) === "copy_certification"
	}

	async handOffPreSignedQsignDocumentToEnp(
		apt: AppointmentRow,
		documentFileId: string,
		project: typeof quicksignProjects.$inferSelect,
		rows?: (typeof ienNotarialAttestations.$inferSelect)[]
	): Promise<boolean> {
		if (project.signingMode !== "pre_signed" || project.signingProvider !== "qsign") return false
		if (project.status === "completed" || project.status === "cancelled") return false
		try {
			const attestationRows = rows ?? (await this.loadAttestationRows(project.id))
			const parties = await this.listPreSignedPartyAttestations(
				apt,
				documentFileId,
				attestationRows
			)
			// RON-129: a Certified True Copy has no attesting parties; it goes straight to the ENP.
			if (parties.some(party => !party.attested)) return false
			if (!parties.length && !(await this.isCtcDocument(apt, documentFileId))) return false
			const stamped = await markQsignPreSignedPartiesSigned({
				projectId: project.id,
				appointmentId: apt.id,
				documentFileId,
			})
			if (stamped === 0 && project.enpSigningInviteSentAt) return false
			await this.meetingSigners.afterPreSignedPartiesAttested({
				appointmentId: apt.id,
				documentFileObjectId: documentFileId,
				quicksignProjectId: project.id,
				// Every party attested: tell the ENP's open session page now, even when the
				// party rows were already marked signed, so it moves straight to the seal.
				signingUpdated: true,
			})
			return true
		} catch (error) {
			this.log.warn(
				`Pre-signed ENP hand-off for project ${project.id}: ${
					error instanceof Error ? error.message.slice(0, 240) : String(error)
				}`
			)
			return false
		}
	}

	/**
	 * "individual" or "multiple" for one document's attestation templates: its principals
	 * (affiants), not witnesses or the notary. Distinct principal users on the document's
	 * meeting signature requests, else the QuickSign project's principal slots (before
	 * the requests exist). Matches the web's count for preview/record.
	 */
	async resolveDocumentAttestationSignerCount(
		appointmentId: string,
		documentFileId: string,
		projectId?: string | null
	): Promise<AttestationSignerCount> {
		const requests = await db
			.select({ signerUserId: meetingSignatureRequests.signerUserId })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileId),
					eq(meetingSignatureRequests.signerRole, "principal")
				)
			)
		let principals = new Set(
			requests.map(row => row.signerUserId?.trim()).filter((id): id is string => Boolean(id))
		).size
		if (principals === 0 && projectId) {
			const slots = await db
				.select({ role: quicksignSigners.role })
				.from(quicksignSigners)
				.where(eq(quicksignSigners.projectId, projectId))
			principals = slots.filter(slot => slot.role === "principal").length
		}
		return principals > 1 ? "multiple" : "individual"
	}

	/** The ENP's most recent notarial certification anywhere in this IEN session (appointment). */
	async findEnpSessionAttestation(
		appointmentId: string,
		enpUserId: string
	): Promise<typeof ienNotarialAttestations.$inferSelect | null> {
		const [row] = await db
			.select()
			.from(ienNotarialAttestations)
			.where(
				and(
					eq(ienNotarialAttestations.appointmentId, appointmentId),
					eq(ienNotarialAttestations.role, "enp"),
					eq(ienNotarialAttestations.userId, enpUserId)
				)
			)
			.orderBy(desc(ienNotarialAttestations.confirmedAt))
			.limit(1)
		return row ?? null
	}

	/**
	 * Session-level ENP certification: copies the ENP's earlier certification from another
	 * document of the same appointment onto this document's project. The statement is
	 * resolved for this document (its principal); when that still has blanks the ENP filled
	 * by hand, the ENP's confirmed text is kept. confirmedAt stays the original moment the
	 * ENP acknowledged. Returns false when the ENP has not certified anything this session.
	 */
	private async carryEnpSessionAttestation(args: {
		apt: AppointmentRow
		projectId: string
		signingMode: SigningMode
		documentFileId: string
		enpUserId: string
	}): Promise<boolean> {
		const prior = await this.findEnpSessionAttestation(args.apt.id, args.enpUserId)
		if (!prior) return false

		let acknowledgmentText = prior.acknowledgmentText
		try {
			const resolved = await this.resolveAttestationText({
				enpUserId: args.apt.enpUserId,
				notarizationType: args.apt.notarizationType,
				sessionMode: args.apt.sessionMode,
				role: "enp",
				signingMode: args.signingMode,
				appointmentId: args.apt.id,
				documentFileId: args.documentFileId,
				signerUserId: args.enpUserId,
				principalUserId: await this.attestationPrincipalUserId(args.apt, args.documentFileId),
				// This document's own variant: one principal or several, whatever document A had.
				signerCount: await this.resolveDocumentAttestationSignerCount(
					args.apt.id,
					args.documentFileId,
					args.projectId
				),
			})
			if (resolved.trim() && !/\{\{[A-Z0-9_]+\}\}/.test(resolved)) acknowledgmentText = resolved
		} catch {
			// No template for this document: keep the text the ENP confirmed this session.
		}

		await db
			.insert(ienNotarialAttestations)
			.values({
				quicksignProjectId: args.projectId,
				appointmentId: args.apt.id,
				documentFileObjectId: args.documentFileId,
				role: "enp",
				userId: args.enpUserId,
				signerEmail: prior.signerEmail,
				signerName: prior.signerName,
				acknowledgmentText,
				confirmedAt: prior.confirmedAt,
				createdAt: new Date(),
			})
			.onConflictDoNothing()
		return true
	}

	/**
	 * Pre-signed / mixed IEN: principals and witnesses kept on the document attest before
	 * the ENP signs, including uploaded pre_signed viewers (DocOnChain Viewer; ENB +
	 * attestation only). Witnesses only count when witness attestation applies to the
	 * notarial act.
	 */
	async listPreSignedPartyAttestations(
		apt: AppointmentRow,
		documentFileId: string,
		rows: (typeof ienNotarialAttestations.$inferSelect)[]
	): Promise<{ userId: string; role: "principal" | "witness"; name: string; attested: boolean }[]> {
		// RON-129: a Certified True Copy is certified by the ENP alone. The principal e-signed the
		// Copy Request letter at submission, so no party attests or verifies presence here.
		if (await this.isCtcDocument(apt, documentFileId)) return []
		const assigned = await db
			.select({
				signerUserId: meetingSignatureRequests.signerUserId,
				signerRole: meetingSignatureRequests.signerRole,
				status: meetingSignatureRequests.status,
				signingOrder: meetingSignatureRequests.signingOrder,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, apt.id),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileId),
					inArray(meetingSignatureRequests.signerRole, ["principal", "witness"])
				)
			)
			.orderBy(asc(meetingSignatureRequests.signingOrder))

		const includeWitnesses = witnessAttestationApplies(apt.notarizationType)
		const seen = new Set<string>()
		const parties: {
			userId: string
			role: "principal" | "witness"
			status: string | null
			signingOrder: number | null
		}[] = []
		for (const row of assigned) {
			const userId = row.signerUserId?.trim()
			if (!userId || userId === apt.enpUserId) continue
			const role = row.signerRole === "witness" ? "witness" : "principal"
			if (role === "witness" && !includeWitnesses) continue
			const key = `${role}:${userId}`
			if (seen.has(key)) continue
			seen.add(key)
			parties.push({
				userId,
				role,
				status: row.status ?? null,
				signingOrder: row.signingOrder ?? null,
			})
		}
		const clientUserId = apt.clientUserId?.trim()
		// "I'm not a signer": a staff booker never attests. Skip the booking-client fallback and
		// drop an unsigned principal row seeded for them; the document's real principals remain.
		const requesterOnlyBooker = await this.isRequesterOnlyBookingClient(apt, documentFileId)
		if (requesterOnlyBooker && clientUserId) {
			for (let index = parties.length - 1; index >= 0; index--) {
				const party = parties[index]!
				if (
					party.userId === clientUserId &&
					party.role === "principal" &&
					party.status !== "signed"
				) {
					parties.splice(index, 1)
				}
			}
		}
		if (
			clientUserId &&
			!requesterOnlyBooker &&
			clientUserId !== apt.enpUserId &&
			!parties.some(p => p.userId === clientUserId && p.role === "principal")
		) {
			parties.unshift({
				userId: clientUserId,
				role: "principal",
				status: "pending",
				signingOrder: null,
			})
		}

		const required = await this.filterPreSignedPartiesByRoleNeed(
			apt,
			documentFileId,
			parties,
			"attest"
		)

		return Promise.all(
			required.map(async party => ({
				userId: party.userId,
				role: party.role,
				name: await this.resolveSignerDisplayName(party.userId, party.role),
				attested: rows.some(r => r.userId === party.userId && r.role === party.role),
			}))
		)
	}

	/**
	 * "I'm not a signer": the booking client is the staff member who uploaded the document
	 * (party 0 tagged `requesterOnly`), not a principal. Self-booked clients are unaffected.
	 */
	private async isRequesterOnlyBookingClient(
		apt: AppointmentRow,
		documentFileId: string
	): Promise<boolean> {
		if (!apt.clientUserId) return false
		const details = await reviewFileSigningDetailsForAppointmentFile(apt.id, documentFileId)
		return isRequesterOnlyParty(documentSigningInputFromUnknown(details)?.parties[0])
	}

	/**
	 * Principal whose name fills {{PRINCIPAL_NAME}}. Normally the booking client; when the booker
	 * is a requester-only staff member it is the document's first real principal signer.
	 */
	private async attestationPrincipalUserId(
		apt: AppointmentRow,
		documentFileId: string
	): Promise<string> {
		const clientUserId = apt.clientUserId
		if (!(await this.isRequesterOnlyBookingClient(apt, documentFileId))) return clientUserId
		const rows = await db
			.select({ signerUserId: meetingSignatureRequests.signerUserId })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, apt.id),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileId),
					eq(meetingSignatureRequests.signerRole, "principal")
				)
			)
			.orderBy(asc(meetingSignatureRequests.signingOrder))
		const real = rows
			.map(row => row.signerUserId?.trim())
			.find(id => id && id !== clientUserId && id !== apt.enpUserId)
		return real || clientUserId
	}

	private async filterPreSignedPartiesThatMustLiveSign(
		apt: AppointmentRow,
		documentFileId: string,
		parties: {
			userId: string
			role: "principal" | "witness"
			status: string | null
			signingOrder?: number | null
		}[]
	): Promise<
		{
			userId: string
			role: "principal" | "witness"
			status: string | null
			signingOrder?: number | null
		}[]
	> {
		return this.filterPreSignedPartiesByRoleNeed(apt, documentFileId, parties, "live-sign")
	}

	private async filterPreSignedPartiesByRoleNeed(
		apt: AppointmentRow,
		documentFileId: string,
		parties: {
			userId: string
			role: "principal" | "witness"
			status: string | null
			signingOrder?: number | null
		}[],
		need: "attest" | "live-sign"
	): Promise<
		{
			userId: string
			role: "principal" | "witness"
			status: string | null
			signingOrder?: number | null
		}[]
	> {
		if (!parties.length) return []
		const [details, qsSigners, emailRows, enpOrder, project] = await Promise.all([
			reviewFileSigningDetailsForAppointmentFile(apt.id, documentFileId),
			db
				.select({
					email: quicksignSigners.email,
					signedAt: quicksignSigners.signedAt,
				})
				.from(quicksignSigners)
				.innerJoin(quicksignProjects, eq(quicksignProjects.id, quicksignSigners.projectId))
				.where(
					and(
						eq(quicksignProjects.appointmentId, apt.id),
						eq(quicksignProjects.documentFileObjectId, documentFileId)
					)
				),
			db
				.select({ id: users.id, email: users.email })
				.from(users)
				.where(
					inArray(
						users.id,
						parties.map(party => party.userId)
					)
				),
			db
				.select({ signingOrder: meetingSignatureRequests.signingOrder })
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, apt.id),
						eq(meetingSignatureRequests.documentFileObjectId, documentFileId),
						eq(meetingSignatureRequests.signerUserId, apt.enpUserId)
					)
				)
				.limit(1)
				.then(rows => rows[0] ?? null),
			db
				.select({ signersConfirmedAt: quicksignProjects.signersConfirmedAt })
				.from(quicksignProjects)
				.where(
					and(
						eq(quicksignProjects.appointmentId, apt.id),
						eq(quicksignProjects.documentFileObjectId, documentFileId)
					)
				)
				.limit(1)
				.then(rows => rows[0] ?? null),
		])
		const reviewParties =
			(
				details as {
					parties?: Array<{
						email?: string | null
						partyIndex?: number | null
						signingStatus?: string | null
					}>
				} | null
			)?.parties ?? []
		const emailByUserId = new Map(emailRows.map(row => [row.id, row.email?.trim() ?? ""]))
		const qsByEmail = new Map(
			qsSigners.map(signer => [signer.email.trim().toLowerCase(), signer] as const)
		)
		const signersConfirmed = Boolean(project?.signersConfirmedAt)
		const enpSigningOrder = enpOrder?.signingOrder ?? null
		return parties.filter(party => {
			const email = emailByUserId.get(party.userId) ?? null
			const qs = email ? qsByEmail.get(email.toLowerCase()) : undefined
			const reviewStatus = reviewSigningStatusForEmail({
				email,
				isBookingClient: party.userId === apt.clientUserId,
				reviewParties,
			})
			const facts = {
				reviewStatus,
				hasQsRow: Boolean(qs),
				qsSignedAt: qs?.signedAt,
				msrStatus: party.status,
				confirmedToSign: confirmedToSignForAttestation({
					signersConfirmed,
					signingOrder: party.signingOrder,
					enpSigningOrder,
					qsSignedAt: qs?.signedAt,
				}),
			}
			return need === "live-sign"
				? partyRequiresLiveSignatureOnPreSignedDocument(facts)
				: partyRequiresIenAttestation(facts)
		})
	}

	private async partyNeedsLiveSignatureOnPreSignedDocument(
		apt: AppointmentRow,
		documentFileId: string,
		userId: string
	): Promise<boolean> {
		const [assigned] = await db
			.select({
				signerRole: meetingSignatureRequests.signerRole,
				status: meetingSignatureRequests.status,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, apt.id),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileId),
					eq(meetingSignatureRequests.signerUserId, userId)
				)
			)
			.limit(1)
		const role = assigned?.signerRole === "witness" ? "witness" : "principal"
		const live = await this.filterPreSignedPartiesThatMustLiveSign(apt, documentFileId, [
			{
				userId,
				role,
				status: assigned?.status ?? "pending",
			},
		])
		return live.length > 0
	}

	private async assertPreSignedPartyAttestationsComplete(
		apt: AppointmentRow,
		documentFileId: string,
		rows: (typeof ienNotarialAttestations.$inferSelect)[]
	): Promise<void> {
		const parties = await this.listPreSignedPartyAttestations(apt, documentFileId, rows)
		const pending = parties.filter(p => !p.attested)
		if (!pending.length) return
		throw new ORPCError("BAD_REQUEST", {
			message: `Waiting for attestation from ${pending.map(p => `${p.name} (${p.role})`).join(", ")} before the notary can sign.`,
		})
	}

	async assertEnpAttestationBeforeFinalize(projectId: string, enpUserId: string): Promise<void> {
		const [row] = await db
			.select({ id: ienNotarialAttestations.id })
			.from(ienNotarialAttestations)
			.where(
				and(
					eq(ienNotarialAttestations.quicksignProjectId, projectId),
					eq(ienNotarialAttestations.role, "enp"),
					eq(ienNotarialAttestations.userId, enpUserId)
				)
			)
			.limit(1)
		if (!row) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Acknowledge the IEN notarial certification before sending signing links",
			})
		}
	}

	private async assertPrincipalSignedBeforeWitness(
		appointmentId: string,
		_documentFileId: string
	): Promise<void> {
		const fileIds = await db
			.selectDistinct({ documentFileObjectId: meetingSignatureRequests.documentFileObjectId })
			.from(meetingSignatureRequests)
			.where(eq(meetingSignatureRequests.appointmentId, appointmentId))

		const ids = fileIds.map(r => r.documentFileObjectId).filter(Boolean)
		if (!ids.length) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Wait for the principal to finish signing every document before opening your witness signing link",
			})
		}

		const principals = await db
			.select({
				status: meetingSignatureRequests.status,
				documentFileObjectId: meetingSignatureRequests.documentFileObjectId,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.signerRole, "principal"),
					inArray(meetingSignatureRequests.documentFileObjectId, ids)
				)
			)

		if (!principals.length || principals.some(p => p.status !== "signed")) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Wait for the principal to finish signing every document before opening your witness signing link",
			})
		}
	}

	private async assertNonNotarySignersComplete(
		appointmentId: string,
		documentFileId: string,
		enpUserId: string
	): Promise<void> {
		const [enp] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, enpUserId))
			.limit(1)
		if (!enp?.email?.trim()) {
			throw new ORPCError("BAD_REQUEST", { message: "ENP profile email is required" })
		}
		await this.meetingSigners.assertIenLiveNonNotaryPartiesComplete(
			appointmentId,
			documentFileId,
			enpUserId,
			enp.email.trim()
		)
	}

	private async assertPrincipalSignedBeforeEnp(
		appointmentId: string,
		documentFileId: string
	): Promise<void> {
		const [principal] = await db
			.select({ status: meetingSignatureRequests.status })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileId),
					eq(meetingSignatureRequests.signerRole, "principal")
				)
			)
			.limit(1)

		if (!principal || principal.status !== "signed") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Wait for the principal to finish signing before opening your notary signing link",
			})
		}
	}

	async linkProjectAttestationsToAppointment(
		projectId: string,
		appointmentId: string
	): Promise<void> {
		await db
			.update(ienNotarialAttestations)
			.set({ appointmentId })
			.where(eq(ienNotarialAttestations.quicksignProjectId, projectId))
	}

	private isAttestationRequired(
		apt: AppointmentRow,
		appearanceMode?: SignerAppearanceMode | null
	): boolean {
		return requiresNotarialAttestation({
			kind: apt.kind,
			sessionMode: apt.sessionMode,
			appearanceMode,
		})
	}

	private async loadSignerAppearanceMode(
		appointmentId: string,
		documentFileId: string,
		userId: string
	): Promise<SignerAppearanceMode | null> {
		const [row] = await db
			.select({ appearanceMode: meetingSignatureRequests.appearanceMode })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileId),
					eq(meetingSignatureRequests.signerUserId, userId)
				)
			)
			.limit(1)
		return row?.appearanceMode === "in_person" || row?.appearanceMode === "remote"
			? row.appearanceMode
			: null
	}

	private async resolveAttestationText(args: {
		enpUserId: string
		notarizationType: NotarialAttestationActType
		sessionMode: AppointmentRow["sessionMode"]
		role: IenAttestationRole
		signingMode: SigningMode
		appointmentId?: string | null
		documentFileId: string
		signerUserId: string
		principalUserId?: string
		principalCapacity?: AttestationPrincipalCapacity
		signerCount?: AttestationSignerCount
	}): Promise<string> {
		// ENP certifications name every principal of the document. Never trust a client /
		// lobby default of "individual" when the document has several affiants.
		const signerCount =
			args.role === "enp" && args.appointmentId
				? await this.resolveDocumentAttestationSignerCount(
						args.appointmentId,
						args.documentFileId
					)
				: (args.signerCount ?? "individual")
		const resolvedArgs = { ...args, signerCount }

		const [custom] = await db
			.select({ content: enpNotarialAttestationTemplates.content })
			.from(enpNotarialAttestationTemplates)
			.where(
				and(
					eq(enpNotarialAttestationTemplates.enpUserId, args.enpUserId),
					eq(enpNotarialAttestationTemplates.notarizationType, args.notarizationType),
					eq(enpNotarialAttestationTemplates.sessionMode, args.sessionMode),
					eq(enpNotarialAttestationTemplates.signingMode, args.signingMode),
					eq(enpNotarialAttestationTemplates.role, args.role),
					eq(enpNotarialAttestationTemplates.signerCount, signerCount),
					eq(
						enpNotarialAttestationTemplates.principalCapacity,
						args.principalCapacity ?? "individual"
					)
				)
			)
			.limit(1)
		const customText = custom?.content?.trim()
		if (customText) return this.resolveAttestationTextPlaceholders(customText, resolvedArgs)

		const text = this.systemDefaultText({
			notarizationType: args.notarizationType,
			sessionMode: args.sessionMode,
			signingMode: args.signingMode,
			role: args.role,
			signerCount,
			principalCapacity: args.principalCapacity ?? "individual",
		})
		if (text) return this.resolveAttestationTextPlaceholders(text, resolvedArgs)

		throw new ORPCError("BAD_REQUEST", {
			message: `No attestation template is configured for role ${args.role}`,
		})
	}

	private async resolveAttestationTextPlaceholders(
		content: string,
		args: {
			enpUserId: string
			role?: IenAttestationRole
			appointmentId?: string | null
			documentFileId: string
			signerUserId: string
			principalUserId?: string
			principalCapacity?: AttestationPrincipalCapacity
			signerCount?: AttestationSignerCount
		}
	): Promise<string> {
		const principalUserId =
			args.principalUserId ??
			(await this.resolvePrincipalUserId(args.appointmentId, args.documentFileId)) ??
			args.signerUserId
		const [principal] = await db
			.select({ governmentIdType: clientProfiles.governmentIdType })
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, principalUserId))
			.limit(1)
		const now = new Date()
		// The ENP's "multiple" certification names every principal of the document.
		const principalName =
			(args.role === "enp" && args.signerCount === "multiple"
				? await this.resolveDocumentPrincipalNames(args.appointmentId, args.documentFileId)
				: null) ?? (await this.resolveSignerDisplayName(principalUserId, "principal"))
		return resolveAttestationPlaceholders(content, {
			notarizationDate: formatAttestationDate(now),
			principalName,
			enpName: await this.resolveSignerDisplayName(args.enpUserId, "enp"),
			idUsedForVerification:
				principal?.governmentIdType?.trim() || "competent evidence of identity",
			enpSigningDate: formatAttestationDate(now),
		})
	}

	/**
	 * Every principal of one document, in signing order, joined for {{PRINCIPAL_NAME}}
	 * ("A and B", "A, B and C"). Null when the document has fewer than two principals.
	 */
	private async resolveDocumentPrincipalNames(
		appointmentId: string | null | undefined,
		documentFileId: string
	): Promise<string | null> {
		if (!appointmentId) return null
		const rows = await db
			.select({ signerUserId: meetingSignatureRequests.signerUserId })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileId),
					eq(meetingSignatureRequests.signerRole, "principal")
				)
			)
			.orderBy(asc(meetingSignatureRequests.signingOrder))
		const userIds = [
			...new Set(
				rows.map(row => row.signerUserId?.trim()).filter((id): id is string => Boolean(id))
			),
		]
		if (userIds.length < 2) return null
		const names = await Promise.all(
			userIds.map(userId => this.resolveSignerDisplayName(userId, "principal"))
		)
		return joinPrincipalNames(names)
	}

	private async resolvePrincipalUserId(
		appointmentId: string | null | undefined,
		documentFileId: string
	): Promise<string | null> {
		if (!appointmentId) return null
		const [signer] = await db
			.select({ signerUserId: meetingSignatureRequests.signerUserId })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileId),
					eq(meetingSignatureRequests.signerRole, "principal")
				)
			)
			.orderBy(asc(meetingSignatureRequests.signingOrder))
			.limit(1)
		if (signer?.signerUserId) return signer.signerUserId

		const [appointment] = await db
			.select({ clientUserId: appointments.clientUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		return appointment?.clientUserId ?? null
	}

	private requireUserId(ctx: QlegalSessionContext | null): string {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		return ctx.userId
	}

	private async loadCustomTemplateRows(enpUserId: string): Promise<TemplateRow[]> {
		return db
			.select()
			.from(enpNotarialAttestationTemplates)
			.where(eq(enpNotarialAttestationTemplates.enpUserId, enpUserId))
			.orderBy(
				asc(enpNotarialAttestationTemplates.notarizationType),
				asc(enpNotarialAttestationTemplates.sessionMode),
				asc(enpNotarialAttestationTemplates.signingMode),
				asc(enpNotarialAttestationTemplates.role),
				asc(enpNotarialAttestationTemplates.signerCount),
				asc(enpNotarialAttestationTemplates.principalCapacity)
			)
	}

	private templateKey(key: AttestationTemplateKey): string {
		return [
			key.notarizationType,
			key.sessionMode,
			key.signingMode,
			key.role,
			key.signerCount,
			key.principalCapacity,
		].join(":")
	}

	private templateKeyFromRow(row: TemplateRow): AttestationTemplateKey {
		return {
			notarizationType: row.notarizationType,
			sessionMode: row.sessionMode,
			signingMode: row.signingMode,
			role: row.role,
			signerCount: row.signerCount,
			principalCapacity: row.principalCapacity,
		}
	}

	private indexTemplateRows(rows: TemplateRow[]): Map<string, TemplateRow> {
		return new Map(rows.map(row => [this.templateKey(row), row]))
	}

	private systemDefaultText(key: AttestationTemplateKey): string | null {
		return (
			notarialAttestationTextFor({
				notarizationType: key.notarizationType,
				sessionMode: key.sessionMode,
				role: key.role,
				signingMode: key.signingMode,
				signerCount: key.signerCount,
				principalCapacity: key.principalCapacity,
			})?.trim() || null
		)
	}

	private resolveTextFromIndex(
		key: AttestationTemplateKey,
		custom: Map<string, TemplateRow>
	): string | null {
		const customText = custom.get(this.templateKey(key))?.content?.trim()
		if (customText) return customText
		return this.systemDefaultText(key)
	}

	private templateResponseForKey(
		key: AttestationTemplateKey,
		row: TemplateRow | null
	): AttestationTemplate {
		const systemDefaultContent = this.systemDefaultText(key)
		const customContent = row?.content?.trim() || null
		return {
			...key,
			id: row?.id ?? null,
			content: customContent ?? systemDefaultContent ?? "",
			systemDefaultContent,
			customized: Boolean(customContent),
			createdAt: row?.createdAt?.toISOString() ?? null,
			updatedAt: row?.updatedAt?.toISOString() ?? null,
		}
	}

	private async templateReadinessKeys(
		enpUserId: string,
		input: TemplateReadinessInput
	): Promise<AttestationTemplateKey[]> {
		const keys = new Map<string, AttestationTemplateKey>()
		for (const selected of input.selected ?? []) {
			keys.set(this.templateKey(selected), selected)
		}

		if (input.appointmentId) {
			if (!input.documentFileId) {
				throw new ORPCError("BAD_REQUEST", {
					message: "documentFileId is required for appointment template readiness",
				})
			}
			const apt = await this.loadAppointment(input.appointmentId)
			if (apt.enpUserId !== enpUserId) {
				throw new ORPCError("FORBIDDEN", {
					message: "Only the assigned notary can resolve attestation template readiness",
				})
			}
			// Hybrid needs templates whenever any party can appear in person.
			if (
				!this.isAttestationRequired(
					apt,
					apt.sessionMode === "hybrid" ? "in_person" : undefined
				)
			) {
				return [...keys.values()]
			}

			const project = await this.loadProjectForAppointmentDocument(apt, input.documentFileId)
			const roles: IenAttestationRole[] = ["enp", "principal"]
			const signers = await db
				.select({ role: quicksignSigners.role })
				.from(quicksignSigners)
				.where(eq(quicksignSigners.projectId, project.id))
			const signerCount = await this.resolveDocumentAttestationSignerCount(
				apt.id,
				input.documentFileId,
				project.id
			)
			if (
				signers.some(s => s.role === "witness") &&
				witnessAttestationApplies(apt.notarizationType)
			) {
				roles.push("witness")
			}

			// RON-208: a Certified True Copy is certified by the ENP alone.
			for (const role of attestationTemplateRolesFor(apt.notarizationType, roles)) {
				const key = {
					notarizationType: apt.notarizationType,
					sessionMode: apt.sessionMode,
					signingMode: project.signingMode,
					role,
					signerCount,
					principalCapacity: "individual" as const,
				}
				keys.set(this.templateKey(key), key)
			}
		}

		return [...keys.values()]
	}

	private async resolveUserAttestationRole(
		apt: AppointmentRow,
		documentFileId: string,
		userId: string
	): Promise<IenAttestationRole | null> {
		if (userId === apt.enpUserId) return "enp"

		const [assigned] = await db
			.select({ signerRole: meetingSignatureRequests.signerRole })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, apt.id),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileId),
					eq(meetingSignatureRequests.signerUserId, userId)
				)
			)
			.limit(1)
		if (assigned?.signerRole === "principal") return "principal"
		if (assigned?.signerRole === "witness") return "witness"
		if (assigned?.signerRole === "notary") return "enp"

		const [user] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const userEmail = user?.email?.trim().toLowerCase()

		/**
		 * Lobby-time invitees often have no MSR / quicksign signer row yet (ENP assigns
		 * document signers after join). Authorize from the guest invite intended role.
		 */
		const guestInviteRole = await resolveGuestInviteIntendedRoleForAppointment(
			apt.id,
			userId,
			userEmail
		)
		if (guestInviteRole) return guestInviteRole

		if (userEmail) {
			const project = await this.loadProjectForAppointmentDocument(apt, documentFileId)
			const signers = await db
				.select({ email: quicksignSigners.email, role: quicksignSigners.role })
				.from(quicksignSigners)
				.where(eq(quicksignSigners.projectId, project.id))
			const signer = signers.find(s => s.email.trim().toLowerCase() === userEmail)
			if (signer?.role === "principal") return "principal"
			if (signer?.role === "witness") return "witness"
			if (signer?.role === "notary") return "enp"
		}

		const witnessRows = await db
			.select({ signerUserId: meetingSignatureRequests.signerUserId })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, apt.id),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileId),
					eq(meetingSignatureRequests.signerRole, "witness")
				)
			)
		return meetingAttestationRoleForUser({
			userId,
			enpUserId: apt.enpUserId,
			clientUserId: apt.clientUserId,
			witnessUserIds: witnessRows.map(r => r.signerUserId),
		})
	}

	private async buildListResponse(
		project: typeof quicksignProjects.$inferSelect,
		rows: (typeof ienNotarialAttestations.$inferSelect)[],
		apt: AppointmentRow | null
	): Promise<ListIenAttestationsResponse> {
		const signers = await db
			.select()
			.from(quicksignSigners)
			.where(eq(quicksignSigners.projectId, project.id))
			.orderBy(asc(quicksignSigners.sequenceOrder))

		const requiredRoles: IenAttestationRole[] = ["enp", "principal"]
		const [enp] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, project.enpUserId))
			.limit(1)
		const witnessEmails = signers
			.filter(s => s.role === "witness")
			.map(s => s.email.trim().toLowerCase())
			.filter(email => Boolean(email))

		const notarizationType = apt?.notarizationType ?? "acknowledgment"
		if (witnessEmails.length && witnessAttestationApplies(notarizationType)) {
			requiredRoles.push("witness")
		}

		const attestationRequired = apt
			? this.isAttestationRequired(
					apt,
					apt.sessionMode === "hybrid" ? "in_person" : undefined
				)
			: true
		const partyAttestations =
			apt && project.signingMode === "pre_signed"
				? await this.listPreSignedPartyAttestations(apt, project.documentFileObjectId, rows)
				: undefined

		return {
			partyAttestations,
			partyAttestationsComplete: partyAttestations
				? partyAttestations.every(p => p.attested)
				: undefined,
			attestations: rows.map(r => ({
				role: r.role,
				userId: r.userId,
				signerName: r.signerName?.trim() || r.signerEmail,
				signerEmail: r.signerEmail,
				confirmedAt: r.confirmedAt.toISOString(),
				acknowledgmentText: r.acknowledgmentText?.trim() || "",
			})),
			requiredRoles,
			attestationRequired,
			signingMode: project.signingMode,
		}
	}

	private async resolveSignerDisplayName(
		userId: string,
		role: IenAttestationRole
	): Promise<string> {
		const [user] = await db
			.select({ email: users.email, name: users.name })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const email = user?.email?.trim() ?? ""

		if (role === "enp") {
			const [enp] = await db
				.select({
					prefix: enpProfiles.prefix,
					firstName: enpProfiles.firstName,
					lastName: enpProfiles.lastName,
					suffix: enpProfiles.suffix,
				})
				.from(enpProfiles)
				.where(eq(enpProfiles.userId, userId))
				.limit(1)
			if (enp) {
				const parts = [enp.prefix, enp.firstName, enp.lastName, enp.suffix]
					.map(p => p?.trim())
					.filter(Boolean)
				if (parts.length) return parts.join(" ")
			}
		} else {
			const [client] = await db
				.select({
					firstName: clientProfiles.firstName,
					lastName: clientProfiles.lastName,
				})
				.from(clientProfiles)
				.where(eq(clientProfiles.userId, userId))
				.limit(1)
			if (client) {
				const name = `${client.firstName} ${client.lastName}`.trim()
				if (name) return name
			}
		}

		return user?.name?.trim() || email || "Signer"
	}

	private async loadAttestationRows(projectId: string) {
		return db
			.select()
			.from(ienNotarialAttestations)
			.where(eq(ienNotarialAttestations.quicksignProjectId, projectId))
			.orderBy(asc(ienNotarialAttestations.confirmedAt))
	}

	private async loadProjectById(projectId: string) {
		const [row] = await db
			.select()
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, projectId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `QuickSign project ${projectId} not found` })
		return row
	}

	private async loadProjectForEnp(projectId: string, enpUserId: string) {
		const row = await this.loadProjectById(projectId)
		if (row.enpUserId !== enpUserId) {
			throw new ORPCError("NOT_FOUND", { message: `QuickSign project ${projectId} not found` })
		}
		return row
	}

	private async loadAppointment(appointmentId: string) {
		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row)
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		return row
	}

	private async loadAppointmentOptional(appointmentId: string): Promise<AppointmentRow | null> {
		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		return row ?? null
	}

	/**
	 * Meeting uploads create `quicksign_projects` with `appointmentId` null so multiple
	 * instruments per appointment are allowed (`appointment_id` is unique on that table).
	 * Resolve by ENP + file id (see `MeetingSignersService.loadQuicksignProjectForDocument`).
	 */
	private async loadProjectForAppointmentDocument(apt: AppointmentRow, documentFileId: string) {
		if (apt.id) {
			const [byAppointment] = await db
				.select()
				.from(quicksignProjects)
				.where(
					and(
						eq(quicksignProjects.appointmentId, apt.id),
						eq(quicksignProjects.documentFileObjectId, documentFileId)
					)
				)
				.limit(1)
			if (byAppointment) return byAppointment
		}

		const [project] = await db
			.select()
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.enpUserId, apt.enpUserId),
					eq(quicksignProjects.documentFileObjectId, documentFileId)
				)
			)
			.orderBy(desc(quicksignProjects.updatedAt))
			.limit(1)
		if (project) {
			if (project.appointmentId && project.appointmentId !== apt.id) {
				throw new ORPCError("NOT_FOUND", {
					message: "QuickSign project not found for this document",
				})
			}
			return project
		}

		const preSignedRow = await ensurePreSignedMeetingQuicksignRow(
			apt.enpUserId,
			apt.id,
			documentFileId
		)
		if (preSignedRow) return preSignedRow

		throw new ORPCError("NOT_FOUND", { message: "QuickSign project not found for this document" })
	}

	private async assertCanViewAppointmentAttestations(
		ctx: QlegalSessionContext,
		apt: AppointmentRow,
		documentFileId: string
	): Promise<void> {
		if (ctx.userId === apt.enpUserId || ctx.userId === apt.clientUserId) return

		const role = await this.resolveUserAttestationRole(apt, documentFileId, ctx.userId)
		if (role) return

		throw new ORPCError("FORBIDDEN", { message: "You cannot view attestations for this session" })
	}

	private async assertRoleAllowedForUser(
		ctx: QlegalSessionContext,
		apt: AppointmentRow,
		documentFileId: string,
		role: IenAttestationRole
	): Promise<void> {
		const resolved = await this.resolveUserAttestationRole(apt, documentFileId, ctx.userId)
		this.log.log(
			`IEN attestation role check appointment=${apt.id} document=${documentFileId} user=${ctx.userId} requestedRole=${role} resolvedRole=${resolved ?? "none"} enp=${apt.enpUserId} client=${apt.clientUserId}`
		)
		if (resolved !== role) {
			throw new ORPCError("FORBIDDEN", {
				message: `You cannot record the ${role} attestation for this document`,
			})
		}
	}
}
