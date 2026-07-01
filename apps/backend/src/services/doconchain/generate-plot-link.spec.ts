import {
	assertDoconchainEditDraftPlotLink,
} from "./generate-plot-link"

describe("assertDoconchainEditDraftPlotLink", () => {
	const owner = "mavis@example.com"

	it("accepts API plot workspace URLs with token and api=true", () => {
		expect(() =>
			assertDoconchainEditDraftPlotLink(
				"https://stg-app.doconchain.com/VTeWzi9qD9giX9L?token=3HSLP239XR&page=1&email=mavis%40example.com&signer_role=Signer&api=true",
				owner
			)
		).not.toThrow()
	})

	it("rejects enterprise editor URLs without session token", () => {
		expect(() =>
			assertDoconchainEditDraftPlotLink(
				"https://stg-app.doconchain.com/25OqJsFzwi7sKQH?page=1&user_type=ENTERPRISE_API&email=mavis%40example.com&signer_role=Signer",
				owner
			)
		).toThrow(/enterprise project editor without a session token/i)
	})

	it("rejects viewer plot links", () => {
		expect(() =>
			assertDoconchainEditDraftPlotLink(
				"https://stg-app.doconchain.com/abc?token=abc&api=true&signer_role=Viewer&email=mavis%40example.com",
				owner
			)
		).toThrow(/viewer/i)
	})
})
