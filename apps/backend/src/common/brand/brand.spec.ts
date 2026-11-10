import { BRAND_HEADER, brandById, resolveBrandIdFromHeaders } from "./brand"
import { currentBrand, currentBrandOrNull, runWithBrand } from "./brand-context"

// The context module reaches the database for the stamped fallback; these cases are about
// headers and scope, and the client's env validation has no business booting for them.
jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), update: jest.fn() },
}))
jest.mock("@repo/db/schema", () => ({ users: { id: "id", signupBrand: "signup_brand" } }))

/**
 * SET-3 — NotarioPH is a white label of the same product: one codebase, one database, two
 * front doors. `users.email` is unique across that database, so a person has one account
 * with two doors and nothing on the row says which brand they are in. The brand is a
 * property of the request.
 */
describe("brand resolution", () => {
	it("believes a client that declares its brand", () => {
		// A phone has no Origin worth reading, which is why the header exists.
		expect(resolveBrandIdFromHeaders({ [BRAND_HEADER]: "notarioph" })).toBe("notarioph")
	})

	it("reads the origin a browser came from", () => {
		expect(resolveBrandIdFromHeaders({ origin: "https://notario.ph" })).toBe("notarioph")
		expect(resolveBrandIdFromHeaders({ origin: "https://app.qlegal.ph" })).toBe("qlegal")
	})

	it("falls back through referer, forwarded host and host", () => {
		expect(resolveBrandIdFromHeaders({ referer: "https://notario.ph/sign-in" })).toBe("notarioph")
		expect(resolveBrandIdFromHeaders({ "x-forwarded-host": "merged-notarioph.quanbyit.com" })).toBe(
			"notarioph"
		)
		expect(resolveBrandIdFromHeaders({ host: "staging.qlegal.ph:3001" })).toBe("qlegal")
	})

	it("prefers the declared brand over the host it arrived on", () => {
		// The native client is the authority on itself; the host may be a shared API domain.
		expect(resolveBrandIdFromHeaders({ [BRAND_HEADER]: "notarioph", host: "api.qlegal.ph" })).toBe(
			"notarioph"
		)
	})

	it("answers null when nothing says, so callers can tell silence from QLegal", () => {
		expect(resolveBrandIdFromHeaders({})).toBeNull()
		expect(resolveBrandIdFromHeaders({ origin: "https://example.com" })).toBeNull()
		// An unlabelled request still renders as something.
		expect(brandById(null).id).toBe("qlegal")
	})

	it("presents the white label as a lockup and reads short inline", () => {
		// "Welcome to Notario.PH by Qlegal" introduces the brand; "Your Notario.PH login code"
		// is the same brand said inside a sentence, where the lockup would be said three
		// times in a paragraph.
		expect(brandById("notarioph").name).toBe("Notario.PH by Qlegal")
		expect(brandById("notarioph").notarialFacility).toBe("Notario.PH by Qlegal")
		expect(brandById("notarioph").accreditedFacility).toBe("Qlegal")
		expect(brandById("qlegal").accreditedFacility).toBe("QLegal")
		expect(brandById("qlegal").notarialFacility).toBe("QLegal")
		expect(brandById("notarioph").shortName).toBe("Notario.PH")
		expect(brandById("notarioph").emailFromName).toBe("Notario.PH")
		expect(brandById("notarioph").supportHours).toBe("24/7")
		expect(brandById("qlegal").supportHours).toBe("Mon – Fri, 8:00 AM – 5:00 PM")
		// The brand with no lockup uses one word for both.
		expect(brandById("qlegal").name).toBe(brandById("qlegal").shortName)
	})

	it("keeps the operator constant across the white label", () => {
		// The product's name changes; who runs it does not — terms, receipts and anything
		// printed on a notarized document still have to name the operator.
		expect(brandById("notarioph").operator).toBe(brandById("qlegal").operator)
		expect(brandById("notarioph").operator).toBe("Quanby Legal")
	})
})

describe("the brand in scope", () => {
	it("is visible to everything the request leads to", async () => {
		const seen = await runWithBrand(brandById("notarioph"), async () => {
			// A fire-and-forget continuation still inherits the store — which is how the
			// welcome message, raised from a Better Auth session hook, knows its brand.
			await Promise.resolve()
			return currentBrand().shortName
		})
		expect(seen).toBe("Notario.PH")
	})

	it("does not leak out of the request that set it", async () => {
		// `run`, never `enterWith`: a brand that outlives its request is read by whatever
		// work happens to continue on the same context next.
		await runWithBrand(brandById("notarioph"), async () => undefined)
		expect(currentBrandOrNull()).toBeNull()
		expect(currentBrand().id).toBe("qlegal")
	})
})
