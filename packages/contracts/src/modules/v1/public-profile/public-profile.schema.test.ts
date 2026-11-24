import { describe, expect, it } from "vitest"

import { v1Contract } from "../v1.contract"
import {
	GetPublicProfileInputSchema,
	PUBLIC_PROFILE_ID_PATTERN,
	PUBLIC_PROFILE_NOT_FOUND_MESSAGE,
	PublicProfileOnlineSchema,
	PublicProfileSchema,
} from "./public-profile.schema"

const enp = {
	id: "usr_8Hk2xP4qLm9Z",
	displayName: "Atty. Maria Reyes",
	kind: "enp",
	photoUrl: "/api/v1/profile-photos/5f1c1c0e-5a56-4b8e-9f43-0f1a2b3c4d5e",
	city: "Quezon City, Metro Manila",
	bionote: "Electronic Notary Public serving Metro Manila.",
	offers: { notarization: true, consultation: true },
	commission: { validUntil: "2028-03-31T00:00:00.000Z" },
	isOnline: false,
} as const

describe("PublicProfileSchema (public page allow-list)", () => {
	it("accepts the allow-listed shape for an ENP and for a lawyer", () => {
		expect(PublicProfileSchema.parse(enp)).toEqual(enp)
		const lawyer = {
			...enp,
			kind: "lawyer",
			offers: { notarization: false, consultation: true },
			commission: null,
			photoUrl: null,
		}
		expect(PublicProfileSchema.parse(lawyer)).toEqual(lawyer)
	})

	it("pins the exact key set", () => {
		expect(Object.keys(PublicProfileSchema.shape).toSorted()).toEqual([
			"bionote",
			"city",
			"commission",
			"displayName",
			"id",
			"isOnline",
			"kind",
			"offers",
			"photoUrl",
		])
	})

	it.each([
		"email",
		"phone",
		"phoneE164",
		"baseFee",
		"directoryBaseFeePhp",
		"npnCommissionNo",
		"rating",
		"reviewCount",
		"notaryAddress",
		"coverUrl",
	])("rejects an extra top-level key: %s", key => {
		expect(PublicProfileSchema.safeParse({ ...enp, [key]: "x" }).success).toBe(false)
	})

	it("rejects extra keys nested in offers and commission (no commission number)", () => {
		expect(
			PublicProfileSchema.safeParse({ ...enp, commission: { validUntil: "x", number: "N-1" } })
				.success
		).toBe(false)
		expect(
			PublicProfileSchema.safeParse({ ...enp, offers: { ...enp.offers, fee: 250 } }).success
		).toBe(false)
	})

	it("only knows enp or lawyer as a kind", () => {
		expect(PublicProfileSchema.safeParse({ ...enp, kind: "client" }).success).toBe(false)
	})
})

describe("publicProfile.get input and route", () => {
	it("does not validate the id shape, so a malformed id cannot answer differently from an unknown one", () => {
		expect(GetPublicProfileInputSchema.safeParse({ id: "../../etc/passwd" }).success).toBe(true)
		expect(GetPublicProfileInputSchema.safeParse({ id: "" }).success).toBe(true)
	})

	it("exposes the id pattern the handler enforces", () => {
		expect(PUBLIC_PROFILE_ID_PATTERN.test("usr_8Hk2xP4qLm9Z")).toBe(true)
		expect(PUBLIC_PROFILE_ID_PATTERN.test("a/b")).toBe(false)
		expect(PUBLIC_PROFILE_ID_PATTERN.test("")).toBe(false)
		expect(PUBLIC_PROFILE_ID_PATTERN.test("x".repeat(129))).toBe(false)
	})

	it("is registered on the v1 contract as an anonymous GET", () => {
		const route = (v1Contract as any).publicProfile.get["~orpc"].route
		expect(route.method).toBe("GET")
		expect(route.path).toBe("/v1/public-profile/{id}")
	})

	it("uses one fixed not-found message that states no reason", () => {
		expect(PUBLIC_PROFILE_NOT_FOUND_MESSAGE).toBe("This page isn't available.")
		expect(PUBLIC_PROFILE_NOT_FOUND_MESSAGE.toLowerCase()).not.toMatch(
			/firm|deleted|suspend|expired|hidden|banned/
		)
	})
})

describe("publicProfile.online (slim badge contract)", () => {
	it("is exactly { isOnline: boolean }", () => {
		expect(Object.keys(PublicProfileOnlineSchema.shape)).toEqual(["isOnline"])
		expect(PublicProfileOnlineSchema.parse({ isOnline: true })).toEqual({ isOnline: true })
		expect(PublicProfileOnlineSchema.safeParse({}).success).toBe(false)
		expect(PublicProfileOnlineSchema.safeParse({ isOnline: "yes" }).success).toBe(false)
	})

	it.each(["lastSeenAt", "displayName", "id", "email"])("rejects an extra key (%s)", key => {
		expect(PublicProfileOnlineSchema.safeParse({ isOnline: true, [key]: "x" }).success).toBe(false)
	})

	it("is an anonymous GET on its own path, taking the same input and error rules as get", () => {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any -- reading the contract's internals
		const procedures = (v1Contract as any).publicProfile
		const online = procedures.online["~orpc"]
		expect(online.route.method).toBe("GET")
		expect(online.route.path).toBe("/v1/public-profile/{id}/online")
		expect(online.inputSchema).toBe(procedures.get["~orpc"].inputSchema)
		expect(online.outputSchema).toBe(PublicProfileOnlineSchema)
		expect(online.route.spec({}).security).toEqual([])
	})
})
