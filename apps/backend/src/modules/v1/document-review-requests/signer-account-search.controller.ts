import { Controller } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"

import { SignerAccountSearchService } from "./signer-account-search.service"

/** QUA-762: signer email lookup for the upload forms. Auth required. */
@Controller()
export class SignerAccountSearchController {
	constructor(private readonly service: SignerAccountSearchService) {}

	@Implement(v1.documentReviewRequest.searchSignerAccounts)
	searchSignerAccounts(@Session() session: UserSession) {
		return implement(v1.documentReviewRequest.searchSignerAccounts).handler(async ({ input }) => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.search(userId, input.query)
		})
	}
}
