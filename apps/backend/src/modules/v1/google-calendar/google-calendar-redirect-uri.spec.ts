import {
	GOOGLE_CALENDAR_CALLBACK_PATH,
	isLoopbackRedirectUri,
	resolveGoogleCalendarRedirectUri,
} from "./google-calendar-redirect-uri"

describe("google calendar OAuth redirect_uri resolution", () => {
	it("matches the route Nest actually serves", () => {
		// Global prefix "api" (bootstrap.ts) + version "1" + controller path
		// "integrations/google-calendar" + @Get("callback").
		expect(GOOGLE_CALENDAR_CALLBACK_PATH).toBe("/api/v1/integrations/google-calendar/callback")
	})

	it("derives the staging and local URIs that must be registered on the OAuth client", () => {
		expect(
			resolveGoogleCalendarRedirectUri({
				override: undefined,
				publicAppUrl: "https://stg-qlegal-docusign.quanbyit.com",
			})
		).toBe("https://stg-qlegal-docusign.quanbyit.com/api/v1/integrations/google-calendar/callback")

		expect(
			resolveGoogleCalendarRedirectUri({
				override: undefined,
				publicAppUrl: "http://localhost:3201",
			})
		).toBe("http://localhost:3201/api/v1/integrations/google-calendar/callback")
	})

	it("never emits a double slash when the app URL has a trailing slash", () => {
		// Google matches byte-for-byte, so a stray slash is its own redirect_uri_mismatch.
		expect(
			resolveGoogleCalendarRedirectUri({
				override: undefined,
				publicAppUrl: "https://qlegal.quanbyit.com/",
			})
		).toBe("https://qlegal.quanbyit.com/api/v1/integrations/google-calendar/callback")
	})

	it("prefers an explicit override verbatim", () => {
		expect(
			resolveGoogleCalendarRedirectUri({
				override: "https://pinned.example.test/api/v1/integrations/google-calendar/callback",
				publicAppUrl: "https://ignored.example.test",
			})
		).toBe("https://pinned.example.test/api/v1/integrations/google-calendar/callback")
	})

	it("treats a blank or whitespace override as unset", () => {
		for (const override of ["", "   "]) {
			expect(
				resolveGoogleCalendarRedirectUri({ override, publicAppUrl: "https://app.example.test" })
			).toBe("https://app.example.test/api/v1/integrations/google-calendar/callback")
		}
	})

	it("flags loopback hosts, which cannot work in a deployed environment", () => {
		expect(isLoopbackRedirectUri("http://localhost:3201/api/v1/x")).toBe(true)
		expect(isLoopbackRedirectUri("http://127.0.0.1:3201/api/v1/x")).toBe(true)
		expect(isLoopbackRedirectUri("https://stg-qlegal-docusign.quanbyit.com/api/v1/x")).toBe(false)
		expect(isLoopbackRedirectUri("not a url")).toBe(false)
	})
})
