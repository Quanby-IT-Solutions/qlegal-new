import {
	formatEnpProfileOnlyLocation,
	formatPhilippinesLocation,
	resolveNotarizationLocationsForAppointments,
} from "./resolve-notarization-location"

const mockLoaders = {
	sessions: new Map<string, string>(),
	uploads: new Map<string, { payload: unknown; occurredAt: Date }[]>(),
	profiles: new Map<string, string>(),
}
const mockAppointments: Record<string, unknown>[] = []

jest.mock("@/common/database/database.client", () => ({
	db: { select: () => ({ from: () => ({ where: () => Promise.resolve(mockAppointments) }) }) },
}))
jest.mock("@repo/db/schema", () => ({
	appointments: {
		id: "id",
		clientUserId: "clientUserId",
		enpUserId: "enpUserId",
		scheduledAt: "s",
	},
}))
jest.mock("@/modules/v1/sessions/lib/resolve-party-location", () => ({
	...jest.requireActual("@/modules/v1/sessions/lib/resolve-party-location"),
	loadSessionLocationAddresses: async () => mockLoaders.sessions,
	loadUploadLocationRows: async () => mockLoaders.uploads,
	// `profiles` holds raw enp_profiles.city_province values; the address goes through the real builder.
	loadEnpProfileAddresses: async () => {
		const { profileAddressFromCityProvince } = jest.requireActual(
			"@/modules/v1/sessions/lib/resolve-party-location"
		)
		const out = new Map<string, string>()
		for (const [userId, city] of mockLoaders.profiles) {
			const address = profileAddressFromCityProvince(city)
			if (address) out.set(userId, address)
		}
		return out
	},
}))
jest.mock("@/modules/v1/sessions/lib/upload-location-guard", () => ({
	UPLOAD_LOCATION_AUDIT_EVENT: "upload_location_verify",
}))

const DAY = 24 * 60 * 60 * 1000
const scheduledAt = new Date("2026-11-13T02:00:00.000Z")

function uploadAudit(address: string, ageMs: number) {
	return {
		payload: { allowed: true, details: { formattedAddress: address } },
		occurredAt: new Date(scheduledAt.getTime() - ageMs),
	}
}

describe("registry column 10 (location of parties)", () => {
	beforeEach(() => {
		mockLoaders.sessions = new Map()
		mockLoaders.uploads = new Map()
		mockLoaders.profiles = new Map()
		mockAppointments.length = 0
		mockAppointments.push({
			id: "apt-1",
			clientUserId: "client-1",
			enpUserId: "enp-1",
			scheduledAt,
		})
	})

	const resolve = async () =>
		(await resolveNotarizationLocationsForAppointments(["apt-1"])).get("apt-1")

	it("renders both parties' session locations", async () => {
		mockLoaders.sessions.set("apt-1:client-1", "Cebu City")
		mockLoaders.sessions.set("apt-1:enp-1", "Makati")
		await expect(resolve()).resolves.toBe(
			"Within the Philippines — Principal: Cebu City; ENP: Makati"
		)
	})

	it("falls back to the client's recent upload location when location was denied in the session", async () => {
		mockLoaders.uploads.set("client-1", [uploadAudit("Davao City", 2 * DAY)])
		mockLoaders.sessions.set("apt-1:enp-1", "Makati")
		await expect(resolve()).resolves.toBe(
			"Within the Philippines — Principal: Davao City; ENP: Makati"
		)
	})

	it("ignores a stale upload location", async () => {
		mockLoaders.uploads.set("client-1", [uploadAudit("Davao City", 30 * DAY)])
		mockLoaders.sessions.set("apt-1:enp-1", "Makati")
		await expect(resolve()).resolves.toBe("Within the Philippines (Makati)")
	})

	it.each([
		["Makati", "Within the Philippines (ENP: Makati)"],
		["Makati, Philippines", "Within the Philippines (ENP: Makati)"],
		["Makati, Philippines, Philippines", "Within the Philippines (ENP: Makati)"],
		["Makati, Metro Manila, Philippines", "Within the Philippines (ENP: Makati, Metro Manila)"],
		["makati, philippines", "Within the Philippines (ENP: makati)"],
	])(
		"profile city_province %j renders exactly %j (real builder, then column 10 formatter)",
		async (cityProvince, expected) => {
			mockLoaders.profiles.set("enp-1", cityProvince)
			await expect(resolve()).resolves.toBe(expected)
		}
	)

	it("does not say the country twice, whatever the casing or spacing of the profile address", () => {
		expect(formatEnpProfileOnlyLocation("Makati, Philippines")).toBe(
			"Within the Philippines (ENP: Makati)"
		)
		expect(formatEnpProfileOnlyLocation("Makati, Philippines, Philippines")).toBe(
			"Within the Philippines (ENP: Makati)"
		)
		expect(formatEnpProfileOnlyLocation("Makati, Metro Manila, philippines ")).toBe(
			"Within the Philippines (ENP: Makati, Metro Manila)"
		)
		expect(formatEnpProfileOnlyLocation("Makati")).toBe("Within the Philippines (ENP: Makati)")
		expect(formatEnpProfileOnlyLocation("Philippines")).toBe(
			"Within the Philippines (ENP: Philippines)"
		)
	})

	it("renders nothing when every tier is missing for both parties", async () => {
		await expect(resolve()).resolves.toBeUndefined()
	})

	it("formats one-sided and identical locations", () => {
		expect(formatPhilippinesLocation("Cebu", null)).toBe("Within the Philippines (Cebu)")
		expect(formatPhilippinesLocation("Cebu", "Cebu")).toBe("Within the Philippines (Cebu)")
		expect(formatPhilippinesLocation(null, null)).toBeNull()
	})
})
