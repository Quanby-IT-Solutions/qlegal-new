import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("global Qredit atomic balance wiring", () => {
	const source = readFileSync(join(__dirname, "atomic-balance.ts"), "utf8")

	it("supports global-profile wallets for person Qredits", () => {
		expect(source).toContain("globalProfileQreditWallets")
		expect(source).toContain("globalProfileQreditLedger")
		expect(source).toContain("resolveGlobalProfileIdForWallet")
		expect(source).toContain("globalBonusFirstDebitSet")
		expect(source).toMatch(/globalProfileQreditWallets\.bonusTokens/)
		expect(source).toMatch(/globalProfileQreditWallets\.purchasedTokens/)
		expect(source).toContain('type TokenWalletScope = "global_profile" | "workspace"')
		expect(source).toContain("walletScope?: TokenWalletScope")
	})

	it("keeps workspace-scoped legacy token wallet path available for firm grants", () => {
		expect(source).toContain('input.walletScope !== "workspace"')
		expect(source).toMatch(/clientTokenWallets[\s\S]*workspaceSubOrgId/)
	})
})
