import { describe, expect, it } from "vitest"

import { DmPeerProfileSchema, DmPeerSchema } from "../messages/messages.schema.js"
import { AdminUpdateUserRoleSchema } from "./admin.schema.js"

describe("T-009 contract changes", () => {
	it("requires expectedCurrentRole on a role change", () => {
		expect(AdminUpdateUserRoleSchema.safeParse({ userId: "u1", role: "admin" }).success).toBe(false)
		expect(
			AdminUpdateUserRoleSchema.parse({
				userId: "u1",
				role: "admin",
				expectedCurrentRole: "lawyer",
			})
		).toEqual({ userId: "u1", role: "admin", expectedCurrentRole: "lawyer" })
	})

	it("lets QChat peers carry no email (a staff member seen by a client)", () => {
		const peer = {
			id: "qlegal-tech-team",
			name: "QLegal Tech Team",
			email: null,
			isVerified: true,
			existingConversationId: null,
			supportTag: "Tech issues",
		}
		expect(DmPeerSchema.parse(peer).email).toBeNull()
		expect(
			DmPeerProfileSchema.parse({
				id: "qlegal-tech-team",
				name: "QLegal Tech Team",
				email: null,
				image: null,
				role: "Admin",
				isVerified: true,
				bio: null,
				joinedAt: "2026-01-01T00:00:00.000Z",
			}).email
		).toBeNull()
	})
})
