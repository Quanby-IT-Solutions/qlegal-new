import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("ENP occupancy is enforced where a slot is secured", () => {
	const appointments = readFileSync(join(__dirname, "../appointments.service.ts"), "utf8")
	const reviews = readFileSync(
		join(__dirname, "../../document-review-requests/document-review-requests.service.ts"),
		"utf8"
	)
	const guard = readFileSync(join(__dirname, "enp-slot-guard.ts"), "utf8")
	const confirm = readFileSync(join(__dirname, "confirm-booking-quote-payment.ts"), "utf8")

	it("locks the ENP inside the transaction before the write", () => {
		expect(guard).toContain("pg_advisory_xact_lock")
		expect(guard).toContain("enp-slot-occupancy:")
	})

	it("guards appointment create, quote accept, and confirm", () => {
		const create = appointments.slice(
			appointments.indexOf("async create("),
			appointments.indexOf("async sendBookingQuote(")
		)
		expect(create).toContain("withEnpSlotOccupancyLock")
		expect(create).toContain("assertEnpSlotsAvailable")

		const accept = appointments.slice(
			appointments.indexOf("async acceptBookingQuote("),
			appointments.indexOf("private async finalizeBookingQuoteAcceptance(")
		)
		expect(accept).toContain("assertEnpSlotsAvailable")

		const finalize = appointments.slice(
			appointments.indexOf("private async finalizeBookingQuoteAcceptance("),
			appointments.indexOf("async declineBookingQuote(")
		)
		expect(finalize).toContain("withEnpSlotOccupancyLock")
		expect(finalize).toContain("excludeAppointmentIds: [row.id]")
	})

	it("guards document-review quote send and accept, not only Google Calendar", () => {
		expect(reviews).toContain("this.googleCalendar.assertSlotsAvailable")
		expect(reviews).toContain("assertEnpSlotsAvailable")
		const send = reviews.slice(
			reviews.indexOf("async sendQuote("),
			reviews.indexOf("async acceptQuote(")
		)
		expect(send).toContain("assertEnpSlotsAvailable")
		expect(send).toContain("withEnpSlotOccupancyLock")
		const accept = reviews.slice(
			reviews.indexOf("async acceptQuote("),
			reviews.indexOf("async declineQuote(")
		)
		expect(accept).toContain("assertEnpSlotsAvailable")
		expect(accept).toContain("this.googleCalendar.assertSlotsAvailable")
	})

	it("guards online payment confirmation before the appointment is confirmed", () => {
		expect(confirm).toContain("withEnpSlotOccupancyLock")
		expect(confirm).toContain("assertEnpSlotsAvailable")
	})

	it("hides every occupying hold on both open-slot listings", () => {
		const listing = appointments.slice(
			appointments.indexOf("private buildListEnpOpenSlotsResult("),
			appointments.indexOf("async getMyEnpAvailability(")
		)
		expect(listing).toContain("bookedHolds: input.bookedHolds")
		expect(listing).not.toContain("hold.inclusiveEnd")
	})
})
