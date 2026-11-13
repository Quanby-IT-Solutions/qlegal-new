import {
	addressFromLocationAudit,
	endsWithPhilippines,
	loadEnpProfileAddresses,
	pickRecentUploadAddress,
	profileAddressFromCityProvince,
	resolvePartyLocation,
	stripTrailingPhilippines,
	UPLOAD_LOCATION_FALLBACK_GRACE_AFTER_HOURS,
	UPLOAD_LOCATION_FALLBACK_MAX_AGE_DAYS,
} from "./resolve-party-location"

const mockProfileRows: { userId: string; cityProvince: string | null }[] = []
jest.mock("@/common/database/database.client", () => ({
	db: { select: () => ({ from: () => ({ where: () => Promise.resolve(mockProfileRows) }) }) },
}))
jest.mock("./upload-location-guard", () => ({
	UPLOAD_LOCATION_AUDIT_EVENT: "upload_location_verify",
}))

const DAY = 24 * 60 * 60 * 1000
const HOUR = 60 * 60 * 1000
const session = new Date("2026-11-13T02:00:00.000Z")

function audit(address: string | null, occurredAt: Date, allowed = true) {
	return { payload: { allowed, details: { formattedAddress: address } }, occurredAt }
}

describe("resolvePartyLocation tiers", () => {
	it("uses the session location first, even when upload and profile addresses exist", () => {
		expect(
			resolvePartyLocation({
				sessionAddress: "Makati, Metro Manila",
				uploadRows: [audit("Cebu City", new Date(session.getTime() - DAY))],
				reference: session,
				profileAddress: "Davao, Philippines",
			})
		).toEqual({ address: "Makati, Metro Manila", source: "session" })
	})

	it("falls back to a recent upload location when there is no session location", () => {
		expect(
			resolvePartyLocation({
				sessionAddress: null,
				uploadRows: [audit("Cebu City", new Date(session.getTime() - 2 * DAY))],
				reference: session,
				profileAddress: "Davao, Philippines",
			})
		).toEqual({ address: "Cebu City", source: "upload" })
	})

	it("falls back to the ENP profile address when there is neither", () => {
		expect(
			resolvePartyLocation({
				sessionAddress: undefined,
				uploadRows: [],
				reference: session,
				profileAddress: "Davao, Philippines",
			})
		).toEqual({ address: "Davao, Philippines", source: "profile" })
	})

	it("ignores a stale upload audit and uses the profile address", () => {
		const stale = audit(
			"Cebu City",
			new Date(session.getTime() - (UPLOAD_LOCATION_FALLBACK_MAX_AGE_DAYS * DAY + HOUR))
		)
		expect(
			resolvePartyLocation({
				sessionAddress: null,
				uploadRows: [stale],
				reference: session,
				profileAddress: "Davao, Philippines",
			})
		).toEqual({ address: "Davao, Philippines", source: "profile" })
	})

	it("returns null when a stale upload audit is all there is and the party has no profile address", () => {
		const stale = audit("Cebu City", new Date(session.getTime() - 30 * DAY))
		expect(
			resolvePartyLocation({ sessionAddress: null, uploadRows: [stale], reference: session })
		).toBeNull()
	})

	it("treats a blank session address as missing", () => {
		expect(
			resolvePartyLocation({
				sessionAddress: "   ",
				uploadRows: [audit("Cebu City", session)],
				reference: session,
			})
		).toEqual({ address: "Cebu City", source: "upload" })
	})
})

describe("upload audit recency window", () => {
	it("is seven days before the session", () => {
		expect(UPLOAD_LOCATION_FALLBACK_MAX_AGE_DAYS).toBe(7)
	})

	it("accepts a row exactly at the window edge and rejects one just past it", () => {
		const edge = audit("Edge", new Date(session.getTime() - 7 * DAY))
		const past = audit("Past", new Date(session.getTime() - 7 * DAY - 1))
		expect(pickRecentUploadAddress([edge], session)).toBe("Edge")
		expect(pickRecentUploadAddress([past], session)).toBeNull()
	})

	it("ignores a verification made after the session day", () => {
		const late = audit(
			"Later",
			new Date(session.getTime() + UPLOAD_LOCATION_FALLBACK_GRACE_AFTER_HOURS * HOUR + 1)
		)
		const within = audit("Same day", new Date(session.getTime() + 2 * HOUR))
		expect(pickRecentUploadAddress([late], session)).toBeNull()
		expect(pickRecentUploadAddress([within], session)).toBe("Same day")
	})

	it("picks the newest in-window allowed row with an address, skipping blocked and address-less ones", () => {
		const rows = [
			audit("Blocked", new Date(session.getTime() - HOUR), false),
			audit(null, new Date(session.getTime() - 2 * HOUR)),
			audit("Newest good", new Date(session.getTime() - 3 * HOUR)),
			audit("Older good", new Date(session.getTime() - 3 * DAY)),
		]
		expect(pickRecentUploadAddress(rows, session)).toBe("Newest good")
		expect(pickRecentUploadAddress([...rows].reverse(), session)).toBe("Newest good")
	})
})

describe("address helpers", () => {
	it("reads only allowed rows with a non-blank formatted address", () => {
		expect(addressFromLocationAudit({ allowed: true, details: { formattedAddress: " X " } })).toBe(
			"X"
		)
		expect(addressFromLocationAudit({ allowed: false, details: { formattedAddress: "X" } })).toBe(
			null
		)
		expect(addressFromLocationAudit({ allowed: true, details: { formattedAddress: " " } })).toBe(
			null
		)
		expect(addressFromLocationAudit(null)).toBeNull()
	})

	it("builds the profile address the jurat stamp already used", () => {
		expect(profileAddressFromCityProvince("Makati, Metro Manila")).toBe(
			"Makati, Metro Manila, Philippines"
		)
		expect(profileAddressFromCityProvince("  ")).toBeNull()
		expect(profileAddressFromCityProvince(null)).toBeNull()
	})

	it.each([
		["Makati", "Makati, Philippines"],
		["Makati, Philippines", "Makati, Philippines"],
		["  Makati, Philippines  ", "Makati, Philippines"],
		["makati, philippines", "makati, philippines"],
		["Makati, PHILIPPINES.", "Makati, PHILIPPINES."],
		["Makati, Metro Manila, Philippines,", "Makati, Metro Manila, Philippines,"],
		["Makati Philippines", "Makati Philippines"],
		["Philippines", "Philippines"],
	])("never doubles the country: %j -> %j", (input, expected) => {
		expect(profileAddressFromCityProvince(input)).toBe(expected)
	})

	it("detects the country last, ignoring case, whitespace and trailing punctuation", () => {
		expect(endsWithPhilippines("Makati, Philippines")).toBe(true)
		expect(endsWithPhilippines("makati, PHILIPPINES . ")).toBe(true)
		expect(endsWithPhilippines("Philippines Avenue, Makati")).toBe(false)
		expect(endsWithPhilippines("Makati")).toBe(false)
	})

	it.each([
		["Makati", "Makati"],
		["Makati, Philippines", "Makati"],
		["Makati, Philippines, Philippines", "Makati"],
		["Makati, Philippines , philippines.", "Makati"],
		["Makati, Metro Manila, Philippines", "Makati, Metro Manila"],
		["makati, philippines", "makati"],
		["Philippines", "Philippines"],
		["Philippines, Philippines", "Philippines"],
		["Philippines Avenue, Makati", "Philippines Avenue, Makati"],
	])("strips every trailing country: %j -> %j", (input, expected) => {
		expect(stripTrailingPhilippines(input)).toBe(expected)
	})
})

describe("loadEnpProfileAddresses (real loader path)", () => {
	it("builds one address per user without ever doubling the country", async () => {
		mockProfileRows.length = 0
		mockProfileRows.push(
			{ userId: "u1", cityProvince: "Makati" },
			{ userId: "u2", cityProvince: "Makati, Philippines" },
			{ userId: "u3", cityProvince: "Makati, Metro Manila, Philippines" },
			{ userId: "u4", cityProvince: "makati, philippines" },
			{ userId: "u5", cityProvince: "   " },
			{ userId: "u6", cityProvince: null }
		)
		const loaded = await loadEnpProfileAddresses(["u1", "u2", "u3", "u4", "u5", "u6"])
		expect([...loaded.entries()]).toEqual([
			["u1", "Makati, Philippines"],
			["u2", "Makati, Philippines"],
			["u3", "Makati, Metro Manila, Philippines"],
			["u4", "makati, philippines"],
		])
	})
})
