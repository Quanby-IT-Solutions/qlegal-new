import { AsyncLocalStorage } from "node:async_hooks"

import { brandById, type Brand } from "./brand"

/**
 * The brand of the request being served, for the whole async tree under it.
 *
 * **`run`, never `enterWith`.** `enterWith` mutates the current execution context and
 * outlives the call that made it, so one request's brand can be read by the next piece of
 * work that happens to continue on the same context. `run` is scoped to the callback and
 * cannot leak, which is the only form safe to use on a server.
 *
 * Threading a brand argument through every layer would have been the alternative, and it
 * does not survive contact with the code: the welcome message is raised from a Better Auth
 * session hook, three libraries away from anything that has seen an HTTP header.
 */
const brandStore = new AsyncLocalStorage<Brand>()

export function runWithBrand<T>(brand: Brand, callback: () => T): T {
	return brandStore.run(brand, callback)
}

/** The brand being served, or null outside any request. */
export function currentBrandOrNull(): Brand | null {
	return brandStore.getStore() ?? null
}

/**
 * The brand being served, falling back to the default outside a request.
 *
 * Use where a brand is needed and being wrong is cosmetic. Where it is written down —
 * a message, an email — prefer [brandForUser], which asks the account first.
 */
export function currentBrand(): Brand {
	return brandStore.getStore() ?? brandById(null)
}
