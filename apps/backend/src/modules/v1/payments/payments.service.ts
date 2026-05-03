import { Injectable, NotFoundException } from "@nestjs/common"

import { mockPaymentIntents } from "../mock-data/payments.fixtures"

@Injectable()
export class PaymentsService {
	private payments = [...mockPaymentIntents]

	findAll() {
		return this.payments
	}

	findOne(id: string) {
		const payment = this.payments.find(p => p.id === id)
		if (!payment) throw new NotFoundException(`Payment ${id} not found`)
		return payment
	}

	create(data: { amount: number; currency?: string; description: string }) {
		const now = new Date().toISOString()
		const payment = {
			id: `pay_${Date.now()}`,
			userId: "usr_client_001",
			amount: data.amount,
			currency: data.currency ?? "PHP",
			status: "pending" as const,
			description: data.description,
			referenceNumber: null,
			paymentMethod: null,
			paidAt: null,
			createdAt: now,
			updatedAt: now,
		}
		this.payments.push(payment)
		return payment
	}
}
