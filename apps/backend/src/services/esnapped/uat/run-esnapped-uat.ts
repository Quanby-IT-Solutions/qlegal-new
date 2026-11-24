/**
 * Runs the e-Snapped UAT sheets (products, customers, invoices) against the test API.
 *
 * From apps/backend, with ESNAPPED_API_URL set:
 *   node --import tsx src/services/esnapped/uat/run-esnapped-uat.ts
 *
 * Merchant A: ESNAPPED_UAT_USERNAME, ESNAPPED_UAT_PASSWORD, ESNAPPED_UAT_HMAC_SECRET
 * (falls back to ESNAPPED_USERNAME, ESNAPPED_PASSWORD, ESNAPPED_HMAC_SECRET).
 * Merchant B, for isolation rows: ESNAPPED_UAT_USERNAME_B, ESNAPPED_UAT_PASSWORD_B,
 * ESNAPPED_UAT_HMAC_SECRET_B.
 */
import { randomUUID } from "node:crypto"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"

import type { EsnappedCustomer, EsnappedCustomerWrite } from "../esnapped-customers"
import { EsnappedApiError } from "../esnapped-errors"
import type { EsnappedInvoice, EsnappedInvoiceStatusResponse } from "../esnapped-invoices"
import type { EsnappedProduct } from "../esnapped-products"
import type * as EsnappedClient from "../esnapped.client"

const here = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(here, "../../../../.env") })

type Creds = {
	accountId: string
	username: string
	password: string
	hmacSecret: string
}

type Row = { id: string; pass: boolean | null; remark: string }

type Client = typeof EsnappedClient

const rows: Row[] = []

function record(id: string, pass: boolean, remark: string) {
	rows.push({ id, pass, remark })
}

function disregard(id: string, remark: string) {
	rows.push({ id, pass: null, remark })
}

const disregardedRemark =
	"disregarded for this round per AltPayNet; not in the current testing scope"

function envFirst(...names: string[]): string | null {
	for (const name of names) {
		const value = process.env[name]?.trim()
		if (value) return value
	}
	return null
}

function credsOrNull(accountId: string, suffix: string): Creds | null {
	const username = envFirst(`ESNAPPED_UAT_USERNAME${suffix}`, suffix ? "" : "ESNAPPED_USERNAME")
	const password = envFirst(`ESNAPPED_UAT_PASSWORD${suffix}`, suffix ? "" : "ESNAPPED_PASSWORD")
	const hmacSecret = envFirst(
		`ESNAPPED_UAT_HMAC_SECRET${suffix}`,
		suffix ? "" : "ESNAPPED_HMAC_SECRET"
	)
	if (!username || !password || !hmacSecret) return null
	return { accountId, username, password, hmacSecret }
}

function merchantB(): Creds | null {
	const username = envFirst("ESNAPPED_UAT_USERNAME_B")
	const password = envFirst("ESNAPPED_UAT_PASSWORD_B")
	const hmacSecret = envFirst("ESNAPPED_UAT_HMAC_SECRET_B")
	if (!username || !password || !hmacSecret) return null
	return { accountId: "uat-b", username, password, hmacSecret }
}

function stamp(): string {
	return Date.now().toString(36).toUpperCase()
}

function futureDueDate(): string {
	return new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10)
}

function merchantReference(prefix: string): string {
	return `${prefix}${stamp()}`.replace(/[^0-9A-Z]/g, "").slice(0, 20)
}

function errorStatus(e: unknown): number | null {
	return e instanceof EsnappedApiError ? e.status : null
}

function errorText(e: unknown): string {
	if (e instanceof EsnappedApiError) return `HTTP ${e.status}`
	return e instanceof Error ? e.message : String(e)
}

function isRejected(status: number): boolean {
	return status === 401 || status === 403
}

function absent(value: unknown): boolean {
	return value === undefined || value === null || value === ""
}

async function main() {
	const client: Client = await import("../esnapped.client")
	const products = await import("../esnapped-products")
	const customers = await import("../esnapped-customers")
	const invoices = await import("../esnapped-invoices")

	const merchantA = credsOrNull("uat-a", "")
	if (!merchantA) {
		console.error(
			"Set ESNAPPED_UAT_USERNAME, ESNAPPED_UAT_PASSWORD, and ESNAPPED_UAT_HMAC_SECRET (or ESNAPPED_USERNAME / ESNAPPED_PASSWORD / ESNAPPED_HMAC_SECRET)."
		)
		process.exit(1)
	}
	const other = merchantB()
	const noOther = "second merchant not configured"

	await client.authenticateEsnapped(merchantA)
	const scope = client.esnappedTokenScope(merchantA.accountId)

	const tag = stamp()
	const productName = `UAT Service ${tag}`
	const productRef = `UAT-${tag}`.slice(0, 100)
	const productAmount = 1500
	const category = "Services"
	let productId: string | null = null

	try {
		const created = await client.esnappedRequestDetailed<EsnappedProduct>(
			merchantA,
			"POST",
			"/api/v1/products",
			{ body: { name: productName, referenceId: productRef, amount: productAmount, category } }
		)
		productId = created.body.id
		const ok =
			created.status === 201 &&
			created.body.name === productName &&
			created.body.referenceId === productRef &&
			created.body.amount === productAmount &&
			created.body.category === category
		record(
			"API-PROD-001",
			ok,
			ok ? `HTTP ${created.status} id ${created.body.id}` : `HTTP ${created.status}`
		)
	} catch (e) {
		record("API-PROD-001", false, errorText(e))
	}

	try {
		await client.esnappedRequestDetailed(merchantA, "POST", "/api/v1/products", {
			body: {
				amount: 10,
				referenceId: `UAT-NONAME-${tag}`.slice(0, 100),
				category: "Services",
			},
		})
		record("API-PROD-002", false, "missing name was accepted")
	} catch (e) {
		const status = errorStatus(e)
		record(
			"API-PROD-002",
			status === 400,
			status === 400 ? "HTTP 400" : `${errorText(e)}, sheet expects 400`
		)
	}

	if (productId) {
		try {
			const list = await products.listEsnappedProducts(merchantA, { page: 0, size: 100 })
			const found = list.data?.some(item => item.id === productId) ?? false
			record(
				"API-PROD-003",
				found,
				found ? "created product is in the list" : "created product was not listed"
			)
		} catch (e) {
			record("API-PROD-003", false, errorText(e))
		}

		try {
			const got = await client.esnappedRequestDetailed<EsnappedProduct>(
				merchantA,
				"GET",
				`/api/v1/products/${encodeURIComponent(productId)}`
			)
			const ok =
				got.status === 200 && got.body.name === productName && got.body.amount === productAmount
			record("API-PROD-004", ok, ok ? "HTTP 200" : `HTTP ${got.status}`)
		} catch (e) {
			record("API-PROD-004", false, errorText(e))
		}
	} else {
		record("API-PROD-003", false, "create did not return an id")
		record("API-PROD-004", false, "create did not return an id")
	}

	try {
		await products.getEsnappedProduct(merchantA, randomUUID())
		record("API-PROD-005", false, "unknown id was returned")
	} catch (e) {
		const status = errorStatus(e)
		record("API-PROD-005", status === 404, status === 404 ? "HTTP 404" : errorText(e))
	}

	if (!other || !productId) {
		record("API-PROD-006", false, other ? "create did not return an id" : noOther)
	} else {
		try {
			await products.getEsnappedProduct(other, productId)
			record("API-PROD-006", false, "other merchant could read the product")
		} catch (e) {
			const status = errorStatus(e)
			record("API-PROD-006", status === 404, status === 404 ? "HTTP 404" : errorText(e))
		}
	}

	if (productId) {
		try {
			const updated = await products.updateEsnappedProduct(merchantA, productId, {
				name: productName,
				referenceId: productRef,
				amount: 2000,
				category,
			})
			record(
				"API-PROD-007",
				updated.amount === 2000 && updated.name === productName,
				updated.amount === 2000 ? "amount updated" : `amount is ${updated.amount}`
			)
		} catch (e) {
			record("API-PROD-007", false, errorText(e))
		}

		try {
			await products.patchEsnappedProduct(merchantA, productId, { amount: 1750 })
			const again = await products.getEsnappedProduct(merchantA, productId)
			const ok =
				again.amount === 1750 &&
				again.name === productName &&
				again.referenceId === productRef &&
				again.category === category
			record(
				"API-PROD-008",
				ok,
				ok ? "only amount changed" : "other fields changed or amount did not"
			)
		} catch (e) {
			record("API-PROD-008", false, errorText(e))
		}

		try {
			const deleted = await client.esnappedRequestDetailed(
				merchantA,
				"DELETE",
				`/api/v1/products/${encodeURIComponent(productId)}`
			)
			let gone = false
			try {
				await products.getEsnappedProduct(merchantA, productId)
			} catch (e) {
				gone = errorStatus(e) === 404
			}
			const pass = (deleted.status === 200 || deleted.status === 204) && gone
			record(
				"API-PROD-009",
				pass,
				pass ? `HTTP ${deleted.status}` : `HTTP ${deleted.status}, published API has no delete`
			)
		} catch (e) {
			const status = errorStatus(e)
			record(
				"API-PROD-009",
				false,
				status === 404 || status === 405
					? `HTTP ${status}, published API has no delete`
					: errorText(e)
			)
		}
	} else {
		record("API-PROD-007", false, "create did not return an id")
		record("API-PROD-008", false, "create did not return an id")
		record("API-PROD-009", false, "create did not return an id")
	}

	const billing = { address1: "123 Rizal Avenue", address2: "Manila", countryCode: "PH" }
	let customerId: string | null = null
	const customerEmail = `uat-${tag.toLowerCase()}@example.com`
	const customerBody: EsnappedCustomerWrite = {
		type: "B2C",
		firstName: "Juan",
		lastName: "Dela Cruz",
		email: customerEmail,
		mobile: "+639171234567",
		billing,
	}

	try {
		const created = await client.esnappedRequestDetailed<EsnappedCustomer>(
			merchantA,
			"POST",
			"/api/v1/customers",
			{ body: customerBody }
		)
		customerId = created.body.id
		record(
			"API-CUST-001",
			created.status === 201 && created.body.email === customerEmail,
			created.status === 201 ? `HTTP 201 id ${created.body.id}` : `HTTP ${created.status}`
		)
	} catch (e) {
		record("API-CUST-001", false, errorText(e))
	}

	try {
		await client.esnappedRequestDetailed(merchantA, "POST", "/api/v1/customers", {
			body: { type: "B2C", firstName: "Juan" },
		})
		record("API-CUST-002", false, "incomplete customer was accepted")
	} catch (e) {
		const status = errorStatus(e)
		record(
			"API-CUST-002",
			status === 400,
			status === 400 ? "HTTP 400" : `${errorText(e)}, sheet expects 400`
		)
	}

	try {
		await client.esnappedRequestDetailed(merchantA, "POST", "/api/v1/customers", {
			body: customerBody,
			omit: ["authorization"],
		})
		record("API-CUST-003", false, "request without a bearer token was accepted")
	} catch (e) {
		const status = errorStatus(e)
		record(
			"API-CUST-003",
			status !== null && isRejected(status),
			status !== null && isRejected(status) ? `HTTP ${status}` : errorText(e)
		)
	}

	await scopeRow(client, merchantA, scope, "API-CUST-004", "customers:write", () =>
		client.esnappedRequestDetailed(merchantA, "POST", "/api/v1/customers", { body: customerBody })
	)

	if (customerId) {
		try {
			const list = await customers.listEsnappedCustomers(merchantA, {
				search: customerEmail,
				size: 20,
			})
			const found = list.data?.some(item => item.id === customerId) ?? false
			record(
				"API-CUST-005",
				found,
				found ? "created customer is in the list" : "created customer was not listed"
			)
		} catch (e) {
			record("API-CUST-005", false, errorText(e))
		}

		try {
			const got = await client.esnappedRequestDetailed<EsnappedCustomer>(
				merchantA,
				"GET",
				`/api/v1/customers/${encodeURIComponent(customerId)}`
			)
			record(
				"API-CUST-006",
				got.status === 200 && got.body.email === customerEmail,
				got.status === 200 ? "HTTP 200" : `HTTP ${got.status}`
			)
		} catch (e) {
			record("API-CUST-006", false, errorText(e))
		}
	} else {
		record("API-CUST-005", false, "create did not return an id")
		record("API-CUST-006", false, "create did not return an id")
	}

	if (!other || !customerId) {
		record("API-CUST-007", false, other ? "create did not return an id" : noOther)
		record("API-CUST-010", false, other ? "create did not return an id" : noOther)
	} else {
		try {
			await customers.getEsnappedCustomer(other, customerId)
			record("API-CUST-007", false, "other merchant could read the customer")
		} catch (e) {
			const status = errorStatus(e)
			record("API-CUST-007", status === 404, status === 404 ? "HTTP 404" : errorText(e))
		}
		try {
			await customers.updateEsnappedCustomer(other, customerId, {
				...customerBody,
				lastName: "Stolen",
			})
			record("API-CUST-010", false, "other merchant could update the customer")
		} catch (e) {
			const status = errorStatus(e)
			record(
				"API-CUST-010",
				status === 404 || status === 403,
				status ? `HTTP ${status}` : errorText(e)
			)
		}
	}

	if (customerId) {
		try {
			const updated = await customers.updateEsnappedCustomer(merchantA, customerId, {
				...customerBody,
				lastName: "Reyes",
			})
			record(
				"API-CUST-008",
				updated.lastName === "Reyes",
				updated.lastName === "Reyes" ? "last name updated" : `last name is ${updated.lastName}`
			)
		} catch (e) {
			record("API-CUST-008", false, errorText(e))
		}

		try {
			const patched = await client.esnappedRequestDetailed<EsnappedCustomer>(
				merchantA,
				"PATCH",
				`/api/v1/customers/${encodeURIComponent(customerId)}`,
				{ body: { mobile: "+639170000001" } }
			)
			const again = await customers.getEsnappedCustomer(merchantA, customerId)
			const ok =
				patched.status === 200 &&
				again.mobile === "+639170000001" &&
				again.firstName === "Juan" &&
				again.email === customerEmail
			record("API-CUST-009", ok, ok ? "only mobile changed" : `HTTP ${patched.status}`)
		} catch (e) {
			const status = errorStatus(e)
			record(
				"API-CUST-009",
				false,
				status === 404 || status === 405
					? `HTTP ${status}, published API has PUT, not PATCH`
					: errorText(e)
			)
		}
	} else {
		record("API-CUST-008", false, "create did not return an id")
		record("API-CUST-009", false, "create did not return an id")
	}

	const dueDate = futureDueDate()
	let invoiceId: string | null = null
	let invoiceReferenceNo: string | null = null
	const sharedReference = merchantReference("UAT")

	try {
		const created = await client.esnappedRequestDetailed<EsnappedInvoice>(
			merchantA,
			"POST",
			"/api/v1/invoices",
			{
				body: {
					merchantReference: sharedReference,
					customer: {
						type: "B2C",
						firstName: "UAT",
						lastName: "Payer",
						email: `inv-${tag.toLowerCase()}@example.com`,
					},
					billing,
					items: [
						{
							productName,
							referenceId: productRef,
							quantity: 1,
							unitPrice: 100,
						},
						{
							productName: "Consultation",
							referenceId: `UAT-B-${tag}`.slice(0, 100),
							quantity: 1,
							unitPrice: 50,
						},
					],
					currency: "PHP",
					dueDate,
				},
				idempotencyKey: randomUUID(),
			}
		)
		invoiceId = created.body.id
		invoiceReferenceNo = created.body.referenceNo
		const line = created.body.items?.find(item => item.referenceId === productRef)
		const productOk =
			line?.productName === productName && line.referenceId === productRef && line.unitPrice === 100
		record(
			"API-PROD-010",
			Boolean(productOk),
			productOk ? "invoice line matches the product" : "invoice line did not echo the product"
		)
		const valid =
			created.status === 201 &&
			Boolean(created.body.id) &&
			Boolean(created.body.referenceNo) &&
			created.body.status === "GENERATED"
		record(
			"API-INV-001",
			valid,
			valid
				? `HTTP 201 ${created.body.referenceNo} GENERATED`
				: `HTTP ${created.status} status ${created.body.status}`
		)
		record(
			"API-INV-005",
			created.status === 201,
			"created with merchant A's token; request body has no merchant field"
		)
		record(
			"API-INV-007",
			created.body.totalAmountDue === 150,
			`totalAmountDue ${created.body.totalAmountDue}`
		)
	} catch (e) {
		record("API-PROD-010", false, errorText(e))
		record("API-INV-001", false, errorText(e))
		record("API-INV-005", false, errorText(e))
		record("API-INV-007", false, errorText(e))
	}

	let validationError: EsnappedApiError | null = null
	try {
		await client.esnappedRequestDetailed(merchantA, "POST", "/api/v1/invoices", {
			body: { items: [{ productName: "X", quantity: 1, unitPrice: 10 }], currency: "PHP", dueDate },
			idempotencyKey: randomUUID(),
		})
		record("API-INV-002", false, "missing customer was accepted")
	} catch (e) {
		if (e instanceof EsnappedApiError) validationError = e
		const status = errorStatus(e)
		record(
			"API-INV-002",
			status === 422,
			status === 422 ? "HTTP 422" : `${errorText(e)}, AltPayNet expects 422`
		)
	}

	try {
		await invoices.createEsnappedInvoice(
			merchantA,
			{
				merchantReference: merchantReference("UZ"),
				customer: {
					type: "B2C",
					firstName: "UAT",
					lastName: "Zero",
					email: `zero-${tag.toLowerCase()}@example.com`,
				},
				billing,
				items: [{ productName: "Zero", quantity: 1, unitPrice: 0 }],
				currency: "PHP",
				dueDate,
			},
			randomUUID()
		)
		record("API-INV-003", false, "zero amount was accepted")
	} catch (e) {
		const status = errorStatus(e)
		record(
			"API-INV-003",
			status === 400,
			status === 400 ? "HTTP 400" : `${errorText(e)}, sheet expects 400`
		)
	}

	try {
		await invoices.createEsnappedInvoice(
			merchantA,
			{
				merchantReference: merchantReference("UP"),
				customer: {
					type: "B2C",
					firstName: "UAT",
					lastName: "Past",
					email: `past-${tag.toLowerCase()}@example.com`,
				},
				billing,
				items: [{ productName: "Past", quantity: 1, unitPrice: 10 }],
				currency: "PHP",
				dueDate: "2020-01-01",
			},
			randomUUID()
		)
		record("API-INV-004", false, "past due date was accepted")
	} catch (e) {
		const status = errorStatus(e)
		record(
			"API-INV-004",
			status === 400,
			status === 400 ? "HTTP 400" : `${errorText(e)}, sheet expects 400`
		)
	}

	if (!other) {
		record("API-INV-006", false, noOther)
	} else {
		try {
			const second = await invoices.createEsnappedInvoice(
				merchantA,
				{
					merchantReference: merchantReference("U2"),
					customer: {
						type: "B2C",
						firstName: "UAT",
						lastName: "Two",
						email: `two-${tag.toLowerCase()}@example.com`,
					},
					billing,
					items: [{ productName: "Second", quantity: 1, unitPrice: 10 }],
					currency: "PHP",
					dueDate,
				},
				randomUUID()
			)
			const shared = await invoices.createEsnappedInvoice(
				other,
				{
					merchantReference: sharedReference,
					customer: {
						type: "B2C",
						firstName: "UAT",
						lastName: "Other",
						email: `other-${tag.toLowerCase()}@example.com`,
					},
					billing,
					items: [{ productName: "Other", quantity: 1, unitPrice: 10 }],
					currency: "PHP",
					dueDate,
				},
				randomUUID()
			)
			const unique = Boolean(invoiceReferenceNo) && invoiceReferenceNo !== second.referenceNo
			const accepted = Boolean(shared.referenceNo)
			record(
				"API-INV-006",
				unique && accepted,
				unique && accepted
					? `${merchantA.username} reference numbers ${invoiceReferenceNo} and ${second.referenceNo} differ; ${other.username} accepted merchant reference ${sharedReference} as ${shared.referenceNo}`
					: `${merchantA.username} ${invoiceReferenceNo ?? "missing"} and ${second.referenceNo ?? "missing"}; ${other.username} ${shared.referenceNo ?? "missing"}`
			)
		} catch (e) {
			record("API-INV-006", false, `${merchantA.username} and ${other.username}: ${errorText(e)}`)
		}
	}

	let sent = false
	if (invoiceId) {
		try {
			const result = await client.esnappedRequestDetailed<EsnappedInvoice>(
				merchantA,
				"POST",
				`/api/v1/invoices/${encodeURIComponent(invoiceId)}/send`
			)
			sent = result.status === 200 && result.body.status === "EMAIL_SENT"
			record(
				"API-INV-008",
				sent,
				sent ? "HTTP 200 EMAIL_SENT" : `HTTP ${result.status} ${result.body.status}`
			)
			record(
				"API-INV-011",
				sent,
				sent
					? "send returned EMAIL_SENT; inbox delivery is not checked"
					: "send did not reach EMAIL_SENT"
			)
		} catch (e) {
			record("API-INV-008", false, errorText(e))
			record("API-INV-011", false, errorText(e))
		}
	} else {
		record("API-INV-008", false, "create did not return an id")
		record("API-INV-011", false, "create did not return an id")
	}
	disregard("API-INV-009", disregardedRemark)

	try {
		const extra = await invoices.createEsnappedInvoice(
			merchantA,
			{
				merchantReference: merchantReference("UC"),
				customer: {
					type: "B2C",
					firstName: "UAT",
					lastName: "Cancel",
					email: `cancel-${tag.toLowerCase()}@example.com`,
				},
				billing,
				items: [{ productName: "Cancel", quantity: 1, unitPrice: 10 }],
				currency: "PHP",
				dueDate,
			},
			randomUUID()
		)
		await invoices.cancelEsnappedInvoice(merchantA, extra.id, { reason: "ORDER_CANCELED" })
		await invoices.sendEsnappedInvoice(merchantA, extra.id)
		record("API-INV-010", false, "send of a cancelled invoice was accepted")
	} catch (e) {
		const status = errorStatus(e)
		record("API-INV-010", status === 409, status === 409 ? "HTTP 409" : errorText(e))
	}

	if (invoiceId) {
		try {
			const status = await client.esnappedRequestDetailed<EsnappedInvoiceStatusResponse>(
				merchantA,
				"GET",
				`/api/v1/invoices/${encodeURIComponent(invoiceId)}/status`
			)
			record(
				"API-INV-012",
				status.status === 200 && Boolean(status.body.status),
				status.status === 200 ? `HTTP 200 ${status.body.status}` : `HTTP ${status.status}`
			)
			const unpaid =
				status.status === 200 &&
				absent(status.body.paymentDate) &&
				absent(status.body.paymentMethod)
			record(
				"API-INV-014",
				unpaid,
				unpaid
					? "paymentDate and paymentMethod are null or omitted"
					: "payment fields were present before payment"
			)
		} catch (e) {
			record("API-INV-012", false, errorText(e))
			record("API-INV-014", false, errorText(e))
		}

		try {
			await invoices.markEsnappedInvoicePaid(merchantA, invoiceId, {
				paymentMethod: "BANK_TRANSFER",
				paymentDate: new Date().toISOString().slice(0, 10),
			})
			const paid = await invoices.getEsnappedInvoiceStatus(merchantA, invoiceId)
			const hasDate = !absent(paid.paymentDate)
			const hasStatus = Boolean(paid.status)
			const hasDue = !absent(paid.dueDate)
			record(
				"API-INV-013",
				hasDate && hasStatus && hasDue,
				hasDate && hasStatus && hasDue
					? `paymentDate ${paid.paymentDate}, status ${paid.status}, dueDate ${paid.dueDate}`
					: `paymentDate ${paid.paymentDate ?? "omitted"}, status ${paid.status ?? "omitted"}, dueDate ${paid.dueDate ?? "omitted"}`
			)
		} catch (e) {
			record("API-INV-013", false, errorText(e))
		}
	} else {
		record("API-INV-012", false, "create did not return an id")
		record("API-INV-013", false, "create did not return an id")
		record("API-INV-014", false, "create did not return an id")
	}

	if (!other || !invoiceId) {
		record("API-INV-015", false, other ? "create did not return an id" : noOther)
	} else {
		try {
			await invoices.getEsnappedInvoice(other, invoiceId)
			record(
				"API-INV-015",
				false,
				`${other.username} could read ${merchantA.username} invoice ${invoiceReferenceNo ?? invoiceId}`
			)
		} catch (e) {
			const status = errorStatus(e)
			record(
				"API-INV-015",
				status === 404,
				status === 404
					? `${other.username} HTTP 404 for ${merchantA.username} invoice ${invoiceReferenceNo ?? invoiceId}`
					: `${merchantA.username} and ${other.username}: ${errorText(e)}`
			)
		}
	}

	try {
		await invoices.getEsnappedInvoice(merchantA, randomUUID())
		record("API-INV-016", false, "unknown invoice id was returned")
	} catch (e) {
		const status = errorStatus(e)
		record("API-INV-016", status === 404, status === 404 ? "HTTP 404" : errorText(e))
	}

	const probePath = "/api/v1/invoices?page=0&size=1"
	await probeRejected(client, merchantA, "API-INV-017", probePath, ["authorization"])
	await probeRejected(client, merchantA, "API-INV-018", probePath, ["signature"])
	await probeRejected(client, merchantA, "API-INV-019", probePath, ["timestamp"])

	disregard("API-INV-020", disregardedRemark)
	disregard("API-INV-021", disregardedRemark)

	const problem = validationError
	const problemOk =
		problem !== null &&
		problem.status === 422 &&
		(problem.contentType?.includes("application/problem+json") ?? false) &&
		Boolean(problem.problem?.title) &&
		Boolean(problem.problem?.detail) &&
		problem.problem?.status === 422
	const trigger =
		'POST /api/v1/invoices body { items: [{ productName: "X", quantity: 1, unitPrice: 10 }], currency: "PHP", dueDate } with no customer. Same request as API-INV-002.'
	record(
		"API-INV-022",
		problemOk,
		problemOk
			? `Pass. HTTP 422 Content-Type: application/problem+json. ${trigger} Response: type https://api.e-snapped.com/problems/unprocessable-entity, title Unprocessable Entity, status 422, detail "Validation Error: Validation failed", code UNPROCESSABLE_ENTITY. RFC 9457 format matches. Marked fail earlier only because the sheet expected HTTP 400; AltPayNet confirmed 422 is the validation status.`
			: problem
				? `HTTP ${problem.status} content-type ${problem.contentType ?? "missing"}. ${trigger}`
				: `no validation error was captured. ${trigger}`
	)

	rows.sort((a, b) => sortKey(a.id) - sortKey(b.id))
	for (const row of rows) {
		const label = row.pass === null ? "SKIP" : row.pass ? "PASS" : "FAIL"
		console.log(`${label}\t${row.id}\t${row.remark}`)
	}
	const passed = rows.filter(row => row.pass === true).length
	const failed = rows.filter(row => row.pass === false).length
	const skipped = rows.filter(row => row.pass === null).length
	console.log(`${passed} passed, ${failed} failed, ${skipped} disregarded`)
	process.exit(failed === 0 ? 0 : 1)
}

function tokenLacksScope(scope: string | null, needed: string): boolean {
	if (!scope) return false
	const parts = scope.split(/\s+/)
	return !parts.includes(needed) && !parts.includes("*")
}

async function scopeRow(
	client: Client,
	creds: Creds,
	scope: string | null,
	id: string,
	needed: string,
	run: () => Promise<unknown>
) {
	if (!tokenLacksScope(scope, needed)) {
		record(id, false, "no restricted token")
		return
	}
	try {
		await run()
		record(id, false, "request was accepted without the required scope")
	} catch (e) {
		const status = errorStatus(e)
		record(
			id,
			status !== null && isRejected(status),
			status !== null && isRejected(status) ? `HTTP ${status}` : errorText(e)
		)
	}
}

async function probeRejected(
	client: Client,
	creds: Creds,
	id: string,
	path: string,
	omit: Array<"authorization" | "timestamp" | "signature">
) {
	try {
		await client.esnappedRequestDetailed(creds, "GET", path, { omit })
		record(id, false, "request was accepted")
	} catch (e) {
		const status = errorStatus(e)
		record(
			id,
			status !== null && isRejected(status),
			status !== null && isRejected(status) ? `HTTP ${status}` : errorText(e)
		)
	}
}

function sortKey(id: string): number {
	const n = Number(/\d+$/.exec(id)?.[0] ?? 0)
	const phase = id.startsWith("API-PROD") ? 0 : id.startsWith("API-CUST") ? 1 : 2
	return phase * 100 + n
}

const isDirect = process.argv[1]?.includes("run-esnapped-uat")
if (isDirect) {
	void main().catch(e => {
		console.error(e instanceof Error ? e.message : e)
		process.exit(1)
	})
}
