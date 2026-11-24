import { describe, expect, it } from "vitest"

import {
	CreateStaffOfwConsultationInputSchema,
	STAFF_OFW_BOOKING_SOURCE,
	STAFF_OFW_REGISTRATION_NOTES_HEADER,
	formatStaffOfwRegistrationNotes,
	mapStaffOfwPracticeArea,
	mapStaffOfwPracticeAreas,
	parseStaffOfwRegistrationNotes,
	staffOfwConsultationEnpQredits,
	staffOfwPhoneToE164,
} from "./staff-consultations.schema.js"

const baseIntake = {
	clientUserId: "client-1",
	enpUserId: "enp-1",
	scheduledAt: "2026-12-01T02:00:00.000Z",
	countryOfResidence: "United Arab Emirates",
	areasOfPractice: ["Labor Law"],
	legalConcern: "Unpaid final salary and end-of-service benefits.",
	phone1CountryCode: "+971",
	phone1: "501234567",
	phone1Messaging: "whatsapp" as const,
}

describe("staff OFW consultation schema", () => {
	it("estimates 2.5 ENP Qredits for the fixed 30-min overseas promo", () => {
		expect(staffOfwConsultationEnpQredits(30)).toBe(2.5)
		expect(STAFF_OFW_BOOKING_SOURCE).toBe("sales_ofw_international")
	})

	it("accepts a create payload with registration intake fields", () => {
		const parsed = CreateStaffOfwConsultationInputSchema.parse({
			...baseIntake,
			phone2: "502222222",
			phone2CountryCode: "+971",
			phone2Messaging: "both",
			jobTitle: "Nurse",
			company: "Clinic LLC",
			registrationPreferredTimesNote: "Also free Thu 3pm Dubai",
		})
		expect(parsed.enpUserId).toBe("enp-1")
		expect(parsed.areasOfPractice).toEqual(["Labor & Employment Law"])
		expect(parsed.legalConcern).toContain("Unpaid final salary")
		expect(parsed.phone1Messaging).toBe("whatsapp")
		expect(parsed.jobTitle).toBe("Nurse")
	})

	it("rejects create payloads missing Details fields", () => {
		expect(() =>
			CreateStaffOfwConsultationInputSchema.parse({
				clientUserId: "client-1",
				enpUserId: "enp-1",
				scheduledAt: "2026-12-01T02:00:00.000Z",
			})
		).toThrow()
	})

	it("maps external practice-area aliases onto platform presets", () => {
		expect(mapStaffOfwPracticeArea("Administrative Law")).toBe("Government & Administrative Law")
		expect(mapStaffOfwPracticeArea("Immigration Law")).toBe("Immigration & Nationality")
		expect(mapStaffOfwPracticeArea("Property & Real Estate Law")).toBe("Real Estate & Construction")
		expect(mapStaffOfwPracticeAreas(["Labor Law", "Family Law", "Custom Niche"])).toEqual([
			"Labor & Employment Law",
			"Civil & Family Law",
			"Custom Niche",
		])
	})

	it("formats registration notes with stable labels", () => {
		const notes = formatStaffOfwRegistrationNotes({
			countryOfResidence: "United Arab Emirates",
			areasOfPractice: ["Labor Law"],
			legalConcern: "Salary dispute",
			phone1CountryCode: "+971",
			phone1: "501234567",
			phone1Messaging: "whatsapp",
			jobTitle: "Nurse",
			company: "Clinic LLC",
			registrationPreferredTimesNote: "Thu 3pm Dubai",
		})
		expect(notes).toContain(STAFF_OFW_REGISTRATION_NOTES_HEADER)
		expect(notes).toContain("Country of residence: United Arab Emirates")
		expect(notes).toContain("Areas of practice: Labor & Employment Law")
		expect(notes).toContain("Phone 1: +971 501234567 (WhatsApp)")
		expect(notes).toContain("Job title: Nurse")
		expect(notes).toContain("Company: Clinic LLC")
		expect(notes).toContain("Registration preferred times: Thu 3pm Dubai")
	})

	it("round-trips formatStaffOfwRegistrationNotes through parseStaffOfwRegistrationNotes", () => {
		const notes = formatStaffOfwRegistrationNotes({
			countryOfResidence: "United Arab Emirates",
			areasOfPractice: ["Labor Law", "Immigration Law"],
			legalConcern: "Salary dispute",
			phone1CountryCode: "+971",
			phone1: "501234567",
			phone1Messaging: "whatsapp",
			phone2CountryCode: "+971",
			phone2: "502222222",
			phone2Messaging: "both",
			jobTitle: "Nurse",
			company: "Clinic LLC",
			registrationPreferredTimesNote: "Thu 3pm Dubai",
		})
		expect(parseStaffOfwRegistrationNotes(notes)).toEqual({
			countryOfResidence: "United Arab Emirates",
			areasOfPractice: "Labor & Employment Law, Immigration & Nationality",
			registrationPreferredTimesNote: "Thu 3pm Dubai",
			phone1: "+971 501234567 (WhatsApp)",
			phone2: "+971 502222222 (Both)",
			jobTitle: "Nurse",
			company: "Clinic LLC",
		})
		expect(parseStaffOfwRegistrationNotes("Just a free-text note")).toBeNull()
		expect(parseStaffOfwRegistrationNotes(null)).toBeNull()
	})

	it("builds E.164 from dial code and national number", () => {
		expect(staffOfwPhoneToE164("+971", "50 123 4567")).toBe("+971501234567")
		expect(staffOfwPhoneToE164("+63", "9171234567")).toBe("+639171234567")
		expect(staffOfwPhoneToE164("+", "abc")).toBeNull()
	})
})
