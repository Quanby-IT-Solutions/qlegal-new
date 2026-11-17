import { describe, expect, it } from "vitest"

import { brand } from "@/core/brand/brand"

import { brandInitials, QUANBY_LEGAL_SENDER_INITIALS } from "./quanby-legal-messages"

describe("system sender initials", () => {
	it("come from the brand short name", () => {
		expect(brandInitials("Quanby Legal")).toBe("QL")
		expect(brandInitials("Notario.PH")).toBe("NP")
		expect(QUANBY_LEGAL_SENDER_INITIALS).toBe(brandInitials(brand.shortName))
	})
})
