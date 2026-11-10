import { describe, expect, it } from "vitest"

import {
	appointmentLooksPaidForClient,
	clientAppointmentCancelledToastCopy,
	clientRenSessionReadyToastCopy,
	enpCancelPaidBookingNotice,
} from "./client-appointment-lifecycle-toast"

describe("client-appointment-lifecycle-toast", () => {
	it("detects paid bookings from quote total or online method", () => {
		expect(
			appointmentLooksPaidForClient({
				quoteTotalPhp: 200,
				bookingPaymentMethod: null,
				releasedPaymentCredit: null,
				refundRequestStatus: null,
			})
		).toBe(true)
		expect(
			appointmentLooksPaidForClient({
				quoteTotalPhp: 0,
				bookingPaymentMethod: "online",
				releasedPaymentCredit: null,
				refundRequestStatus: null,
			})
		).toBe(true)
		expect(
			appointmentLooksPaidForClient({
				quoteTotalPhp: 0,
				bookingPaymentMethod: "cash",
				releasedPaymentCredit: null,
				refundRequestStatus: null,
			})
		).toBe(false)
	})

	it("explains non-refundable paid consultation cancel for the client", () => {
		const copy = clientAppointmentCancelledToastCopy({
			title: "Consultation",
			appointmentPurpose: "consultation",
			cancelledBy: "enp",
			declineReason: "Schedule conflict",
			quoteTotalPhp: 100,
			bookingPaymentMethod: "online",
			releasedPaymentCredit: null,
			refundRequestStatus: null,
		})

		expect(copy.title).toMatch(/Consultation cancelled/i)
		expect(copy.description).toMatch(/non-refundable/i)
		expect(copy.description).toMatch(/notarial act fee/i)
		expect(copy.description).toMatch(/not returned to your original payment method/i)
		expect(copy.description).toMatch(/contact support/i)
		expect(copy.actionLabel).toBe("View Transactions")
	})

	it("uses refund-pipeline copy when a refund request is pending", () => {
		const copy = clientAppointmentCancelledToastCopy({
			title: "Consultation",
			appointmentPurpose: "consultation",
			cancelledBy: "enp",
			declineReason: null,
			quoteTotalPhp: 100,
			bookingPaymentMethod: "online",
			releasedPaymentCredit: null,
			refundRequestStatus: "pending_approval",
		})

		expect(copy.description).toMatch(/waiting for admin approval/i)
	})

	it("builds join and signing session-ready toasts", () => {
		expect(
			clientRenSessionReadyToastCopy(
				{
					title: "SPA",
					appointmentPurpose: "notarization",
					sessionMode: "remote",
				},
				"join"
			)
		).toEqual({
			title: "REN session started",
			description: "SPA is ready. Join now to enter the meeting.",
			actionLabel: "Join Session",
		})

		expect(
			clientRenSessionReadyToastCopy(
				{
					title: "SPA",
					appointmentPurpose: "notarization",
					sessionMode: "remote",
				},
				"signing"
			).actionLabel
		).toBe("Proceed to Signing")
	})

	it("builds an ENP cancel note for paid consultations", () => {
		expect(enpCancelPaidBookingNotice({ amountPhp: 100, isConsultation: true })).toMatch(
			/₱100[\s\S]*non-refundable[\s\S]*notarial act fee[\s\S]*client will be notified/i
		)
	})
})
