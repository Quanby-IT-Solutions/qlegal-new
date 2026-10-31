import type { EsnappedPage } from "./esnapped-products"
import { esnappedRequest, type EsnappedCredentials } from "./esnapped.client"

export type EsnappedAddress = {
	address1: string
	address2?: string
	countryCode: string
}

export type EsnappedCustomer = {
	id: string
	type: "B2B" | "B2C"
	firstName: string
	lastName: string
	companyName?: string | null
	email: string
	mobile?: string | null
	tin?: string | null
	billing?: EsnappedAddress | null
	delivery?: EsnappedAddress | null
	createdAt?: string
	updatedAt?: string
}

export type EsnappedCustomerWrite = {
	type: "B2B" | "B2C"
	firstName: string
	lastName: string
	companyName?: string
	email: string
	mobile?: string
	tin?: string
	billing: EsnappedAddress
	delivery?: EsnappedAddress
}

function customerPath(id: string): string {
	return `/api/v1/customers/${encodeURIComponent(id)}`
}

/** GET /api/v1/customers — customers belonging to the authenticated merchant. */
export function listEsnappedCustomers(
	creds: EsnappedCredentials,
	query: { page?: number; size?: number; search?: string } = {}
): Promise<EsnappedPage<EsnappedCustomer>> {
	const params = new URLSearchParams()
	params.set("page", String(query.page ?? 0))
	params.set("size", String(query.size ?? 20))
	if (query.search?.trim()) params.set("search", query.search.trim())
	return esnappedRequest(creds, "GET", `/api/v1/customers?${params.toString()}`)
}

/** POST /api/v1/customers. Billing address is required. */
export function createEsnappedCustomer(
	creds: EsnappedCredentials,
	body: EsnappedCustomerWrite
): Promise<EsnappedCustomer> {
	return esnappedRequest(creds, "POST", "/api/v1/customers", { body })
}

/** GET /api/v1/customers/{id}. Another merchant's id is 404. */
export function getEsnappedCustomer(
	creds: EsnappedCredentials,
	customerId: string
): Promise<EsnappedCustomer> {
	return esnappedRequest(creds, "GET", customerPath(customerId))
}

/** PUT /api/v1/customers/{id} — full replacement. The portal has no PATCH. */
export function updateEsnappedCustomer(
	creds: EsnappedCredentials,
	customerId: string,
	body: EsnappedCustomerWrite
): Promise<EsnappedCustomer> {
	return esnappedRequest(creds, "PUT", customerPath(customerId), { body })
}
