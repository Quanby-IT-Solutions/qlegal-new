import { forwardRef, Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, eq, inArray, or, sql } from "drizzle-orm"

import { type HybridSignerSetup, type SaveHybridSignerSetupInput } from "@repo/contracts"
import {
	appointments,
	meetingSignatureRequests,
	sessionRoomGuestInvites,
	sessionRooms,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { QuicksignService } from "../quicksign/quicksign.service"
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
 * After a hybrid quote is paid, every party picks IEN or REN for themselves: the booking
 * client and ENP on the setup card, invited signers on their choice page (the ENP may
 * override). REN signers get a meeting link; IEN signers get the in-person signing link.
 */
@Injectable()
export class HybridSignerSetupService {
	private readonly log = new Logger(HybridSignerSetupService.name)

	constructor(
		private readonly sessions: SessionsService,
		@Inject(forwardRef(() => QuicksignService))
		private readonly quicksign: QuicksignService
	) {}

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

		if (apt.hybridSignersLockedAt) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Signer setup is locked because the notary finished plotting signatures.",
			})
		}

		const isEnpViewer = viewerRole === "enp"
		// Only the notary invites witnesses or additional principals and sets how they appear.
		if (!isEnpViewer && input.guests.length > 0) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the notary can invite a witness or another principal.",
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

		const room = await this.sessions.prepareGuestInviteRoom(apt.id)
		const existing = await this.loadInvites(room.id)
		const existingByEmail = new Map(existing.map(invite => [invite.inviteeEmail, invite]))
		const nextEmails = new Set(guests.map(guest => guest.email))

		// The ENP decides IEN or REN for every guest, so nobody is saved without a mode.
		if (isEnpViewer) {
			const unset = guests.find(
				guest => !(guest.appearanceMode ?? existingByEmail.get(guest.email)?.appearanceMode)
			)
			if (unset) {
				throw new ORPCError("BAD_REQUEST", {
					message: `Choose IEN or REN for ${unset.email} before saving.`,
				})
			}
		}
		const now = new Date()
		const patch: Partial<AppointmentRow> = {}
		if (input.clientAppearanceMode) patch.clientAppearanceMode = input.clientAppearanceMode
		if (Object.keys(patch).length > 0) {
			await db
				.update(appointments)
				.set({ ...patch, updatedAt: now })
				.where(eq(appointments.id, apt.id))
		}
		const updatedApt: AppointmentRow = { ...apt, ...patch }

		// The client only changes their own mode; the invited guests are left exactly as they are.
		for (const invite of isEnpViewer ? existing : []) {
			if (!nextEmails.has(invite.inviteeEmail)) {
				await this.sessions.removeGuestInvite(room.id, invite.inviteeEmail)
			}
		}

		for (const guest of guests) {
			const prior = existingByEmail.get(guest.email)
			const priorRole = prior ? (prior.intendedRole ?? "witness") : null
			const override = isEnpViewer ? (guest.appearanceMode ?? null) : null
			const appearance = override ?? prior?.appearanceMode ?? null
			const unchanged =
				prior && priorRole === guest.role && (!override || override === prior.appearanceMode)
			if (unchanged) continue
			try {
				if (appearance) {
					// REN guests need their meeting link now. IEN guests get their signing link when the
					// ENP confirms plotting, because there is nothing to sign before then.
					await this.sessions.deliverGuestInvite(updatedApt, room.id, ctx!.userId, {
						recipientEmail: guest.email,
						intendedRole: guest.role,
						appearanceMode: appearance,
						sendEmail: appearance === "remote",
					})
				} else {
					await this.sessions.registerGuestAwaitingAppearance(room.id, ctx!.userId, {
						recipientEmail: guest.email,
						intendedRole: guest.role,
					})
				}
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
		await this.deliverClientIenLink(apt, updatedApt)
		return this.shapeSetup(updatedApt, viewerRole)
	}

	/**
	 * The booking client isn't a guest invite. Their IEN signing link is sent when the ENP
	 * confirms plotting (or at payment for review bookings); switching them to REN clears the
	 * sent marker so a later switch back to IEN is delivered again.
	 */
	private async deliverClientIenLink(before: AppointmentRow, after: AppointmentRow): Promise<void> {
		if (after.clientAppearanceMode === "in_person") return
		if (!before.hybridClientLinkSentAt) return
		await db
			.update(appointments)
			.set({ hybridClientLinkSentAt: null })
			.where(eq(appointments.id, after.id))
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
		const slots = buildHybridSetupSlots({
			...seats,
			clientAppearanceMode: apt.clientAppearanceMode ?? null,
			invites,
		})
		return {
			appointmentId: apt.id,
			editable: apt.status === "confirmed" && !apt.hybridSignersLockedAt,
			locked: Boolean(apt.hybridSignersLockedAt),
			viewerRole,
			slots,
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
