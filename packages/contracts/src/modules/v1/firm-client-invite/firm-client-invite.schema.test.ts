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
			needsPassword: false,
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
			needsPassword: true,
		})
		expect(parsed.kind).toBe("qr")
		expect(parsed.email).toBeNull()
	})
})

describe("FirmClientInviteAcceptSchema", () => {
	it("allows QR joins to send an email", () => {
		const parsed = FirmClientInviteAcceptSchema.parse({
			token: "qr-token-value",
			email: "client@firm.ph",
			password: "password1",
			name: "Maria",
		})
		expect(parsed.email).toBe("client@firm.ph")
	})
})

describe("FirmClientJoinLinkSchema", () => {
	it("requires a join URL", () => {
		const parsed = FirmClientJoinLinkSchema.parse({
			inviteUrl: "http://localhost:3001/join/firm/abc12345",
			orgName: "Armando",
		})
		expect(parsed.orgName).toBe("Armando")
	})
})
