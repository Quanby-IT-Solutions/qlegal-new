export const PARENT_CREDIT_POOL_NAME = "Parent organization"
export const INDEPENDENT_ENTERPRISE_NAME = "Independent ENPs"

export type DoconchainCreditAttribution = {
	creditPool: "parent" | "sub-org"
	poolKey: string
	poolName: string
	enterpriseId: string | null
	enterpriseName: string
}

/**
 * Vault-linked firms spend that DocOnChain sub-org's credits.
 * In-house enterprises and independent notaries spend the parent organization's credits.
 */
export function attributeDoconchainCredit(args: {
	firmId: string | null
	firmName: string | null
	vaultLinked: boolean
}): DoconchainCreditAttribution {
	const firmId = args.firmId?.trim() || null
	const firmName = args.firmName?.trim() || null

	if (firmId && firmName && args.vaultLinked) {
		return {
			creditPool: "sub-org",
			poolKey: firmId,
			poolName: firmName,
			enterpriseId: firmId,
			enterpriseName: firmName,
		}
	}

	return {
		creditPool: "parent",
		poolKey: "parent",
		poolName: PARENT_CREDIT_POOL_NAME,
		enterpriseId: firmId,
		enterpriseName: firmName ?? INDEPENDENT_ENTERPRISE_NAME,
	}
}
