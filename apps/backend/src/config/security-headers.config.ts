import type { INestApplication } from "@nestjs/common"
import type { NextFunction, Request, Response } from "express"
import helmet from "helmet"

export function configureSecurityHeaders(app: INestApplication): void {
	app.use(
		helmet({
			contentSecurityPolicy: false,
			crossOriginEmbedderPolicy: false,
			frameguard: { action: "deny" },
			hsts: {
				maxAge: 63_072_000,
				includeSubDomains: true,
				preload: true,
			},
			noSniff: true,
			referrerPolicy: { policy: "strict-origin-when-cross-origin" },
		})
	)
	app.use(noStoreForApiResponses)
}

/**
 * Every API response is per-user and must never be served from a cache (`WN-223`).
 *
 * **Responses carried no `Cache-Control` at all, and Express adds an `ETag`.** A GET with a
 * validator and no freshness directive is one a browser may store and reuse, and Safari
 * does: the meeting screen re-read `GET …/documents/{id}/signers` after plotting and kept
 * being handed the *pre-plot* body out of Safari's own cache, so `plotCompletedAt` stayed
 * null on screen while the database held a timestamp. `Plot Signature Fields` never went
 * away no matter how many times the page was reloaded, because every reload asked the same
 * URL and Safari answered it locally. Chrome revalidates in the same situation, which is
 * why this only ever reproduced in one browser.
 *
 * **It is also the correct header on its own merits.** These responses carry signer
 * identities, notarisation state and document passwords; leaving them storable puts that on
 * disk in the browser cache and permits any intermediary to hold a copy. `no-store` is what
 * private authenticated data should have said from the beginning.
 *
 * Applied as middleware so an individual route can still override it — a handler's own
 * `@Header("Cache-Control", …)` runs later and wins.
 */
function noStoreForApiResponses(req: Request, res: Response, next: NextFunction): void {
	// Scoped to the API prefix. Anything else this process serves — Swagger's assets, the
	// health probe — is public and unchanged by this.
	if (req.path.startsWith("/api/")) {
		res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate")
		res.setHeader("Pragma", "no-cache")
	}
	next()
}
