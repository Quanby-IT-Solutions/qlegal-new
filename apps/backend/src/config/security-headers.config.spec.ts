import { readFileSync } from "node:fs"
import path from "node:path"

/**
 * `WN-223` — API responses must not be storable.
 *
 * They carried no `Cache-Control` while Express added an `ETag`, which is a response a
 * browser may reuse. Safari did: the meeting screen kept rendering a pre-plot signer
 * payload out of its own cache while the database held the plotted timestamp.
 */
describe("API cache headers", () => {
	const config = readFileSync(
		path.join(__dirname, "security-headers.config.ts"),
		"utf8"
	)

	it("sends no-store on API responses", () => {
		expect(config).toContain('res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate")')
	})

	it("scopes the header to the API prefix", () => {
		// Swagger's own assets and the health probe are public and should stay cacheable.
		expect(config).toContain('req.path.startsWith("/api/")')
	})

	it("registers the middleware alongside the other security headers", () => {
		// Registered in `configureSecurityHeaders`, which bootstrap already calls before the
		// routes are mounted — a header added after the response is sent does nothing.
		const fn = config.slice(config.indexOf("export function configureSecurityHeaders"))
		expect(fn).toContain("app.use(noStoreForApiResponses)")
	})
})
