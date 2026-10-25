import { describe, expect, it } from "vitest"

import { EnterpriseRegistrationContent } from "@/features/enterprise-registration/components/enterprise-registration-content"

import BusinessRegisterPage, { metadata } from "./page"

describe("BusinessRegisterPage", () => {
	it("opens public enterprise registration instead of redirecting to sign-in or sales", () => {
		expect(BusinessRegisterPage().type).toBe(EnterpriseRegistrationContent)
		expect(metadata.title).toBe("Enterprise Account Registration")
	})
})
