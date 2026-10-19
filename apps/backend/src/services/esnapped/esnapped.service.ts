import { Injectable } from "@nestjs/common"

import {
	createEsnappedCustomer,
	getEsnappedCustomer,
	listEsnappedCustomers,
	updateEsnappedCustomer,
	type EsnappedCustomer,
	type EsnappedCustomerWrite,
} from "./esnapped-customers"
import {
	cancelEsnappedInvoice,
	createEsnappedInvoice,
	findEsnappedInvoiceByMerchantReference,
	getEsnappedInvoice,
	getEsnappedInvoiceStatus,
	markEsnappedInvoicePaid,
	sendEsnappedInvoice,
	verifyEsnappedCredentials,
	type EsnappedCancelReason,
	type EsnappedCreateInvoiceRequest,
	type EsnappedInvoice,
	type EsnappedInvoiceAction,
	type EsnappedInvoiceStatusResponse,
} from "./esnapped-invoices"
import {
	createEsnappedProduct,
	getEsnappedProduct,
	listEsnappedProducts,
	patchEsnappedProduct,
	updateEsnappedProduct,
	type EsnappedPage,
	type EsnappedProduct,
	type EsnappedProductPatch,
	type EsnappedProductWrite,
} from "./esnapped-products"
import {
	esnappedConfigured,
	esnappedEnabled,
	forgetEsnappedAccountToken,
	type EsnappedCredentials,
} from "./esnapped.client"

@Injectable()
export class EsnappedService {
	isConfigured(): boolean {
		return esnappedConfigured()
	}

	isEnabled(): boolean {
		return esnappedEnabled()
	}

	verifyCredentials(creds: EsnappedCredentials): Promise<void> {
		return verifyEsnappedCredentials(creds)
	}

	forgetToken(accountId: string): void {
		forgetEsnappedAccountToken(accountId)
	}

	createInvoice(
		creds: EsnappedCredentials,
		body: EsnappedCreateInvoiceRequest,
		idempotencyKey: string
	): Promise<EsnappedInvoice> {
		return createEsnappedInvoice(creds, body, idempotencyKey)
	}

	sendInvoice(creds: EsnappedCredentials, invoiceId: string): Promise<EsnappedInvoice> {
		return sendEsnappedInvoice(creds, invoiceId)
	}

	getInvoiceStatus(
		creds: EsnappedCredentials,
		invoiceId: string
	): Promise<EsnappedInvoiceStatusResponse> {
		return getEsnappedInvoiceStatus(creds, invoiceId)
	}

	findInvoiceByMerchantReference(
		creds: EsnappedCredentials,
		merchantReference: string
	): Promise<EsnappedInvoice | null> {
		return findEsnappedInvoiceByMerchantReference(creds, merchantReference)
	}

	getInvoice(creds: EsnappedCredentials, invoiceId: string): Promise<EsnappedInvoice> {
		return getEsnappedInvoice(creds, invoiceId)
	}

	cancelInvoice(
		creds: EsnappedCredentials,
		invoiceId: string,
		body: { reason: EsnappedCancelReason; otherReason?: string }
	): Promise<EsnappedInvoiceAction> {
		return cancelEsnappedInvoice(creds, invoiceId, body)
	}

	markInvoicePaid(
		creds: EsnappedCredentials,
		invoiceId: string,
		body: { paymentMethod: string; paymentDate: string }
	): Promise<EsnappedInvoiceAction> {
		return markEsnappedInvoicePaid(creds, invoiceId, body)
	}

	listProducts(
		creds: EsnappedCredentials,
		query?: { page?: number; size?: number }
	): Promise<EsnappedPage<EsnappedProduct>> {
		return listEsnappedProducts(creds, query)
	}

	createProduct(creds: EsnappedCredentials, body: EsnappedProductWrite): Promise<EsnappedProduct> {
		return createEsnappedProduct(creds, body)
	}

	getProduct(creds: EsnappedCredentials, productId: string): Promise<EsnappedProduct> {
		return getEsnappedProduct(creds, productId)
	}

	updateProduct(
		creds: EsnappedCredentials,
		productId: string,
		body: EsnappedProductWrite
	): Promise<EsnappedProduct> {
		return updateEsnappedProduct(creds, productId, body)
	}

	patchProduct(
		creds: EsnappedCredentials,
		productId: string,
		body: EsnappedProductPatch
	): Promise<EsnappedProduct> {
		return patchEsnappedProduct(creds, productId, body)
	}

	listCustomers(
		creds: EsnappedCredentials,
		query?: { page?: number; size?: number; search?: string }
	): Promise<EsnappedPage<EsnappedCustomer>> {
		return listEsnappedCustomers(creds, query)
	}

	createCustomer(
		creds: EsnappedCredentials,
		body: EsnappedCustomerWrite
	): Promise<EsnappedCustomer> {
		return createEsnappedCustomer(creds, body)
	}

	getCustomer(creds: EsnappedCredentials, customerId: string): Promise<EsnappedCustomer> {
		return getEsnappedCustomer(creds, customerId)
	}

	updateCustomer(
		creds: EsnappedCredentials,
		customerId: string,
		body: EsnappedCustomerWrite
	): Promise<EsnappedCustomer> {
		return updateEsnappedCustomer(creds, customerId, body)
	}
}
