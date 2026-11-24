import { describe, expect, it } from "vitest"

import {
	PartnerLinkConfirmSchema,
	PartnerLinkCreateSchema,
	PartnerLinkRequestSchema,
} from "./partner-linking.schema.js"

const id = "d58e0212-75c8-4c72-8d74-5cffd736e001"
const input = {
	externalOrganizationId: "digiplus",
	externalUserId: "dms-1",
	externalUserName: "DMS User",
	externalUserEmail: "dms@example.test",
	externalActorId: "admin-1",
	nphEmail: "NPH@example.test",
	idempotencyKey: id,
}

describe("partner linking contracts", () => {
	it("normalizes lookup email but never accepts a caller-selected NPH account ID", () => {
		const parsed = PartnerLinkCreateSchema.parse({
			...input,
			nphUserId: "forged",
			status: "confirmed",
		})
		expect(parsed.nphEmail).toBe("nph@example.test")
		expect(parsed).not.toHaveProperty("nphUserId")
		expect(parsed).not.toHaveProperty("status")
	})
	it("requires stable organization and user identity, and an idempotency UUID", () => {
		for (const field of [
			"externalOrganizationId",
			"externalUserId",
			"externalActorId",
			"idempotencyKey",
		])
			expect(PartnerLinkCreateSchema.safeParse({ ...input, [field]: "" }).success).toBe(false)
	})
	it("normalizes entered codes and bounds their size", () => {
		expect(
			PartnerLinkConfirmSchema.parse({ id, idempotencyKey: id, code: " 23456789ab " }).code
		).toBe("23456789AB")
		expect(
			PartnerLinkConfirmSchema.safeParse({ id, idempotencyKey: id, code: "a".repeat(65) }).success
		).toBe(false)
	})
	it("excludes credentials and target identity from the pending-request response", () => {
		const result = PartnerLinkRequestSchema.parse({
			id,
			status: "pending",
			consentUrl: `https://nph.example.test/connect/dms/${id}`,
			expiresAt: "2026-11-13T01:00:00.000Z",
			connectionId: null,
			userToken: "secret",
			nphUserId: "user-1",
			codeHash: "secret",
		})
		expect(Object.keys(result).sort()).toEqual([
			"connectionId",
			"consentUrl",
			"expiresAt",
			"id",
			"status",
		])
	})
})
