import { forwardRef, Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, eq, inArray, or, sql } from "drizzle-orm"

import {
	resolveEnpAppearance,
	type ChooseMyHybridAppearanceInput,
	type HybridSignerSetup,
	type MyHybridSignerChoice,
	type SaveHybridSignerSetupInput,
} from "@repo/contracts"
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

		if (viewerRole !== "enp" && input.guests.some(guest => guest.appearanceMode)) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the notary can set how a witness or additional principal appears.",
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

		const isEnpViewer = viewerRole === "enp"
		const now = new Date()
		const patch: Partial<AppointmentRow> = {}
		if (input.clientAppearanceMode) patch.clientAppearanceMode = input.clientAppearanceMode
		if (isEnpViewer && input.enpAppearanceMode) patch.enpAppearanceMode = input.enpAppearanceMode
		if (Object.keys(patch).length > 0) {
			await db
				.update(appointments)
				.set({ ...patch, updatedAt: now })
				.where(eq(appointments.id, apt.id))
		}
		const updatedApt: AppointmentRow = { ...apt, ...patch }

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
			const priorRole = prior ? (prior.intendedRole ?? "witness") : null
			// Guests choose for themselves; only the ENP may override their choice.
			const override = isEnpViewer ? (guest.appearanceMode ?? null) : null
			const appearance = override ?? prior?.appearanceMode ?? null
			const unchanged =
				prior && priorRole === guest.role && (!override || override === prior.appearanceMode)
			if (unchanged) continue
			try {
				if (appearance) {
					await this.sessions.deliverGuestInvite(updatedApt, room.id, ctx!.userId, {
						recipientEmail: guest.email,
						intendedRole: guest.role,
						appearanceMode: appearance,
						sendEmail: true,
					})
				} else {
					await this.sessions.inviteGuestToChooseAppearance(updatedApt, room.id, ctx!.userId, {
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

	/** The booking client isn't a guest invite, so their IEN signing link is sent separately. */
	private async deliverClientIenLink(before: AppointmentRow, after: AppointmentRow): Promise<void> {
		if (after.clientAppearanceMode !== "in_person") {
			if (before.hybridClientLinkSentAt) {
				await db
					.update(appointments)
					.set({ hybridClientLinkSentAt: null })
					.where(eq(appointments.id, after.id))
			}
			return
		}
		try {
			await this.quicksign.sendHybridClientIenSigningLink(after.id, {
				force: before.clientAppearanceMode !== "in_person",
			})
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error)
			this.log.warn(`Hybrid client IEN link failed appointment=${after.id}: ${message}`)
		}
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
		const enp = resolveEnpAppearance({
			enpChoice: apt.enpAppearanceMode ?? null,
			signerAppearances: slots.map(slot => slot.appearanceMode),
		})
		return {
			appointmentId: apt.id,
			editable: apt.status === "confirmed" && !apt.hybridSignersLockedAt,
			locked: Boolean(apt.hybridSignersLockedAt),
			viewerRole,
			enpAppearanceMode: apt.enpAppearanceMode ?? null,
			effectiveEnpAppearanceMode: enp.appearanceMode,
			enpForcedRemote: enp.forcedRemote,
			slots,
		}
	}

	async getMyChoice(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<MyHybridSignerChoice> {
		const { apt, room, invite } = await this.loadInviteForGuest(ctx, appointmentId)
		const role = invite.intendedRole ?? "witness"
		const link = invite.appearanceMode
			? await this.sessions.buildHybridSignerLink(apt, room.id, role, invite.appearanceMode)
			: null
		return this.shapeMyChoice(apt, role, invite.appearanceMode, link)
	}

	async chooseMine(
		ctx: QlegalSessionContext | null,
		input: ChooseMyHybridAppearanceInput
	): Promise<MyHybridSignerChoice> {
		const { apt, room, invite } = await this.loadInviteForGuest(ctx, input.appointmentId)
		if (!this.guestMayChoose(apt, invite.appearanceMode)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Your choice is locked because the session has started.",
			})
		}
		const role = invite.intendedRole ?? "witness"
		const result = await this.sessions.deliverGuestInvite(apt, room.id, ctx!.userId, {
			recipientEmail: invite.inviteeEmail,
			intendedRole: role,
			appearanceMode: input.appearanceMode,
			sendEmail: true,
		})
		await this.syncSignatureRequestAppearance(apt, room.id)
		return this.shapeMyChoice(apt, role, input.appearanceMode, result.joinMeetingUrl)
	}

	/** Changing is allowed before the session; a guest who never chose may still pick once it starts. */
	private guestMayChoose(apt: AppointmentRow, current: string | null): boolean {
		if (apt.hybridSignersLockedAt) return false
		return apt.status === "confirmed" || (apt.status === "in_session" && !current)
	}

	private async shapeMyChoice(
		apt: AppointmentRow,
		role: "principal" | "witness",
		appearanceMode: "in_person" | "remote" | null,
		link: string | null
	): Promise<MyHybridSignerChoice> {
		const [enp] = await db
			.select({ name: users.name })
			.from(users)
			.where(eq(users.id, apt.enpUserId))
			.limit(1)
		return {
			appointmentId: apt.id,
			appointmentTitle: apt.title,
			enpName: enp?.name ?? "Your notary",
			scheduledAt: apt.scheduledAt.toISOString(),
			role,
			appearanceMode,
			editable: this.guestMayChoose(apt, appearanceMode),
			link,
		}
	}

	private async loadInviteForGuest(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<{
		apt: AppointmentRow
		room: { id: string }
		invite: {
			inviteeEmail: string
			intendedRole: "principal" | "witness" | null
			appearanceMode: "in_person" | "remote" | null
		}
	}> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt || apt.sessionMode !== "hybrid") {
			throw new ORPCError("NOT_FOUND", { message: "Hybrid appointment not found" })
		}
		if (apt.status !== "confirmed" && apt.status !== "in_session") {
			throw new ORPCError("BAD_REQUEST", { message: "This invitation is no longer active." })
		}
		const [room] = await db
			.select({ id: sessionRooms.id })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, apt.id))
			.limit(1)
		const [user] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, ctx.userId))
			.limit(1)
		const emailNorm = user?.email?.trim().toLowerCase()
		if (!room || !emailNorm) {
			throw new ORPCError("FORBIDDEN", { message: "You were not invited to this session." })
		}
		const [invite] = await db
			.select({
				inviteeEmail: sessionRoomGuestInvites.inviteeEmail,
				intendedRole: sessionRoomGuestInvites.intendedRole,
				appearanceMode: sessionRoomGuestInvites.appearanceMode,
			})
			.from(sessionRoomGuestInvites)
			.where(
				and(
					eq(sessionRoomGuestInvites.sessionRoomId, room.id),
					or(
						eq(sessionRoomGuestInvites.inviteeUserId, ctx.userId),
						eq(sessionRoomGuestInvites.inviteeEmail, emailNorm)
					)
				)
			)
			.limit(1)
		if (!invite) {
			throw new ORPCError("FORBIDDEN", {
				message: "You were not invited to this session. Sign in with the email that was invited.",
			})
		}
		return {
			apt,
			room,
			invite: {
				inviteeEmail: invite.inviteeEmail,
				intendedRole: invite.intendedRole ?? null,
				appearanceMode: invite.appearanceMode ?? null,
			},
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
