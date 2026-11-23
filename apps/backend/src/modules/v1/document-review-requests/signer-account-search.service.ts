import { Injectable } from "@nestjs/common"
import { and, asc, eq, ilike, isNull, ne, or } from "drizzle-orm"

import {
	SIGNER_ACCOUNT_SEARCH_MAX_RESULTS,
	SIGNER_ACCOUNT_SEARCH_MIN_LENGTH,
	type SearchSignerAccountsResponse,
} from "@repo/contracts"
import { clientProfiles, enpProfiles, userIdentityNames, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import { QUANBY_LEGAL_SYSTEM_USER_ID } from "@/utils/quanby-legal-system-user"

import {
	dedupeSignerAccountMatches,
	SIGNER_ACCOUNT_SEARCH_RATE_LIMIT,
	signerAccountSearchMatchesNames,
	signerAccountSearchTerm,
} from "./lib/signer-account-search"

/**
 * QUA-762: registered-account lookup for the signer email field on the client and
 * ENP upload forms. Signed-in callers only, rate limited per user, prefix matching,
 * a small result cap, and only email plus legal-name parts in the response.
 * Staff accounts, deleted accounts, the system user and the caller are never listed.
 */
@Injectable()
export class SignerAccountSearchService {
	constructor(private readonly rateLimit: SlidingWindowRateLimitService) {}

	async search(viewerUserId: string, query: string): Promise<SearchSignerAccountsResponse> {
		await this.rateLimit.check(`signer-account-search:${viewerUserId}`, {
			...SIGNER_ACCOUNT_SEARCH_RATE_LIMIT,
		})
		const term = signerAccountSearchTerm(query, SIGNER_ACCOUNT_SEARCH_MIN_LENGTH)
		if (!term) return { accounts: [] }
		const prefix = `${term}%`
		const matchers = [ilike(users.email, prefix)]
		if (signerAccountSearchMatchesNames(term)) {
			matchers.push(
				ilike(userIdentityNames.firstName, prefix),
				ilike(userIdentityNames.lastName, prefix),
				ilike(clientProfiles.firstName, prefix),
				ilike(clientProfiles.lastName, prefix),
				ilike(enpProfiles.firstName, prefix),
				ilike(enpProfiles.lastName, prefix)
			)
		}

		const rows = await db
			.select({
				email: users.email,
				canonicalFirstName: userIdentityNames.firstName,
				canonicalMiddleName: userIdentityNames.middleName,
				canonicalLastName: userIdentityNames.lastName,
				canonicalSuffix: userIdentityNames.suffix,
				clientFirstName: clientProfiles.firstName,
				clientMiddleName: clientProfiles.middleName,
				clientLastName: clientProfiles.lastName,
				enpFirstName: enpProfiles.firstName,
				enpMiddleName: enpProfiles.middleName,
				enpLastName: enpProfiles.lastName,
				enpSuffix: enpProfiles.suffix,
			})
			.from(users)
			.leftJoin(userIdentityNames, eq(userIdentityNames.userId, users.id))
			.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(
				and(
					isNull(users.deletedAt),
					ne(users.id, viewerUserId),
					ne(users.id, QUANBY_LEGAL_SYSTEM_USER_ID),
					eq(users.platformRole, "none"),
					or(...matchers)
				)
			)
			.orderBy(asc(users.email))
			.limit(SIGNER_ACCOUNT_SEARCH_MAX_RESULTS * 2)

		return {
			accounts: dedupeSignerAccountMatches(
				rows.map(row => ({
					email: row.email,
					canonical: {
						firstName: row.canonicalFirstName,
						middleName: row.canonicalMiddleName,
						lastName: row.canonicalLastName,
						suffix: row.canonicalSuffix,
					},
					client: {
						firstName: row.clientFirstName,
						middleName: row.clientMiddleName,
						lastName: row.clientLastName,
					},
					enp: {
						firstName: row.enpFirstName,
						middleName: row.enpMiddleName,
						lastName: row.enpLastName,
						suffix: row.enpSuffix,
					},
				})),
				SIGNER_ACCOUNT_SEARCH_MAX_RESULTS
			),
		}
	}
}
