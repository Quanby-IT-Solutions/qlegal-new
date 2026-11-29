import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import {
	CONSULTATION_DEFAULT_DURATION_MINUTES,
	STAFF_OFW_BOOKING_SOURCE,
	STAFF_OFW_CONSULTATION_QREDIT_TIME_MULTIPLIER,
	defaultSessionSignerRoles,
	formatStaffOfwRegistrationNotes,
	normalizeLegalSpecializations,
	staffOfwConsultationEnpQredits,
	staffOfwPhoneToE164,
	type CreateStaffOfwConsultationInput,
	type CreateStaffOfwConsultationResult,
	type StaffConsultationClientOption,
	type StaffConsultationOpenSlotsInput,
	type StaffConsultationOpenSlotsResult,
	type StaffConsultationProfessionalOption,
	type StaffConsultationSearchClientsInput,
	type StaffConsultationSearchProfessionalsInput,
} from "@repo/contracts"
import {
	appointments,
	clientProfiles,
	documentReviewRequests,
	enpProfiles,
	users,
} from "@repo/db/schema"
import { and, eq, ilike, isNotNull, isNull, or, sql } from "drizzle-orm"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import { AppointmentsService } from "@/modules/v1/appointments/appointments.service"
import { computeCanStart } from "@/modules/v1/appointments/lib/compute-can-start"
import { EventsService } from "@/modules/v1/events/events.service"
import { TokensService } from "@/modules/v1/tokens/tokens.service"

@Injectable()
export class StaffConsultationsService {
	private readonly log = new Logger(StaffConsultationsService.name)

	constructor(
		private readonly appointmentsService: AppointmentsService,
		private readonly tokens: TokensService,
		private readonly events: EventsService
	) {}

	async searchClients(
		input: StaffConsultationSearchClientsInput
	): Promise<StaffConsultationClientOption[]> {
		const q = `%${input.search.trim()}%`
		const rows = await db
			.select({
				userId: users.id,
				name: users.name,
				email: users.email,
				image: users.image,
			})
			.from(users)
			.innerJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.where(and(isNull(users.deletedAt), or(ilike(users.name, q), ilike(users.email, q))))
			.limit(input.limit)

		return rows.map(r => ({
			userId: r.userId,
			name: r.name ?? "",
			email: r.email ?? null,
			image: r.image ?? null,
		}))
	}

	async searchProfessionals(
		input: StaffConsultationSearchProfessionalsInput
	): Promise<StaffConsultationProfessionalOption[]> {
		const q = `%${input.search.trim()}%`
		const rows = await db
			.select({
				userId: users.id,
				name: users.name,
				email: users.email,
				image: users.image,
				certificateStatus: enpProfiles.commissionCertificateStatus,
			})
			.from(users)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(
				and(
					isNull(users.deletedAt),
					isNotNull(enpProfiles.courseCompletedAt),
					or(
						sql`jsonb_array_length(${enpProfiles.servicesProvided}) = 0`,
						sql`${enpProfiles.servicesProvided} @> ${JSON.stringify(["consultation"])}::jsonb`
					),
					or(ilike(users.name, q), ilike(users.email, q))
				)
			)
			.limit(input.limit)

		return rows.map(r => ({
			userId: r.userId,
			name: r.name ?? "",
			email: r.email ?? null,
			image: r.image ?? null,
			isEnp: r.certificateStatus === "approved",
		}))
	}

	async listOpenSlots(
		input: StaffConsultationOpenSlotsInput
	): Promise<StaffConsultationOpenSlotsResult> {
		const result = await this.appointmentsService.listEnpOpenSlotsForStaff({
			enpId: input.enpId,
			from: input.from,
			to: input.to,
			purpose: "consultation",
			sessionMode: "remote",
		})
		return {
			slots: result.slots,
			timeZone: result.timeZone ?? null,
			slotDurationMinutes: result.slotDurationMinutes,
		}
	}

	async create(
		input: CreateStaffOfwConsultationInput,
		scheduledByUserId: string
	): Promise<CreateStaffOfwConsultationResult> {
		const clientUserId = input.clientUserId.trim()
		const enpUserId = input.enpUserId.trim()
		const scheduledAt = new Date(input.scheduledAt)
		if (!Number.isFinite(scheduledAt.getTime())) {
			throw new ORPCError("BAD_REQUEST", { message: "Invalid schedule time" })
		}
		if (scheduledAt.getTime() <= Date.now()) {
			throw new ORPCError("BAD_REQUEST", { message: "Choose a consultation time in the future" })
		}
		if (clientUserId === enpUserId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Client and professional must be different accounts",
			})
		}

		const [client] = await db
			.select({
				userId: clientProfiles.userId,
				subOrgId: clientProfiles.subOrgId,
				phoneE164: clientProfiles.phoneE164,
			})
			.from(clientProfiles)
			.innerJoin(users, eq(users.id, clientProfiles.userId))
			.where(and(eq(clientProfiles.userId, clientUserId), isNull(users.deletedAt)))
			.limit(1)
		if (!client) {
			throw new ORPCError("NOT_FOUND", { message: "Client not found" })
		}

		const registrationNotes = formatStaffOfwRegistrationNotes({
			countryOfResidence: input.countryOfResidence,
			areasOfPractice: input.areasOfPractice,
			legalConcern: input.legalConcern,
			phone1CountryCode: input.phone1CountryCode,
			phone1: input.phone1,
			phone1Messaging: input.phone1Messaging,
			phone2CountryCode: input.phone2CountryCode,
			phone2: input.phone2,
			phone2Messaging: input.phone2Messaging,
			jobTitle: input.jobTitle,
			company: input.company,
			registrationPreferredTimesNote: input.registrationPreferredTimesNote,
		})
		const phoneE164Backfill =
			!client.phoneE164?.trim()
				? staffOfwPhoneToE164(input.phone1CountryCode, input.phone1)
				: null

		const [pro] = await db
			.select({
				userId: enpProfiles.userId,
				courseCompletedAt: enpProfiles.courseCompletedAt,
				servicesProvided: enpProfiles.servicesProvided,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(and(eq(enpProfiles.userId, enpUserId), isNull(users.deletedAt)))
			.limit(1)
		if (!pro?.courseCompletedAt) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Professional is not eligible for consultations",
			})
		}
		const services = Array.isArray(pro.servicesProvided)
			? pro.servicesProvided.map(String)
			: []
		if (services.length > 0 && !services.includes("consultation")) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Professional does not offer consultations",
			})
		}

		const open = await this.listOpenSlots({ enpId: enpUserId })
		const slotOk = open.slots.some(s => Date.parse(s) === scheduledAt.getTime())
		if (!slotOk) {
			throw new ORPCError("CONFLICT", {
				message:
					"The selected time slot is no longer available. Please select a different schedule.",
			})
		}

		const now = new Date()
		const durationMinutes = CONSULTATION_DEFAULT_DURATION_MINUTES
		const canStart = computeCanStart({
			status: "confirmed",
			scheduledAt,
			durationMinutes,
			now,
			leadMinutes: env.APPOINTMENT_SESSION_LEAD_MINUTES,
			appointmentPurpose: "consultation",
		})

		const [created] = await db
			.insert(appointments)
			.values({
				clientUserId,
				enpUserId,
				// Personal workspace — visible on ENP personal Appointments → Sessions.
				workspaceSubOrgId: null,
				title: "OFW / International consultation",
				description: input.legalConcern.trim(),
				notes: registrationNotes,
				status: "confirmed",
				kind: "standard",
				scheduledAt,
				durationMinutes,
				notarizationType: "acknowledgment",
				sessionMode: "remote",
				appointmentPurpose: "consultation",
				quotePaymentChannel: "waived",
				bookingPaymentMethod: "waived",
				quoteVatApplied: false,
				confirmedAt: now,
				canStart,
				expectedSessionSignerCount: 2,
				sessionSignerRoles: defaultSessionSignerRoles(2),
				scheduledByUserId,
				qreditTimeMultiplier: STAFF_OFW_CONSULTATION_QREDIT_TIME_MULTIPLIER,
				clientIsInPhilippines: false,
				bookingSource: STAFF_OFW_BOOKING_SOURCE,
				createdAt: now,
				updatedAt: now,
			})
			.returning({ id: appointments.id, scheduledAt: appointments.scheduledAt })

		if (!created) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to create consultation" })
		}

		const reviewRequestId = await this.createApprovedOfwDocumentReview({
			appointmentId: created.id,
			clientUserId,
			enpUserId,
			clientPhoneE164: phoneE164Backfill ?? client.phoneE164 ?? null,
			legalConcern: input.legalConcern.trim(),
			areasOfPractice: input.areasOfPractice,
			scheduledAt,
			durationMinutes,
			now,
		})

		if (phoneE164Backfill) {
			await db
				.update(clientProfiles)
				.set({ phoneE164: phoneE164Backfill, updatedAt: now })
				.where(eq(clientProfiles.userId, clientUserId))
		}

		const payload = { appointmentId: created.id, status: "confirmed" as const }
		this.events.emitToUser(clientUserId, "appointments:updated", payload)
		this.events.emitToUser(enpUserId, "appointments:updated", payload)
		this.events.emitToUser(clientUserId, "document-review:updated", {
			reviewRequestId,
			status: "approved",
			appointmentId: created.id,
		})
		this.events.emitToUser(enpUserId, "document-review:updated", {
			reviewRequestId,
			status: "approved",
			appointmentId: created.id,
		})

		void this.tokens.chargeEnpQreditsForPaidQuote(created.id).catch(error => {
			this.log.warn(
				`Staff OFW consultation Qredit charge failed for ${created.id}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		})

		return {
			appointmentId: created.id,
			scheduledAt: created.scheduledAt.toISOString(),
			durationMinutes,
			clientFeePhp: 0,
			enpQredits: staffOfwConsultationEnpQredits(durationMinutes),
			bookingSource: STAFF_OFW_BOOKING_SOURCE,
		}
	}

	/**
	 * Mirror post-accept consultation shape so the booking appears under Document Reviews
	 * (Ongoing) as well as Appointments → Sessions.
	 */
	private async createApprovedOfwDocumentReview(args: {
		appointmentId: string
		clientUserId: string
		enpUserId: string
		clientPhoneE164: string | null
		legalConcern: string
		areasOfPractice: readonly string[]
		scheduledAt: Date
		durationMinutes: number
		now: Date
	}): Promise<string> {
		const slotIso = args.scheduledAt.toISOString()
		const [review] = await db
			.insert(documentReviewRequests)
			.values({
				clientUserId: args.clientUserId,
				clientPhoneE164: args.clientPhoneE164,
				enpUserId: args.enpUserId,
				directEnpUserId: args.enpUserId,
				workspaceSubOrgId: null,
				title: "OFW / International consultation",
				note: args.legalConcern,
				sessionMode: "remote",
				appointmentPurpose: "consultation",
				status: "approved",
				approvedPath: "meeting",
				approvedAppointmentId: args.appointmentId,
				quoteAppointmentId: args.appointmentId,
				quotePaymentChannel: "waived",
				quoteFeePhp: 0,
				quoteFeeRemarks: "Staff OFW / International free consultation",
				quoteVatApplied: false,
				quoteDurationMinutes: args.durationMinutes,
				quoteScheduledAt: args.scheduledAt,
				proposedSlots: [slotIso],
				quoteProposedSlots: [slotIso],
				quoteSentAt: args.now,
				quoteClientTimeDecision: "accept_client_time",
				legalSpecializations: normalizeLegalSpecializations(args.areasOfPractice),
				clientDisclaimerAcceptedAt: args.now,
				lawyerAcknowledgmentAcceptedAt: args.now,
				clientAcceptedEnpAt: args.now,
				initiatedBy: "client",
				expectedSessionSignerCount: 2,
				sessionSignerRoles: defaultSessionSignerRoles(2),
				respondedAt: args.now,
				createdAt: args.now,
				updatedAt: args.now,
			})
			.returning({ id: documentReviewRequests.id })

		if (!review) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Failed to create consultation review for Document Reviews",
			})
		}
		return review.id
	}
}
