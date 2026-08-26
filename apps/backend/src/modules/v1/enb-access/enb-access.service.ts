import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"

import type {
	CreateCtcPaymentResult,
	CtcPaymentStatus,
	EnbAccessRequest,
	EnbEntryLookupResult,
	GrantedEnbScopedEntry,
	LookupEnbEntryForAccess,
	SubmitVirtualEnbAccessRequest,
	ViewGrantedEnbInput,
	ViewGrantedEnbResult,
} from "@repo/contracts"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { RegistryService } from "@/modules/v1/registry/registry.service"

import { EnbAccessPaymentService } from "./enb-access-payment.service"

@Injectable()
export class EnbAccessService {
	constructor(
		private readonly registry: RegistryService,
		private readonly payments: EnbAccessPaymentService
	) {}

	private assertAuthenticated(ctx: QlegalSessionContext | null): string {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		return ctx.userId
	}

	async lookupEntry(
		ctx: QlegalSessionContext | null,
		input: LookupEnbEntryForAccess
	): Promise<EnbEntryLookupResult> {
		this.assertAuthenticated(ctx)
		return this.registry.lookupEnbEntryForVirtualAccess(input)
	}

	async submitVirtualRequest(
		ctx: QlegalSessionContext | null,
		input: SubmitVirtualEnbAccessRequest
	): Promise<EnbAccessRequest> {
		const requesterUserId = this.assertAuthenticated(ctx)
		return this.registry.createVirtualEnbAccessRequest(requesterUserId, input)
	}

	async listMyRequests(ctx: QlegalSessionContext | null): Promise<EnbAccessRequest[]> {
		const requesterUserId = this.assertAuthenticated(ctx)
		await this.payments.syncPendingOnlinePaymentsForRequester(requesterUserId)
		return this.registry.listEnbAccessRequestsForRequester(requesterUserId)
	}

	async viewGrantedEntry(
		ctx: QlegalSessionContext | null,
		requestId: string
	): Promise<GrantedEnbScopedEntry> {
		const requesterUserId = this.assertAuthenticated(ctx)
		return this.registry.getGrantedScopedEntryForRequester(requesterUserId, requestId)
	}

	async viewGrantedEnb(
		ctx: QlegalSessionContext | null,
		input: ViewGrantedEnbInput
	): Promise<ViewGrantedEnbResult> {
		const requesterUserId = this.assertAuthenticated(ctx)
		return this.registry.viewGrantedEnbForRequester(requesterUserId, input)
	}

	async getPaymentStatus(
		ctx: QlegalSessionContext | null,
		requestId: string
	): Promise<CtcPaymentStatus> {
		const requesterUserId = this.assertAuthenticated(ctx)
		return this.payments.getPaymentStatus({ userId: requesterUserId }, requestId)
	}

	async listPaymentBrands(ctx: QlegalSessionContext | null, requestId: string) {
		const requesterUserId = this.assertAuthenticated(ctx)
		return this.payments.listPaymentBrands({ userId: requesterUserId }, requestId)
	}

	async createPayment(
		ctx: QlegalSessionContext | null,
		requestId: string,
		paymentOptionCode?: string,
		savedCardId?: string
	): Promise<CreateCtcPaymentResult> {
		const requesterUserId = this.assertAuthenticated(ctx)
		return this.payments.createPayment(
			{ userId: requesterUserId },
			requestId,
			paymentOptionCode,
			savedCardId
		)
	}

	async simulatePayment(
		ctx: QlegalSessionContext | null,
		requestId: string
	): Promise<CtcPaymentStatus> {
		const requesterUserId = this.assertAuthenticated(ctx)
		return this.payments.simulatePayment({ userId: requesterUserId }, requestId)
	}
}
