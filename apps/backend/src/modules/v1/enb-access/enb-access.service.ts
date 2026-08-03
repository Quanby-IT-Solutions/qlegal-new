import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"

import type {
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

function isEnaRequesterRole(role: QlegalSessionContext["role"]): boolean {
	return role === "admin" || role === "super_admin"
}

@Injectable()
export class EnbAccessService {
	constructor(private readonly registry: RegistryService) {}

	private assertEna(ctx: QlegalSessionContext | null): QlegalSessionContext {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		if (!isEnaRequesterRole(ctx.role)) {
			throw new ORPCError("FORBIDDEN", { message: "ENA access required" })
		}
		return ctx
	}

	async lookupEntry(
		ctx: QlegalSessionContext | null,
		input: LookupEnbEntryForAccess
	): Promise<EnbEntryLookupResult> {
		this.assertEna(ctx)
		return this.registry.lookupEnbEntryForVirtualAccess(input)
	}

	async submitVirtualRequest(
		ctx: QlegalSessionContext | null,
		input: SubmitVirtualEnbAccessRequest
	): Promise<EnbAccessRequest> {
		const ena = this.assertEna(ctx)
		/** Administrative ENA requests are cash / fee-waived — ENP can grant without AltPayNet. */
		const cashInput: SubmitVirtualEnbAccessRequest = {
			...input,
			enbCompliance: {
				...input.enbCompliance,
				paymentMethod: "cash",
			},
		}
		return this.registry.createVirtualEnbAccessRequest(ena.userId, cashInput)
	}

	async listMyRequests(ctx: QlegalSessionContext | null): Promise<EnbAccessRequest[]> {
		const ena = this.assertEna(ctx)
		const rows = await this.registry.listEnbAccessRequestsForRequester(ena.userId)
		return rows.filter(row => !row.certifiedTrueCopy)
	}

	async viewGrantedEntry(
		ctx: QlegalSessionContext | null,
		requestId: string
	): Promise<GrantedEnbScopedEntry> {
		const ena = this.assertEna(ctx)
		return this.registry.getGrantedScopedEntryForRequester(ena.userId, requestId)
	}

	async viewGrantedEnb(
		ctx: QlegalSessionContext | null,
		input: ViewGrantedEnbInput
	): Promise<ViewGrantedEnbResult> {
		const ena = this.assertEna(ctx)
		return this.registry.viewGrantedEnbForRequester(ena.userId, input)
	}
}
