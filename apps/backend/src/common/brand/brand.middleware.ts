import type { IncomingMessage, ServerResponse } from "http"

import { brandById, resolveBrandIdFromHeaders, type Brand } from "./brand"
import { runWithBrand } from "./brand-context"

/**
 * Puts the request's brand in scope for everything it leads to.
 *
 * **Mounted on the HTTP server, not as a Nest middleware** (`bootstrap.ts`), and before
 * the Better Auth handler. The welcome message and the welcome email are raised from a
 * Better Auth session hook, inside that handler — a Nest-level middleware never sees those
 * requests, and the one surface where getting the brand wrong is permanent (it is written
 * into a message row) would have been the one surface this did not cover.
 */
export function createBrandContextMiddleware() {
	return (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
		const brand: Brand = brandById(resolveBrandIdFromHeaders(req.headers))
		// Carried on the request as well, for code that has a request in hand and no reason
		// to reach for the async store.
		;(req as IncomingMessage & { brand?: Brand }).brand = brand
		runWithBrand(brand, next)
	}
}
