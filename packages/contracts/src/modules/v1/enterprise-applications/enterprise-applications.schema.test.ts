import { describe, expect, it } from "vitest"

import {
	CreateEnterpriseApplicationSchema,
	EnterpriseApplicationCompanyStepSchema,
	EnterpriseApplicationRepresentativesStepSchema,
	EnterpriseApplicationTrainingStepSchema,
} from "./enterprise-applications.schema.js"

describe("EnterpriseApplicationCompanyStepSchema", () => {
	it("accepts a valid company profile", () => {
		const result = EnterpriseApplicationCompanyStepSchema.safeParse({
			registeredCorporateName: "Republiq Creative Creations, Inc.",
			tradeDbaName: "Republiq",
			secDtiRegistrationNumber: "CS201234567",
			tin: "123-456-789-000",
			taxRegistrationType: "vat",
			registeredHeadOfficeAddress: "12F Tower, Makati",
			primaryCorporateWebsite: "https://republiq.example",
			whitelistedEmailDomains: "@republiq.example",
		})
		expect(result.success).toBe(true)
	})

	it("accepts an omitted whitelist when no corporate domain should be whitelisted", () => {
		const result = EnterpriseApplicationCompanyStepSchema.safeParse({
			registeredCorporateName: "Republiq Creative Creations, Inc.",
			tradeDbaName: "Republiq",
			secDtiRegistrationNumber: "CS201234567",
			tin: "123-456-789-000",
			taxRegistrationType: "vat",
			registeredHeadOfficeAddress: "12F Tower, Makati",
			primaryCorporateWebsite: "https://republiq.example",
		})
		expect(result.success).toBe(true)
		if (result.success) {
			expect(result.data.whitelistedEmailDomains).toBe("")
		}
	})

	it("guides public email domains out of the optional whitelist", () => {
		const result = EnterpriseApplicationCompanyStepSchema.safeParse({
			registeredCorporateName: "Republiq Creative Creations, Inc.",
			tradeDbaName: "",
			secDtiRegistrationNumber: "CS201234567",
			tin: "123-456-789-000",
			taxRegistrationType: "vat",
			registeredHeadOfficeAddress: "12F Tower, Makati",
			primaryCorporateWebsite: "",
			whitelistedEmailDomains: "@gmail.com, @republiq.example",
		})
		expect(result.success).toBe(false)
		if (!result.success) {
			expect(
				result.error.issues.some(
					issue => issue.message.includes("@gmail.com") && issue.message.includes("do not need")
				)
			).toBe(true)
		}
	})

	it("rejects free-text whitelist values that are not domains", () => {
		const result = EnterpriseApplicationCompanyStepSchema.safeParse({
			registeredCorporateName: "Republiq Creative Creations, Inc.",
			tradeDbaName: "",
			secDtiRegistrationNumber: "CS201234567",
			tin: "123-456-789-000",
			taxRegistrationType: "vat",
			registeredHeadOfficeAddress: "12F Tower, Makati",
			primaryCorporateWebsite: "",
			whitelistedEmailDomains: "asdf, not a domain",
		})
		expect(result.success).toBe(false)
		if (!result.success) {
			expect(result.error.issues.some(issue => issue.message.includes("valid domain"))).toBe(true)
		}
	})
})

describe("EnterpriseApplicationRepresentativesStepSchema", () => {
	it("rejects contact numbers that contain letters", () => {
		const result = EnterpriseApplicationRepresentativesStepSchema.safeParse({
			signatoryFullName: "Jane Doe",
			signatoryCorporateTitle: "CEO",
			signatoryEmail: "jane@acme.example",
			signatoryPhone: "not-a-phone",
			signatoryIdTypeAndNumber: "Passport EB123",
			adminFullName: "John Admin",
			adminCorporateTitle: "IT Director",
			adminEmail: "admin@acme.example",
			adminPhone: "09171234567",
		})
		expect(result.success).toBe(false)
		if (!result.success) {
			expect(
				result.error.issues.some(issue => issue.message.toLowerCase().includes("mobile"))
			).toBe(true)
		}
	})
})

describe("EnterpriseApplicationTrainingStepSchema", () => {
	it("requires a standard slot when option is standard", () => {
		const result = EnterpriseApplicationTrainingStepSchema.safeParse({
			trainingScheduleOption: "standard",
			standardSlotTuesday: false,
			standardSlotThursday: false,
			standardSlotSaturday: false,
			approximateAttendees: "5-10",
		})
		expect(result.success).toBe(false)
	})

	it("requires three custom schedules when option is custom", () => {
		const result = EnterpriseApplicationTrainingStepSchema.safeParse({
			trainingScheduleOption: "custom",
			customSchedule1: "Oct 12 2pm",
			customSchedule2: "",
			customSchedule3: "Oct 16 4pm",
			approximateAttendees: "5-10",
		})
		expect(result.success).toBe(false)
	})
})

describe("CreateEnterpriseApplicationSchema", () => {
	it("requires all document staging ids and terms", () => {
		const result = CreateEnterpriseApplicationSchema.safeParse({
			registeredCorporateName: "Acme Inc.",
			tradeDbaName: "",
			secDtiRegistrationNumber: "CS1",
			tin: "123456789000",
			taxRegistrationType: "non_vat",
			registeredHeadOfficeAddress: "Manila",
			primaryCorporateWebsite: "acme.example",
			whitelistedEmailDomains: "@acme.example",
			signatoryFullName: "Jane Doe",
			signatoryCorporateTitle: "CEO",
			signatoryEmail: "jane@gmail.com",
			signatoryPhone: "+639171234567",
			signatoryIdTypeAndNumber: "Passport EB123",
			adminFullName: "John Admin",
			adminCorporateTitle: "IT Director",
			adminEmail: "admin@gmail.com",
			adminPhone: "+639171234568",
			primaryObjective: "REN for contracts",
			estimatedMonthlyVolume: "50-100",
			deploymentMethods: ["web_platform_only"],
			inHouseLegalTeamStatus: "hybrid_fallback_ondemand",
			trainingScheduleOption: "standard",
			standardSlotTuesday: true,
			standardSlotThursday: false,
			standardSlotSaturday: false,
			customSchedule1: "",
			customSchedule2: "",
			customSchedule3: "",
			approximateAttendees: "8",
			signatureDataUrl: `data:image/png;base64,${"a".repeat(40)}`,
			signatoryPrintedName: "Jane Doe",
			designatedCorporateTitle: "CEO",
			signedAtDate: "2026-09-15",
			acceptedTerms: true,
			documentStagingIds: {
				sec_dti_certificate: "a",
				articles_of_incorporation: "b",
				mayors_business_permit: "c",
				bir_2303: "d",
				secretary_certificate: "e",
				signatory_government_id: "f",
			},
		})
		expect(result.success).toBe(true)
	})

	it("allows final submission without whitelisted email domains", () => {
		const result = CreateEnterpriseApplicationSchema.safeParse({
			registeredCorporateName: "Acme Inc.",
			tradeDbaName: "",
			secDtiRegistrationNumber: "CS1",
			tin: "123456789000",
			taxRegistrationType: "non_vat",
			registeredHeadOfficeAddress: "Manila",
			primaryCorporateWebsite: "acme.example",
			signatoryFullName: "Jane Doe",
			signatoryCorporateTitle: "CEO",
			signatoryEmail: "jane@gmail.com",
			signatoryPhone: "+639171234567",
			signatoryIdTypeAndNumber: "Passport EB123",
			adminFullName: "John Admin",
			adminCorporateTitle: "IT Director",
			adminEmail: "admin@gmail.com",
			adminPhone: "+639171234568",
			primaryObjective: "REN for contracts",
			estimatedMonthlyVolume: "50-100",
			deploymentMethods: ["web_platform_only"],
			inHouseLegalTeamStatus: "hybrid_fallback_ondemand",
			trainingScheduleOption: "standard",
			standardSlotTuesday: true,
			standardSlotThursday: false,
			standardSlotSaturday: false,
			customSchedule1: "",
			customSchedule2: "",
			customSchedule3: "",
			approximateAttendees: "8",
			signatureDataUrl: `data:image/png;base64,${"a".repeat(40)}`,
			signatoryPrintedName: "Jane Doe",
			designatedCorporateTitle: "CEO",
			signedAtDate: "2026-09-15",
			acceptedTerms: true,
			documentStagingIds: {
				sec_dti_certificate: "a",
				articles_of_incorporation: "b",
				mayors_business_permit: "c",
				bir_2303: "d",
				secretary_certificate: "e",
				signatory_government_id: "f",
			},
		})
		expect(result.success).toBe(true)
		if (result.success) {
			expect(result.data.whitelistedEmailDomains).toBe("")
		}
	})
})
