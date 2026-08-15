import { forwardRef, Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, desc, eq, inArray } from "drizzle-orm"

import {
	meetingAttestationRoleForUser,
	notarialAttestationTextFor,
	requiresNotarialAttestation,
	witnessAttestationApplies,
	type IenAttestationRole,
	type ListIenAttestationsResponse,
	type NotarialAttestationActType,
	type ResolveIenSignUrlResponse,
	type SigningMode,
} from "@repo/contracts"
import {
	appointments,
	clientProfiles,
	enpProfiles,
	ienNotarialAttestations,
	meetingSignatureRequests,
	quicksignProjects,
	quicksignSigners,
	sessionRoomGuestInvites,
	sessionRooms,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { publicAppUrl } from "@/config/env.config"
import {
	allowsIenPresencePath,
	defaultPresenceModeForSigner,
} from "@/modules/v1/appointments/lib/hybrid-presence-mode"
import { ensurePreSignedMeetingQuicksignRow } from "@/modules/v1/quicksign/lib/pre-signed-meeting-document"
import type { MeetingSignersService } from "@/modules/v1/sessions/meeting-signers.service"
import {
	hasCapturedInPersonPresence,
	isPresenceGateOpenForUser,
} from "@/modules/v1/sessions/session-presence.service"

type AppointmentRow = typeof appointments.$inferSelect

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
		role: IenAttestationRole
	): string {
		const base = publicAppUrl().replace(/\/$/, "")
		const params = new URLSearchParams({
			documentFileId,
			role,
		})
		return `${base}/appointments/${encodeURIComponent(appointmentId)}/ien-sign?${params.toString()}`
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
		const acknowledgmentText = this.resolveAttestationText({
			notarizationType: actType,
			sessionMode: "in_person",
			role: "enp",
			signingMode: project.signingMode,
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
		return this.buildListResponse(project, await this.loadAttestationRows(project.id), apt)
	}

	async recordAppointmentAttestation(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		documentFileId: string,
		role: IenAttestationRole
	): Promise<ListIenAttestationsResponse> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const apt = await this.loadAppointment(appointmentId)
		if (!this.isAttestationRequired(apt)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Notarial attestations do not apply to this session",
			})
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

		const signerName = await this.resolveSignerDisplayName(ctx.userId, role)
		const acknowledgmentText = this.resolveAttestationText({
			notarizationType: apt.notarizationType,
			sessionMode: apt.sessionMode,
			role,
			signingMode: project.signingMode,
		})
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

		return this.buildListResponse(project, await this.loadAttestationRows(project.id), apt)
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
		if (!this.isAttestationRequired(apt)) return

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
		if (!this.isAttestationRequired(apt)) return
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
		const acknowledgmentText = this.resolveAttestationText({
			notarizationType: apt.notarizationType,
			sessionMode: apt.sessionMode,
			role: "principal",
			signingMode: project.signingMode,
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
	}

	async resolveSignUrl(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		documentFileId: string,
		role: IenAttestationRole
	): Promise<ResolveIenSignUrlResponse> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const apt = await this.loadAppointment(appointmentId)
		const presenceMode = await this.loadSignerPresenceMode(appointmentId, ctx.userId)
		if (
			!allowsIenPresencePath({
				sessionMode: apt.sessionMode,
				kind: apt.kind,
				presenceMode,
			})
		) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"IEN sign URLs apply only to in-person QuickSign sessions or hybrid in-person parties",
			})
		}

		const project = await this.loadProjectForAppointmentDocument(apt, documentFileId)
		await this.assertRoleAllowedForUser(ctx, apt, documentFileId, role)

		if (this.isAttestationRequired(apt)) {
			const rows = await this.loadAttestationRows(project.id)
			const hasAttestation = rows.some(r => r.role === role && r.userId === ctx.userId)
			if (!hasAttestation) {
				return {
					signDocumentUrl: null,
					attestationRequired: true,
					attestationComplete: false,
				}
			}
		}

		if (role === "enp") {
			if (project.signingMode !== "pre_signed") {
				await this.assertNonNotarySignersComplete(appointmentId, documentFileId)
			}
			const gateOpen = await isPresenceGateOpenForUser(ctx.userId, appointmentId)
			const priorPresence = await hasCapturedInPersonPresence(ctx.userId, appointmentId)
			if (!gateOpen && !priorPresence) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"Complete your in-person presence check (liveness + location) before opening the document to sign.",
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
						"Complete your in-person presence check (liveness + location) before opening the document to sign.",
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

	async assertUserAttestationBeforeMeetingSign(args: {
		apt: AppointmentRow
		documentFileId: string
		signerUserId: string
	}): Promise<void> {
		if (!this.isAttestationRequired(args.apt)) return

		const role = await this.resolveUserAttestationRole(
			args.apt,
			args.documentFileId,
			args.signerUserId
		)
		if (!role) return

		const project = await this.loadProjectForAppointmentDocument(args.apt, args.documentFileId)
		const rows = await this.loadAttestationRows(project.id)
		if (rows.some(r => r.userId === args.signerUserId && r.role === role)) return

		throw new ORPCError("BAD_REQUEST", {
			message: "Acknowledge the notarial certification before signing this document",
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
		documentFileId: string
	): Promise<void> {
		const rows = await db
			.select({
				status: meetingSignatureRequests.status,
				signerRole: meetingSignatureRequests.signerRole,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileId)
				)
			)

		const pending = rows.filter(r => r.signerRole !== "notary" && r.status !== "signed")
		if (pending.length) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Wait for the principal and all witnesses to finish signing before opening your notary signing link",
			})
		}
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

	private isAttestationRequired(apt: AppointmentRow): boolean {
		return requiresNotarialAttestation({ kind: apt.kind, sessionMode: apt.sessionMode })
	}

	private resolveAttestationText(args: {
		notarizationType: NotarialAttestationActType
		sessionMode: AppointmentRow["sessionMode"]
		role: IenAttestationRole
		signingMode: SigningMode
	}): string {
		const text = notarialAttestationTextFor({
			notarizationType: args.notarizationType,
			sessionMode: args.sessionMode,
			role: args.role,
			signingMode: args.signingMode,
		})
		if (text) return text

		if (
			args.signingMode === "pre_signed" &&
			(args.notarizationType === "jurat" ||
				args.notarizationType === "signature_witnessing" ||
				args.notarizationType === "copy_certification")
		) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Pre-signed notarization is not available for this notarial act",
			})
		}

		// Prefer live act text when pre-signed (or stale packaging) has no role-specific statement.
		const liveText = notarialAttestationTextFor({
			notarizationType: args.notarizationType,
			sessionMode: args.sessionMode,
			role: args.role,
			signingMode: "live",
		})
		if (liveText) return liveText

		// Last resort: acknowledgment wording for this role (covers optional witnesses on any act).
		const ackFallback = notarialAttestationTextFor({
			notarizationType: "acknowledgment",
			sessionMode: args.sessionMode,
			role: args.role,
			signingMode: "live",
		})
		if (ackFallback) return ackFallback

		throw new ORPCError("BAD_REQUEST", {
			message: `No notarial attestation text is configured for role ${args.role}`,
		})
	}

	private async resolveUserAttestationRole(
		apt: AppointmentRow,
		documentFileId: string,
		userId: string
	): Promise<IenAttestationRole | null> {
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

		const attestationRequired = apt ? this.isAttestationRequired(apt) : true

		return {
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

	private async loadSignerPresenceMode(
		appointmentId: string,
		userId: string
	): Promise<"in_person" | "remote" | null> {
		const [row] = await db
			.select({
				presenceMode: meetingSignatureRequests.presenceMode,
				signerRole: meetingSignatureRequests.signerRole,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.signerUserId, userId)
				)
			)
			.limit(1)
		if (row?.presenceMode === "in_person" || row?.presenceMode === "remote") {
			return row.presenceMode
		}

		const [invite] = await db
			.select({ presenceMode: sessionRoomGuestInvites.presenceMode })
			.from(sessionRoomGuestInvites)
			.innerJoin(sessionRooms, eq(sessionRooms.id, sessionRoomGuestInvites.sessionRoomId))
			.where(
				and(
					eq(sessionRooms.appointmentId, appointmentId),
					eq(sessionRoomGuestInvites.inviteeUserId, userId)
				)
			)
			.limit(1)
		if (invite?.presenceMode === "in_person" || invite?.presenceMode === "remote") {
			return invite.presenceMode
		}

		const [user] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		const emailNorm = user?.email?.trim().toLowerCase()
		if (emailNorm) {
			const [inviteByEmail] = await db
				.select({ presenceMode: sessionRoomGuestInvites.presenceMode })
				.from(sessionRoomGuestInvites)
				.innerJoin(sessionRooms, eq(sessionRooms.id, sessionRoomGuestInvites.sessionRoomId))
				.where(
					and(
						eq(sessionRooms.appointmentId, appointmentId),
						eq(sessionRoomGuestInvites.inviteeEmail, emailNorm)
					)
				)
				.limit(1)
			if (
				inviteByEmail?.presenceMode === "in_person" ||
				inviteByEmail?.presenceMode === "remote"
			) {
				return inviteByEmail.presenceMode
			}
		}

		const [apt] = await db
			.select({
				sessionMode: appointments.sessionMode,
				enpUserId: appointments.enpUserId,
				clientUserId: appointments.clientUserId,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) return null
		const role =
			userId === apt.enpUserId ? "notary" : userId === apt.clientUserId ? "principal" : "witness"
		return defaultPresenceModeForSigner({ sessionMode: apt.sessionMode, signerRole: role })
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

		const [witness] = await db
			.select({ id: meetingSignatureRequests.id })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, apt.id),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileId),
					eq(meetingSignatureRequests.signerUserId, ctx.userId),
					eq(meetingSignatureRequests.signerRole, "witness")
				)
			)
			.limit(1)
		if (witness) return

		throw new ORPCError("FORBIDDEN", { message: "You cannot view attestations for this session" })
	}

	private async assertRoleAllowedForUser(
		ctx: QlegalSessionContext,
		apt: AppointmentRow,
		documentFileId: string,
		role: IenAttestationRole
	): Promise<void> {
		const resolved = await this.resolveUserAttestationRole(apt, documentFileId, ctx.userId)
		if (resolved !== role) {
			throw new ORPCError("FORBIDDEN", {
				message: `You cannot record the ${role} attestation for this document`,
			})
		}
	}
}
