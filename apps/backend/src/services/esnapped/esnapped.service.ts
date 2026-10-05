import { Injectable } from "@nestjs/common"

import {
	createEsnappedInvoice,
	findEsnappedInvoiceByMerchantReference,
	getEsnappedInvoiceStatus,
	sendEsnappedInvoice,
	verifyEsnappedCredentials,
	type EsnappedCreateInvoiceRequest,
	type EsnappedInvoice,
	type EsnappedInvoiceStatusResponse,
} from "./esnapped-invoices"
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
}
