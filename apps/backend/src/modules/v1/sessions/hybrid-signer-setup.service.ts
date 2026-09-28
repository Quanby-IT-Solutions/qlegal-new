import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, eq, inArray, sql } from "drizzle-orm"

import type { HybridSignerSetup, SaveHybridSignerSetupInput } from "@repo/contracts"
import {
	appointments,
	meetingSignatureRequests,
	sessionRoomGuestInvites,
	sessionRooms,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { secretaryCanActForEnp } from "../secretary/lib/secretary-can-act-for-enp"
import {
	buildHybridSetupSlots,
	hybridSignerSeats,
	validateHybridGuests,
	type HybridGuestInviteRow,
} from "./lib/hybrid-signer-seats"
import { SessionsService } from "./sessions.service"

type AppointmentRow = typeof appointments.$inferSelect

/**
 * After a hybrid quote is paid, the booking client (or the ENP, as override) sets each
 * quoted signer as IEN or REN. REN signers get a meeting link; IEN signers get the
 * in-person signing link.
 */
@Injectable()
export class HybridSignerSetupService {
	private readonly log = new Logger(HybridSignerSetupService.name)

	constructor(private readonly sessions: SessionsService) {}

	async getSetup(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<HybridSignerSetup> {
		const { apt, viewerRole } = await this.loadForViewer(ctx, appointmentId)
		return this.shapeSetup(apt, viewerRole)
	}

	async saveSetup(
		ctx: QlegalSessionContext | null,
		input: SaveHybridSignerSetupInput
	): Promise<HybridSignerSetup> {
		const { apt, viewerRole } = await this.loadForViewer(ctx, input.appointmentId)
		if (apt.status !== "confirmed") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Signer setup is locked once the session has started.",
			})
		}

		const { guestRoles } = hybridSignerSeats(apt)
		const guests = input.guests.map(guest => ({
			...guest,
			email: guest.email.trim().toLowerCase(),
		}))
		const seatError = validateHybridGuests(guestRoles, guests)
		if (seatError) throw new ORPCError("BAD_REQUEST", { message: seatError })

		const partyEmails = await this.loadPartyEmails(apt)
		const partyGuest = guests.find(guest => partyEmails.has(guest.email))
		if (partyGuest) {
			throw new ORPCError("BAD_REQUEST", {
				message: `${partyGuest.email} is already the client or notary on this appointment.`,
			})
		}

		const now = new Date()
		await db
			.update(appointments)
			.set({ clientAppearanceMode: input.clientAppearanceMode, updatedAt: now })
			.where(eq(appointments.id, apt.id))
		const updatedApt: AppointmentRow = { ...apt, clientAppearanceMode: input.clientAppearanceMode }

		const room = await this.sessions.prepareGuestInviteRoom(apt.id)
		const existing = await this.loadInvites(room.id)
		const existingByEmail = new Map(existing.map(invite => [invite.inviteeEmail, invite]))
		const nextEmails = new Set(guests.map(guest => guest.email))

		for (const invite of existing) {
			if (!nextEmails.has(invite.inviteeEmail)) {
				await this.sessions.removeGuestInvite(room.id, invite.inviteeEmail)
			}
		}

		for (const guest of guests) {
			const prior = existingByEmail.get(guest.email)
			const unchanged =
				prior &&
				(prior.intendedRole ?? "witness") === guest.role &&
				prior.appearanceMode === guest.appearanceMode
			if (unchanged) continue
			try {
				await this.sessions.deliverGuestInvite(updatedApt, room.id, ctx!.userId, {
					recipientEmail: guest.email,
					intendedRole: guest.role,
					appearanceMode: guest.appearanceMode,
					sendEmail: true,
				})
			} catch (error) {
				// Without this, a retry would see the invite as unchanged and never email it.
				if (!prior) await this.sessions.removeGuestInvite(room.id, guest.email)
				const message = error instanceof Error ? error.message : String(error)
				this.log.error(`Hybrid signer invite failed for ${guest.email}: ${message}`)
				throw new ORPCError("BAD_REQUEST", {
					message: `Could not send the link to ${guest.email}. Please try again.`,
				})
			}
		}

		await this.syncSignatureRequestAppearance(updatedApt, room.id)
		return this.shapeSetup(updatedApt, viewerRole)
	}

	private async loadForViewer(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<{ apt: AppointmentRow; viewerRole: "client" | "enp" }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })

		let viewerRole: "client" | "enp"
		if (ctx.userId === apt.clientUserId) {
			viewerRole = "client"
		} else if (
			ctx.userId === apt.enpUserId ||
			(await secretaryCanActForEnp(ctx.userId, apt.enpUserId))
		) {
			viewerRole = "enp"
		} else {
			throw new ORPCError("FORBIDDEN", { message: "You are not a party to this appointment" })
		}

		if (apt.sessionMode !== "hybrid") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Signer setup is only for hybrid notarizations",
			})
		}
		if ((apt.appointmentPurpose ?? "notarization") === "consultation") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Signer setup is not available for consultations",
			})
		}
		if (apt.status !== "confirmed" && apt.status !== "in_session") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Signer setup opens after the quote is paid",
			})
		}
		return { apt, viewerRole }
	}

	private async shapeSetup(
		apt: AppointmentRow,
		viewerRole: "client" | "enp"
	): Promise<HybridSignerSetup> {
		const [room] = await db
			.select({ id: sessionRooms.id })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, apt.id))
			.limit(1)
		const invites = room ? await this.loadInvites(room.id) : []
		const seats = hybridSignerSeats(apt)
		return {
			appointmentId: apt.id,
			editable: apt.status === "confirmed",
			viewerRole,
			slots: buildHybridSetupSlots({
				...seats,
				clientAppearanceMode: apt.clientAppearanceMode ?? null,
				invites,
			}),
		}
	}

	private async loadInvites(
		sessionRoomId: string
	): Promise<Array<HybridGuestInviteRow & { inviteeUserId: string | null }>> {
		const rows = await db
			.select({
				inviteeEmail: sessionRoomGuestInvites.inviteeEmail,
				inviteeUserId: sessionRoomGuestInvites.inviteeUserId,
				intendedRole: sessionRoomGuestInvites.intendedRole,
				appearanceMode: sessionRoomGuestInvites.appearanceMode,
				updatedAt: sessionRoomGuestInvites.updatedAt,
			})
			.from(sessionRoomGuestInvites)
			.where(eq(sessionRoomGuestInvites.sessionRoomId, sessionRoomId))
			.orderBy(asc(sessionRoomGuestInvites.createdAt))
		return rows.map(row => ({
			...row,
			inviteeEmail: row.inviteeEmail.trim().toLowerCase(),
			intendedRole: row.intendedRole ?? null,
			appearanceMode: row.appearanceMode ?? null,
		}))
	}

	private async loadPartyEmails(apt: AppointmentRow): Promise<Set<string>> {
		const rows = await db
			.select({ email: users.email })
			.from(users)
			.where(inArray(users.id, [apt.clientUserId, apt.enpUserId]))
		return new Set(rows.map(row => row.email.trim().toLowerCase()))
	}

	/** Keeps already-assigned document signers in step with the new IEN/REN choices. */
	private async syncSignatureRequestAppearance(
		apt: AppointmentRow,
		sessionRoomId: string
	): Promise<void> {
		const now = new Date()
		if (apt.clientAppearanceMode) {
			await db
				.update(meetingSignatureRequests)
				.set({ appearanceMode: apt.clientAppearanceMode, updatedAt: now })
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, apt.id),
						eq(meetingSignatureRequests.signerUserId, apt.clientUserId)
					)
				)
		}
		const invites = await this.loadInvites(sessionRoomId)
		for (const invite of invites) {
			if (!invite.inviteeUserId || !invite.appearanceMode) continue
			await db
				.update(meetingSignatureRequests)
				.set({ appearanceMode: invite.appearanceMode, updatedAt: now })
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, apt.id),
						eq(meetingSignatureRequests.signerUserId, invite.inviteeUserId),
						sql`${meetingSignatureRequests.signerRole} <> 'notary'`
					)
				)
		}
	}
}
