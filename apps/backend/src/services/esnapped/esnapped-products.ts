import { esnappedRequest, type EsnappedCredentials } from "./esnapped.client"

export type EsnappedProduct = {
	id: string
	name: string
	referenceId?: string | null
	amount: number
	category?: string | null
}

export type EsnappedProductWrite = {
	name: string
	amount: number
	referenceId?: string
	category?: string
}

export type EsnappedProductPatch = Partial<EsnappedProductWrite>

export type EsnappedPage<T> = {
	data?: T[]
	page?: number
	size?: number
	totalElements?: number
	totalPages?: number
	hasNext?: boolean
	hasPrevious?: boolean
}

function productPath(id: string): string {
	return `/api/v1/products/${encodeURIComponent(id)}`
}

/** GET /api/v1/products — products belonging to the authenticated merchant. */
export function listEsnappedProducts(
	creds: EsnappedCredentials,
	query: { page?: number; size?: number } = {}
): Promise<EsnappedPage<EsnappedProduct>> {
	const page = query.page ?? 0
	const size = query.size ?? 20
	return esnappedRequest(creds, "GET", `/api/v1/products?page=${page}&size=${size}`)
}

/** POST /api/v1/products. `referenceId` and `category` are optional on the portal. */
export function createEsnappedProduct(
	creds: EsnappedCredentials,
	body: EsnappedProductWrite
): Promise<EsnappedProduct> {
	return esnappedRequest(creds, "POST", "/api/v1/products", { body })
}

/** GET /api/v1/products/{id}. Another merchant's id is 404. */
export function getEsnappedProduct(
	creds: EsnappedCredentials,
	productId: string
): Promise<EsnappedProduct> {
	return esnappedRequest(creds, "GET", productPath(productId))
}

/** PUT /api/v1/products/{id} — full replacement. `name` and `amount` are required. */
export function updateEsnappedProduct(
	creds: EsnappedCredentials,
	productId: string,
	body: EsnappedProductWrite
): Promise<EsnappedProduct> {
	return esnappedRequest(creds, "PUT", productPath(productId), { body })
}

/** PATCH /api/v1/products/{id} — only the supplied fields change. */
export function patchEsnappedProduct(
	creds: EsnappedCredentials,
	productId: string,
	body: EsnappedProductPatch
): Promise<EsnappedProduct> {
	return esnappedRequest(creds, "PATCH", productPath(productId), { body })
}
