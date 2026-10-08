import { describe, expect, it, vi } from "vitest"

import { ensureGlobalProfileForAuthUser } from "./global-profile.js"

describe("ensureGlobalProfileForAuthUser", () => {
	it("reuses one shared profile for platform user rows with the same normalized email", async () => {
		const existingProfiles = new Map<string, { id: string; normalizedEmail: string }>()
		const profileAccountLinks: Array<{
			globalProfileId: string
			providerId: string
			accountId: string
		}> = []
		const usersUpdated: Array<{ userId: string; globalProfileId: string }> = []
		const db = {
			async findGlobalProfileByNormalizedEmail(normalizedEmail: string) {
				return existingProfiles.get(normalizedEmail) ?? null
			},
			async createGlobalProfile(data: { normalizedEmail: string }) {
				const profile = { id: "global-profile-1", normalizedEmail: data.normalizedEmail }
				existingProfiles.set(data.normalizedEmail, profile)
				return profile
			},
			async updateGlobalProfile() {
				return
			},
			async linkAuthAccount(data: {
				globalProfileId: string
				providerId: string
				accountId: string
			}) {
				profileAccountLinks.push(data)
			},
			async attachUserToGlobalProfile(data: { userId: string; globalProfileId: string }) {
				usersUpdated.push(data)
			},
		}

		const first = await ensureGlobalProfileForAuthUser(db, {
			userId: "qlegal-user",
			email: "User@Example.COM",
			name: "User",
			image: null,
			providerId: "google",
			accountId: "google-subject",
		})
		const second = await ensureGlobalProfileForAuthUser(db, {
			userId: "notario-user",
			email: " user@example.com ",
			name: "User",
			image: null,
			providerId: "google",
			accountId: "google-subject",
		})

		if (!first || !second) throw new Error("Expected global profiles to be returned")
		expect(first.id).toBe("global-profile-1")
		expect(second.id).toBe("global-profile-1")
		expect(profileAccountLinks).toEqual([
			{
				globalProfileId: "global-profile-1",
				providerId: "google",
				accountId: "google-subject",
			},
			{
				globalProfileId: "global-profile-1",
				providerId: "google",
				accountId: "google-subject",
			},
		])
		expect(usersUpdated).toEqual([
			{ userId: "qlegal-user", globalProfileId: "global-profile-1" },
			{ userId: "notario-user", globalProfileId: "global-profile-1" },
		])
	})

	it("does not create a profile for missing emails", async () => {
		const createGlobalProfile = vi.fn()

		await expect(
			ensureGlobalProfileForAuthUser(
				{
					async findGlobalProfileByNormalizedEmail() {
						return null
					},
					createGlobalProfile,
					async updateGlobalProfile() {
						return
					},
					async linkAuthAccount() {
						return
					},
					async attachUserToGlobalProfile() {
						return
					},
				},
				{
					userId: "user-1",
					email: "",
					name: "No Email",
					image: null,
				}
			)
		).resolves.toBeNull()
		expect(createGlobalProfile).not.toHaveBeenCalled()
	})
})
