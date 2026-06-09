import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, eq, sql } from "drizzle-orm"

import {
	ienAttestationTextForRole,
	type IenAttestationRole,
	type ListIenAttestationsResponse,
	type ResolveIenSignUrlResponse,
} from "@repo/contracts"
import {
	appointments,
	clientProfiles,
	enpProfiles,
	ienNotarialAttestations,
	meetingSignatureRequests,
	quicksignProjects,
	quicksignSigners,
	users,
} from "@repo/db/schema"

import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"
import { generateDoconchainSignLink } from "@/services/doconchain/generate-sign-link"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { doconchainOrgEmailFallback, env, publicAppUrl } from "@/config/env.config"

@Injectable()
export class IenAttestationService {
	private readonly log = new Logger(IenAttestationService.name)

	constructor(private readonly dc: DoconchainAdapterService) {}

	buildIenSignPageUrl(appointmentId: string, documentFileId: string, role: IenAttestationRole): string {
		const base = publicAppUrl().replace(/\/$/, "")
		const params = new URLSearchParams({
			documentFileId,
			role,
		})
		return `${base}/appointments/${encodeURIComponent(appointmentId)}/ien-sign?${params.toString()}`
	}

	async recordQuicksignEnpAttestation(
		ctx: QlegalSessionContext | null,
		projectId: string
	): Promise<ListIenAttestationsResponse> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const project = await this.loadProjectForEnp(projectId, ctx.userId)
		if (!project.appointmentId) {
			// allowed before finalize
		}

		const [enpUser] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, ctx.userId))
			.limit(1)
		if (!enpUser?.email) {
			throw new ORPCError("BAD_REQUEST", { message: "ENP email is required" })
		}

		const signerName = await this.resolveSignerDisplayName(ctx.userId, "enp")
		const acknowledgmentText = ienAttestationTextForRole("enp")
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
		return this.buildListResponse(project, await this.loadAttestationRows(project.id))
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
		return this.buildListResponse(project, await this.loadAttestationRows(project.id))
	}

	async recordAppointmentAttestation(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		documentFileId: string,
		role: IenAttestationRole
	): Promise<ListIenAttestationsResponse> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const apt = await this.loadAppointment(appointmentId)
		if (apt.sessionMode !== "in_person" || apt.kind !== "quicksign") {
			throw new ORPCError("BAD_REQUEST", {
				message: "IEN attestations apply only to in-person QuickSign sessions",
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
		const acknowledgmentText = ienAttestationTextForRole(role)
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

		return this.buildListResponse(project, await this.loadAttestationRows(project.id))
	}

	async resolveSignUrl(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		documentFileId: string,
		role: IenAttestationRole
	): Promise<ResolveIenSignUrlResponse> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const apt = await this.loadAppointment(appointmentId)
		if (apt.sessionMode !== "in_person" || apt.kind !== "quicksign") {
			throw new ORPCError("BAD_REQUEST", {
				message: "IEN sign URLs apply only to in-person QuickSign sessions",
			})
		}

		const project = await this.loadProjectForAppointmentDocument(apt, documentFileId)
		await this.assertRoleAllowedForUser(ctx, apt, documentFileId, role)

		const rows = await this.loadAttestationRows(project.id)
		const hasAttestation = rows.some(r => r.role === role && r.userId === ctx.userId)
		if (!hasAttestation) {
			return {
				signDocumentUrl: null,
				attestationRequired: true,
				attestationComplete: false,
			}
		}

		const signDocumentUrl = await this.resolveDoconchainSignUrl(project, apt, role, ctx.userId)
		return {
			signDocumentUrl,
			attestationRequired: false,
			attestationComplete: true,
		}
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

	async linkProjectAttestationsToAppointment(projectId: string, appointmentId: string): Promise<void> {
		await db
			.update(ienNotarialAttestations)
			.set({ appointmentId })
			.where(eq(ienNotarialAttestations.quicksignProjectId, projectId))
	}

	private async buildListResponse(
		project: typeof quicksignProjects.$inferSelect,
		rows: (typeof ienNotarialAttestations.$inferSelect)[]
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
		const primaryEmail = signers[0]?.email?.trim().toLowerCase() ?? ""
		const witnessEmails = signers
			.slice(1)
			.map(s => s.email.trim().toLowerCase())
			.filter(email => email && email !== enp?.email?.trim().toLowerCase())

		if (witnessEmails.length) {
			requiredRoles.push("witness")
		}

		return {
			attestations: rows.map(r => ({
				role: r.role,
				userId: r.userId,
				signerName: r.signerName?.trim() || r.signerEmail,
				signerEmail: r.signerEmail,
				confirmedAt: r.confirmedAt.toISOString(),
				acknowledgmentText:
					r.acknowledgmentText?.trim() || ienAttestationTextForRole(r.role),
			})),
			requiredRoles,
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
		if (!row) throw new ORPCError("NOT_FOUND", { message: `QuickSign project ${projectId} not found` })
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
		if (!row) throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
		return row
	}

	private async loadProjectForAppointmentDocument(
		apt: typeof appointments.$inferSelect,
		documentFileId: string
	) {
		const [project] = await db
			.select()
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.enpUserId, apt.enpUserId),
					eq(quicksignProjects.documentFileObjectId, documentFileId),
					apt.id ? eq(quicksignProjects.appointmentId, apt.id) : sql`true`
				)
			)
			.limit(1)
		if (!project) {
			throw new ORPCError("NOT_FOUND", { message: "QuickSign project not found for this document" })
		}
		return project
	}

	private async assertCanViewAppointmentAttestations(
		ctx: QlegalSessionContext,
		apt: typeof appointments.$inferSelect,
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
		apt: typeof appointments.$inferSelect,
		documentFileId: string,
		role: IenAttestationRole
	): Promise<void> {
		if (role === "enp") {
			if (ctx.userId !== apt.enpUserId) {
				throw new ORPCError("FORBIDDEN", { message: "Only the ENP may record the ENP attestation" })
			}
			return
		}
		if (role === "principal") {
			if (ctx.userId !== apt.clientUserId) {
				throw new ORPCError("FORBIDDEN", {
					message: "Only the principal may record the principal attestation",
				})
			}
			return
		}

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
		if (!witness) {
			const project = await this.loadProjectForAppointmentDocument(apt, documentFileId)
			const signers = await db
				.select()
				.from(quicksignSigners)
				.where(eq(quicksignSigners.projectId, project.id))
				.orderBy(asc(quicksignSigners.sequenceOrder))
			const [user] = await db
				.select({ email: users.email })
				.from(users)
				.where(eq(users.id, ctx.userId))
				.limit(1)
			const email = user?.email?.trim().toLowerCase() ?? ""
			const isExtraSigner = signers.slice(1).some(s => s.email.trim().toLowerCase() === email)
			if (!isExtraSigner) {
				throw new ORPCError("FORBIDDEN", {
					message: "Only an assigned witness may record the witness attestation",
				})
			}
		}
	}

	private async resolveDoconchainSignUrl(
		project: typeof quicksignProjects.$inferSelect,
		apt: typeof appointments.$inferSelect,
		role: IenAttestationRole,
		userId: string
	): Promise<string> {
		const projectUuid = project.doconchainProjectUuid?.trim()
		if (!projectUuid) {
			throw new ORPCError("BAD_REQUEST", { message: "DocOnChain project is not ready" })
		}

		const [user] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		if (!user?.email) {
			throw new ORPCError("BAD_REQUEST", { message: "Signer email is required" })
		}

		const [enp] = await db
			.select({ email: users.email })
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(eq(enpProfiles.userId, apt.enpUserId))
			.limit(1)
		const enpEmail = enp?.email?.trim()
		if (!enpEmail) {
			throw new ORPCError("BAD_REQUEST", { message: "ENP email is required" })
		}

		try {
			return await generateDoconchainSignLink(this.dc, {
				projectUuid,
				signerEmail: user.email.trim(),
				projectOwnerEmail: enpEmail,
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`IEN sign link fallback: ${msg.slice(0, 120)}`)
			const app = env.DOCONCHAIN_APP_URL ?? "https://stg-app.doconchain.com"
			return `${app.replace(/\/$/, "")}/sign/${projectUuid}`
		}
	}
}
