import {
	shouldRefreshRegistryExecutedAt,
	shouldSyncRegistryActsFromMeeting,
} from "./registry-executed-at-refresh"

describe("shouldRefreshRegistryExecutedAt", () => {
	it("allows ended and in-session meetings", () => {
		expect(shouldRefreshRegistryExecutedAt("ended")).toBe(true)
		expect(shouldRefreshRegistryExecutedAt("in_session")).toBe(true)
	})

	it("blocks cancelled appointments so reserved book dates stay put", () => {
		expect(shouldRefreshRegistryExecutedAt("cancelled")).toBe(false)
		expect(shouldRefreshRegistryExecutedAt("declined")).toBe(false)
		expect(shouldRefreshRegistryExecutedAt("confirmed")).toBe(false)
		expect(shouldRefreshRegistryExecutedAt("pending")).toBe(false)
		expect(shouldRefreshRegistryExecutedAt("quote_sent")).toBe(false)
	})
})

describe("shouldSyncRegistryActsFromMeeting", () => {
	it("refuses cancelled and declined appointments", () => {
		expect(shouldSyncRegistryActsFromMeeting("cancelled")).toBe(false)
		expect(shouldSyncRegistryActsFromMeeting("declined")).toBe(false)
	})

	it("allows live and ended meetings", () => {
		expect(shouldSyncRegistryActsFromMeeting("ended")).toBe(true)
		expect(shouldSyncRegistryActsFromMeeting("in_session")).toBe(true)
		expect(shouldSyncRegistryActsFromMeeting("confirmed")).toBe(true)
	})
})
