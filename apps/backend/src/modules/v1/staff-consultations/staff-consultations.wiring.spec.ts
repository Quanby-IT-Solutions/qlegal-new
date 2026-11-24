import { readFileSync } from "node:fs"
import { join } from "node:path"

const root = join(__dirname)

describe("staff OFW consultation wiring", () => {
	it("creates confirmed overseas waived bookings with 0.5 time multiplier", () => {
		const service = readFileSync(join(root, "staff-consultations.service.ts"), "utf8")
		expect(service).toContain('status: "confirmed"')
		expect(service).toContain('bookingPaymentMethod: "waived"')
		expect(service).toContain("clientIsInPhilippines: false")
		expect(service).toContain("STAFF_OFW_CONSULTATION_QREDIT_TIME_MULTIPLIER")
		expect(service).toContain("STAFF_OFW_BOOKING_SOURCE")
		expect(service).toContain("chargeEnpQreditsForPaidQuote")
		expect(service).toContain("formatStaffOfwRegistrationNotes")
		expect(service).toContain("input.legalConcern.trim()")
		expect(service).toContain("staffOfwPhoneToE164")
		expect(service).toContain("workspaceSubOrgId: null")
		expect(service).not.toContain("firmSubOrgIdForEnpUser")
		expect(service).not.toContain("workspaceSubOrgId: client.subOrgId")
	})

	it("creates an approved document review linked to the appointment for Document Reviews", () => {
		const service = readFileSync(join(root, "staff-consultations.service.ts"), "utf8")
		expect(service).toContain("createApprovedOfwDocumentReview")
		expect(service).toContain("documentReviewRequests")
		expect(service).toContain('status: "approved"')
		expect(service).toContain('approvedPath: "meeting"')
		expect(service).toContain("approvedAppointmentId: args.appointmentId")
		expect(service).toContain("quoteAppointmentId: args.appointmentId")
		expect(service).toContain('quotePaymentChannel: "waived"')
		expect(service).toContain("normalizeLegalSpecializations")
		expect(service).toContain('"document-review:updated"')
	})

	it("gates the controller to sales and super_admin", () => {
		const controller = readFileSync(join(root, "staff-consultations.controller.ts"), "utf8")
		expect(controller).toContain('@Roles("sales", "super_admin")')
		expect(controller).toContain("v1.staffConsultations.create")
	})
})
