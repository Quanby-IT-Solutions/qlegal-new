import { forwardRef, Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, eq, inArray, isNull, or, sql } from "drizzle-orm"

import {
	hybridSigningPartyGuestsFromSigningDetails,
	type HybridSignerSetup,
	type SaveHybridSignerSetupInput,
	type UpdateInSessionSignerAppearanceInput,
	type UpdateInSessionSignerAppearanceOutput,
} from "@repo/contracts"
import {
	appointments,
	documentReviewRequestFiles,
	documentReviewRequests,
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
	expandGuestRolesForPartyGuests,
	hybridSignerSeats,
	validateHybridGuests,
	type HybridGuestInviteRow,
} from "./lib/hybrid-signer-seats"
import {
	isReviewManagedAppointment,
	REVIEW_MANAGED_PARTICIPANTS_LOCKED_MESSAGE,
} from "./lib/is-review-managed-appointment"
import { SessionsService } from "./sessions.service"

type AppointmentRow = typeof appointments.$inferSelect

/**
 * Hybrid signer setup. On quote bookings the client sets everyone's IEN or REN on the review
 * and the participants are invited at payment; after that only the client's own mode changes.
 * On other hybrid bookings the ENP invites guests and sets their modes on the setup card.
 * Invited signers never choose for themselves. REN signers get a meeting link; IEN signers
 * get the in-person signing link.
 */
@Injectable()
export class HybridSignerSetupService {
	private readonly log = new Logger(HybridSignerSetupService.name)

	constructor(
		private readonly sessions: SessionsService,
		@Inject(forwardRef(() => QuicksignService))
		private readonly quicksign: QuicksignService
	) {}

	/**
	 * After a hybrid review quote is paid: invite the participants the client chose at upload.
	 * REN participants get their meeting link by email and QChat (from the booking client).
	 * IEN participants are registered only; their signing link goes out once the ENP plots.
	 * Never throws for a single participant: payment has already succeeded.
	 */
	async provisionFromReview(args: { reviewId: string; appointmentId: string }): Promise<void> {
		const [review] = await db
			.select({
				participants: documentReviewRequests.hybridParticipants,
				sessionMode: documentReviewRequests.sessionMode,
			})
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, args.reviewId))
			.limit(1)
		if (!review || review.sessionMode !== "hybrid") {
			return
		}
		if ((review.participants?.length ?? 0) === 0) {
			await this.provisionPendingGuestsFromSigningDetails({
				reviewId: args.reviewId,
				appointmentId: args.appointmentId,
			})
			return
		}

		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, args.appointmentId))
			.limit(1)
		if (!apt) return

		const room = await this.sessions.prepareGuestInviteRoom(apt.id)
		const existing = await this.loadInvites(room.id)
		const existingByEmail = new Map(existing.map(invite => [invite.inviteeEmail, invite]))

		for (const participant of review.participants) {
			const email = participant.email.trim().toLowerCase()
			const prior = existingByEmail.get(email)
			if (
				prior &&
				(prior.intendedRole ?? "witness") === participant.role &&
				prior.appearanceMode === participant.appearanceMode
			) {
				continue
			}
			const isRen = participant.appearanceMode === "remote"
			try {
				await this.sessions.deliverGuestInvite(apt, room.id, apt.enpUserId, {
					recipientEmail: email,
					intendedRole: participant.role,
					appearanceMode: participant.appearanceMode,
					// IEN signing links are sent after the ENP plots signatures.
					sendEmail: isRen,
				})
			} catch (error) {
				const message = error instanceof Error ? error.message : String(error)
				this.log.error(
					`Hybrid participant invite failed appointment=${apt.id} email=${email}: ${message}. ` +
						"The ENP can send it again from the meeting's guest invite (same email, role and mode)."
				)
				// Without this, a retry would see the invite as unchanged and never email it.
				try {
					if (!prior) {
						await this.sessions.removeGuestInvite(room.id, email)
					} else {
						await this.restoreInvite(room.id, prior)
					}
				} catch (cleanupError) {
					this.log.error(
						`Hybrid participant invite cleanup failed appointment=${apt.id} email=${email}: ${
							cleanupError instanceof Error ? cleanupError.message : String(cleanupError)
						}`
					)
				}
			}
		}
		await this.syncSignatureRequestAppearance(apt, room.id)
	}

	/** True when the appointment came from a hybrid quote whose participants were set on the review. */
	async isReviewManaged(appointmentId: string): Promise<boolean> {
		return isReviewManagedAppointment(appointmentId)
	}

	/** Puts an invite's role and mode back to what they were before a failed re-delivery. */
	private async restoreInvite(
		sessionRoomId: string,
		prior: Pick<HybridGuestInviteRow, "inviteeEmail" | "intendedRole" | "appearanceMode">
	): Promise<void> {
		await db
			.update(sessionRoomGuestInvites)
			.set({
				intendedRole: prior.intendedRole,
				appearanceMode: prior.appearanceMode,
				updatedAt: new Date(),
			})
			.where(
				and(
					eq(sessionRoomGuestInvites.sessionRoomId, sessionRoomId),
					eq(sessionRoomGuestInvites.inviteeEmail, prior.inviteeEmail)
				)
			)
	}

	/**
	 * After a hybrid quote is paid: if the client named extra signers on the documents
	 * instead of request-level hybrid participants, register them as pending guests.
	 * No email is sent until the notary sets IEN or REN. Safe to call more than once.
	 */
	async getSetup(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<HybridSignerSetup> {
		const { apt, viewerRole } = await this.loadForViewer(ctx, appointmentId)
		if (!(await this.isReviewManaged(apt.id))) {
			try {
				await this.provisionPendingGuestsFromSigningDetails({ appointmentId: apt.id })
			} catch (error) {
				const message = error instanceof Error ? error.message : String(error)
				this.log.error(`Hybrid upload-party carry-over failed appointment=${apt.id}: ${message}`)
			}
		}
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
		// Quote bookings were invited at payment from the review; nobody changes them afterwards.
		const reviewManaged = await this.isReviewManaged(apt.id)
		if (reviewManaged && input.guests.length > 0) {
			throw new ORPCError("FORBIDDEN", {
				message: REVIEW_MANAGED_PARTICIPANTS_LOCKED_MESSAGE,
			})
		}

		const partyGuests = await this.loadSigningPartyGuestsForAppointment(apt)
		const alreadySignedEmails = new Set(
			partyGuests
				.filter(guest => guest.attendsSession === false && guest.email)
				.map(guest => guest.email as string)
		)
		const { guestRoles: quotedGuestRoles } = hybridSignerSeats(apt)
		const guestRoles = expandGuestRolesForPartyGuests(
			quotedGuestRoles,
			partyGuests.filter(guest => guest.attendsSession !== false)
		)
		const guests = input.guests
			.map(guest => ({
				...guest,
				email: guest.email.trim().toLowerCase(),
			}))
			.filter(guest => !alreadySignedEmails.has(guest.email))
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
		// Quote participants stay too, since an empty guest list there means "no guest change".
		for (const invite of isEnpViewer && !reviewManaged ? existing : []) {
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

	async updateInSessionSignerAppearance(
		ctx: QlegalSessionContext | null,
		input: UpdateInSessionSignerAppearanceInput
	): Promise<UpdateInSessionSignerAppearanceOutput> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, input.appointmentId))
			.limit(1)
		if (!apt) throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })
		if (ctx.userId !== apt.enpUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the notary can change signer appearance during a session",
			})
		}
		if (apt.status !== "confirmed" && apt.status !== "in_session") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Signer appearance can be changed only while the appointment is confirmed or in session",
			})
		}
		if (apt.sessionMode !== "hybrid" && apt.sessionMode !== "in_person") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Signer appearance is only configurable for in-person or hybrid sessions",
			})
		}
		if ((apt.appointmentPurpose ?? "notarization") === "consultation") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Signer appearance is not available for consultations",
			})
		}

		const now = new Date()
		const appointmentPatch: Partial<AppointmentRow> = {}
		let sessionMode = apt.sessionMode
		if (apt.sessionMode === "in_person" && input.appearanceMode === "remote") {
			appointmentPatch.sessionMode = "hybrid"
			sessionMode = "hybrid"
		}
		if (input.signerUserId === apt.clientUserId) {
			appointmentPatch.clientAppearanceMode = input.appearanceMode
		}

		await db
			.update(meetingSignatureRequests)
			.set({ appearanceMode: input.appearanceMode, updatedAt: now })
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, apt.id),
					eq(meetingSignatureRequests.signerUserId, input.signerUserId)
				)
			)

		try {
			const room = await this.sessions.prepareGuestInviteRoom(apt.id)
			await db
				.update(sessionRoomGuestInvites)
				.set({ appearanceMode: input.appearanceMode, updatedAt: now })
				.where(
					and(
						eq(sessionRoomGuestInvites.sessionRoomId, room.id),
						eq(sessionRoomGuestInvites.inviteeUserId, input.signerUserId)
					)
				)
		} catch {
			// No session room yet (e.g. early confirmed): signature rows and client mode still apply.
		}

		if (Object.keys(appointmentPatch).length > 0) {
			await db
				.update(appointments)
				.set({ ...appointmentPatch, updatedAt: now })
				.where(eq(appointments.id, apt.id))
		}

		return {
			appointmentId: apt.id,
			signerUserId: input.signerUserId,
			appearanceMode: input.appearanceMode,
			sessionMode,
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

	/**
	 * Registers extra signers named at document upload as pending hybrid guests.
	 * Used when notarization requests no longer send request-level hybrid participants.
	 * Already-invited emails are left alone, and nothing is emailed.
	 */
	private async provisionPendingGuestsFromSigningDetails(args: {
		appointmentId: string
		reviewId?: string
	}): Promise<void> {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, args.appointmentId))
			.limit(1)
		if (!apt) return

		const review = await this.loadHybridReviewForCarryOver(args.appointmentId, args.reviewId)
		if (!review) return

		const reservedEmails = await this.loadPartyEmails(apt)
		const partyGuests = await this.loadSigningPartyGuests(review.id, reservedEmails)
		if (partyGuests.length === 0) return

		const room = await this.sessions.prepareGuestInviteRoom(apt.id)
		const existing = await this.loadInvites(room.id)
		const existingEmails = new Set(existing.map(invite => invite.inviteeEmail))
		for (const guest of partyGuests) {
			if (guest.attendsSession === false || !guest.email) continue
			if (existingEmails.has(guest.email)) continue
			try {
				await this.sessions.registerGuestAwaitingAppearance(room.id, apt.enpUserId, {
					recipientEmail: guest.email,
					intendedRole: guest.intendedRole,
				})
				existingEmails.add(guest.email)
			} catch (error) {
				const message = error instanceof Error ? error.message : String(error)
				this.log.error(
					`Pending hybrid guest from upload failed appointment=${apt.id} email=${guest.email}: ${message}`
				)
			}
		}
	}

	/** A hybrid review whose signers live on the documents, not on hybridParticipants. */
	private async loadHybridReviewForCarryOver(
		appointmentId: string,
		reviewId?: string
	): Promise<{ id: string } | null> {
		const [review] = reviewId
			? await db
					.select({
						id: documentReviewRequests.id,
						sessionMode: documentReviewRequests.sessionMode,
						participants: documentReviewRequests.hybridParticipants,
					})
					.from(documentReviewRequests)
					.where(eq(documentReviewRequests.id, reviewId))
					.limit(1)
			: await db
					.select({
						id: documentReviewRequests.id,
						sessionMode: documentReviewRequests.sessionMode,
						participants: documentReviewRequests.hybridParticipants,
					})
					.from(documentReviewRequests)
					.where(
						or(
							eq(documentReviewRequests.approvedAppointmentId, appointmentId),
							eq(documentReviewRequests.quoteAppointmentId, appointmentId)
						)
					)
					.limit(1)
		if (!review || review.sessionMode !== "hybrid") return null
		if ((review.participants?.length ?? 0) > 0) return null
		return { id: review.id }
	}

	private async loadSigningPartyGuestsForAppointment(apt: AppointmentRow) {
		const [review] = await db
			.select({ id: documentReviewRequests.id })
			.from(documentReviewRequests)
			.where(
				or(
					eq(documentReviewRequests.approvedAppointmentId, apt.id),
					eq(documentReviewRequests.quoteAppointmentId, apt.id)
				)
			)
			.limit(1)
		if (!review) return []
		const reservedEmails = await this.loadPartyEmails(apt)
		return this.loadSigningPartyGuests(review.id, reservedEmails)
	}

	private async loadSigningPartyGuests(reviewId: string, reservedEmails: Set<string>) {
		const files = await db
			.select({ clientSigningDetails: documentReviewRequestFiles.clientSigningDetails })
			.from(documentReviewRequestFiles)
			.where(
				and(
					eq(documentReviewRequestFiles.reviewRequestId, reviewId),
					isNull(documentReviewRequestFiles.removedAt)
				)
			)
			.orderBy(asc(documentReviewRequestFiles.sortOrder), asc(documentReviewRequestFiles.createdAt))
		return hybridSigningPartyGuestsFromSigningDetails(files, null).filter(
			guest => !guest.email || !reservedEmails.has(guest.email)
		)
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
		const partyGuests = await this.loadSigningPartyGuestsForAppointment(apt)
		const seats = hybridSignerSeats(apt)
		const slots = buildHybridSetupSlots({
			...seats,
			clientAppearanceMode: apt.clientAppearanceMode ?? null,
			invites,
			partyGuests,
		})
		return {
			appointmentId: apt.id,
			editable: apt.status === "confirmed" && !apt.hybridSignersLockedAt,
			locked: Boolean(apt.hybridSignersLockedAt),
			viewerRole,
			reviewManaged: await this.isReviewManaged(apt.id),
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
