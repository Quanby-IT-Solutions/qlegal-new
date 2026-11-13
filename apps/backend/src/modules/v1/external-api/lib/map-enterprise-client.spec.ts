import { mapEnterpriseClient, type EnterpriseClientRow } from "./map-enterprise-client"

function row(overrides?: Partial<EnterpriseClientRow>): EnterpriseClientRow {
	return {
		userId: "user_client_1",
		name: "Maria Santos",
		email: "maria.santos@example.com",
		accountTier: "enterprise",
		platformRole: "none",
		clientFirmId: null,
		clientFirmName: null,
		clientFirmKind: null,
		clientFirmEnterpriseTag: null,
		clientFirmParentId: null,
		clientFirmStatus: null,
		ownedFirmId: null,
		ownedFirmName: null,
		ownedFirmKind: null,
		ownedFirmEnterpriseTag: null,
		ownedFirmParentId: null,
		ownedFirmStatus: null,
		...overrides,
	}
}

const acme = {
	clientFirmId: "firm_acme",
	clientFirmName: "Acme Law",
	clientFirmKind: "firm" as const,
	clientFirmEnterpriseTag: "company" as const,
	clientFirmParentId: "ent_root",
	clientFirmStatus: "active" as const,
}

const owned = {
	ownedFirmId: "firm_owned",
	ownedFirmName: "Santos Firm",
	ownedFirmKind: "firm" as const,
	ownedFirmEnterpriseTag: null,
	ownedFirmParentId: null,
	ownedFirmStatus: "suspended" as const,
}

describe("mapEnterpriseClient", () => {
	it("classifies a firm client and badges them client", () => {
		const mapped = mapEnterpriseClient(row(acme))
		expect(mapped.accountRoleBadge).toBe("client")
		expect(mapped.relation).toBe("client")
		expect(mapped.accountTier).toBe("enterprise")
		expect(mapped.platformRole).toBe("none")
		expect(mapped.enterpriseOrg).toEqual({
			id: "firm_acme",
			name: "Acme Law",
			kind: "firm",
			enterpriseTag: "company",
			parentId: "ent_root",
			status: "active",
		})
	})

	it("classifies a firm sub_org_admin when they are not a firm client", () => {
		const mapped = mapEnterpriseClient(
			row({
				userId: "user_admin_1",
				name: "Pedro Reyes",
				email: "pedro.reyes@example.com",
				accountTier: "normal",
				platformRole: "sub_org_admin",
				...owned,
			})
		)
		expect(mapped.accountRoleBadge).toBe("client")
		expect(mapped.relation).toBe("sub_org_admin")
		expect(mapped.accountTier).toBe("normal")
		expect(mapped.platformRole).toBe("sub_org_admin")
		expect(mapped.enterpriseOrg).toEqual({
			id: "firm_owned",
			name: "Santos Firm",
			kind: "firm",
			enterpriseTag: null,
			parentId: null,
			status: "suspended",
		})
	})

	it("classifies an enterprise tier with no firm link as tier_only", () => {
		const mapped = mapEnterpriseClient(
			row({
				userId: "user_tier_1",
				name: "Liza Cruz",
				email: "liza.cruz@example.com",
				accountTier: "enterprise",
				platformRole: "none",
			})
		)
		expect(mapped).toMatchObject({
			id: "user_tier_1",
			accountRoleBadge: "client",
			accountTier: "enterprise",
			platformRole: "none",
			relation: "tier_only",
			enterpriseOrg: null,
		})
	})

	it("keeps a sub_org_admin without a firm on the tier-only path", () => {
		const mapped = mapEnterpriseClient(
			row({
				platformRole: "sub_org_admin",
				accountTier: "enterprise",
			})
		)
		expect(mapped.relation).toBe("tier_only")
		expect(mapped.enterpriseOrg).toBeNull()
		expect(mapped.accountRoleBadge).toBe("client")
	})

	it("prefers firm-client membership when the user also owns a firm", () => {
		const mapped = mapEnterpriseClient(
			row({
				platformRole: "sub_org_admin",
				...acme,
				...owned,
			})
		)
		expect(mapped.relation).toBe("client")
		expect(mapped.enterpriseOrg?.id).toBe("firm_acme")
	})
})
