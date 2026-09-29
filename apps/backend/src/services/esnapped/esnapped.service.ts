import { Injectable } from "@nestjs/common"

import {
	createEsnappedInvoice,
	findEsnappedInvoiceByMerchantReference,
	getEsnappedInvoiceStatus,
	sendEsnappedInvoice,
	type EsnappedCreateInvoiceRequest,
	type EsnappedInvoice,
	type EsnappedInvoiceStatusResponse,
} from "./esnapped-invoices"
import { esnappedConfigured, esnappedEnabled } from "./esnapped.client"

@Injectable()
export class EsnappedService {
	isConfigured(): boolean {
		return esnappedConfigured()
	}

	isEnabled(): boolean {
		return esnappedEnabled()
	}

	createInvoice(
		body: EsnappedCreateInvoiceRequest,
		idempotencyKey: string
	): Promise<EsnappedInvoice> {
		return createEsnappedInvoice(body, idempotencyKey)
	}

	sendInvoice(invoiceId: string): Promise<EsnappedInvoice> {
		return sendEsnappedInvoice(invoiceId)
	}

	getInvoiceStatus(invoiceId: string): Promise<EsnappedInvoiceStatusResponse> {
		return getEsnappedInvoiceStatus(invoiceId)
	}

	findInvoiceByMerchantReference(merchantReference: string): Promise<EsnappedInvoice | null> {
		return findEsnappedInvoiceByMerchantReference(merchantReference)
	}
}
