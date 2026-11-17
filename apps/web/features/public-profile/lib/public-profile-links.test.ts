import { describe, expect, it } from "vitest"

import {
	normalizeSlotParam,
	offeredPurposes,
	parsePublicProfileIntent,
	publicProfileAbsoluteUrl,
	publicProfileBookReturnHref,
	publicProfileMessageAuthPath,
	resolvePublicProfilePurpose,
	stripPublicProfileIntentParams,
} from "./public-profile-links"

const both = { notarization: true, consultation: true }
const lawyer = { notarization: false, consultation: true }
const notarizationOnly = { notarization: true, consultation: false }

describe("public profile links", () => {
	it("sends a guest to sign-in and back to the page with the Message action", () => {
		const href = publicProfileMessageAuthPath("enp_1")
		expect(href).toBe("/login?redirect=%2Fu%2Fenp_1%3Faction%3Dmessage")
		const redirect = new URL(href, "https://x.test").searchParams.get("redirect")
		expect(redirect).toBe("/u/enp_1?action=message")
	})

	it("builds the Book return link with the purpose and the exact slot", () => {
		const href = publicProfileBookReturnHref({
			userId: "enp_1",
			purpose: "notarization",
			scheduledAtIso: "2026-11-17T02:00:00.000Z",
		})
		const url = new URL(href, "https://x.test")
		expect(url.pathname).toBe("/u/enp_1")
		expect(Object.fromEntries(url.searchParams)).toEqual({
			action: "book",
			purpose: "notarization",
			slot: "2026-11-17T02:00:00.000Z",
		})
	})

	it("encodes an id that is not path-safe", () => {
		expect(publicProfileAbsoluteUrl("https://notario.ph/", "a b")).toBe(
			"https://notario.ph/u/a%20b"
		)
	})

	describe("which tab opens first", () => {
		it("is Notarization for an ENP that offers both, with no purpose or an invalid one", () => {
			expect(resolvePublicProfilePurpose(both, undefined)).toBe("notarization")
			expect(resolvePublicProfilePurpose(both, "nonsense")).toBe("notarization")
			expect(resolvePublicProfilePurpose(both, "")).toBe("notarization")
		})
		it("follows ?purpose=consultation when it is offered", () => {
			expect(resolvePublicProfilePurpose(both, "consultation")).toBe("consultation")
		})
		it("ignores a purpose that is not offered", () => {
			expect(resolvePublicProfilePurpose(lawyer, "notarization")).toBe("consultation")
			expect(resolvePublicProfilePurpose(notarizationOnly, "consultation")).toBe("notarization")
		})
		it("lists Notarization first", () => {
			expect(offeredPurposes(both)).toEqual(["notarization", "consultation"])
			expect(offeredPurposes(lawyer)).toEqual(["consultation"])
		})
	})

	describe("return actions", () => {
		const params = (query: string) => new URLSearchParams(query)

		it("reads message", () => {
			expect(parsePublicProfileIntent(params("action=message"), both)).toEqual({
				action: "message",
				purpose: null,
				slot: null,
			})
		})

		it("reads book with a valid purpose and slot", () => {
			expect(
				parsePublicProfileIntent(
					params("action=book&purpose=consultation&slot=2026-11-17T02%3A00%3A00.000Z"),
					both
				)
			).toEqual({ action: "book", purpose: "consultation", slot: "2026-11-17T02:00:00.000Z" })
		})

		it("drops a purpose the professional does not offer (a lawyer never gets notarization)", () => {
			const intent = parsePublicProfileIntent(
				params("action=book&purpose=notarization&slot=2026-11-17T02:00:00.000Z"),
				lawyer
			)
			expect(intent?.purpose).toBeNull()
		})

		it("ignores unknown actions and missing actions", () => {
			expect(parsePublicProfileIntent(params("action=delete"), both)).toBeNull()
			expect(parsePublicProfileIntent(params("purpose=consultation"), both)).toBeNull()
			expect(parsePublicProfileIntent(params(""), both)).toBeNull()
		})

		it("treats a malformed slot as no slot", () => {
			for (const slot of ["", "tomorrow", "2026-13-45T99:00:00Z", "1", "<script>", "2026-11-17"]) {
				expect(normalizeSlotParam(slot)).toBeNull()
			}
			expect(normalizeSlotParam("2026-11-17T10:00:00+08:00")).toBe("2026-11-17T02:00:00.000Z")
			expect(normalizeSlotParam("x".repeat(500))).toBeNull()
		})
	})

	describe("stripping the one-shot params", () => {
		it("removes action and slot, and purpose only when an action was present", () => {
			expect(stripPublicProfileIntentParams("action=book&purpose=consultation&slot=x")).toBe("")
			expect(stripPublicProfileIntentParams("action=message")).toBe("")
		})
		it("keeps a plain ?purpose= and unrelated params", () => {
			expect(stripPublicProfileIntentParams("purpose=consultation")).toBe("purpose=consultation")
			expect(stripPublicProfileIntentParams("action=message&utm=1")).toBe("utm=1")
		})
	})
})
