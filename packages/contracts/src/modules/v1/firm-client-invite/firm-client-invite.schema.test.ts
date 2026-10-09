import { describe, expect, it } from "vitest"

import {
	FirmClientInviteAcceptSchema,
	FirmClientInviteResolveSchema,
	FirmClientJoinLinkSchema,
} from "./firm-client-invite.schema.js"

describe("FirmClientInviteResolveSchema", () => {
	it("accepts an email invite with a locked address", () => {
		const parsed = FirmClientInviteResolveSchema.parse({
			token: "email-token-value",
			kind: "email",
			email: "client@firm.ph",
			orgName: "Armando",
			photoUrl: null,
		})
		expect(parsed.kind).toBe("email")
		expect(parsed.email).toBe("client@firm.ph")
	})

	it("accepts a reusable QR invite without a locked email", () => {
		const parsed = FirmClientInviteResolveSchema.parse({
			token: "qr-token-value",
			kind: "qr",
			email: null,
			orgName: "Armando",
			photoUrl: null,
		})
		expect(parsed.kind).toBe("qr")
		expect(parsed.email).toBeNull()
	})
})

describe("FirmClientInviteAcceptSchema", () => {
	it("requires first name, last name, and email", () => {
		const parsed = FirmClientInviteAcceptSchema.parse({
			token: "qr-token-value",
			firstName: "Maria",
			lastName: "Santos",
			email: "client@firm.ph",
		})
		expect(parsed.email).toBe("client@firm.ph")
		expect(parsed.firstName).toBe("Maria")
	})
})

describe("FirmClientJoinLinkSchema", () => {
	it("requires a join URL", () => {
		const parsed = FirmClientJoinLinkSchema.parse({
			inviteUrl: "http://localhost:3201/join/firm/abc12345",
			orgName: "Armando",
		})
		expect(parsed.orgName).toBe("Armando")
	})
})
