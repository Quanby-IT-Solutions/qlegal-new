import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("Token wallet workspace isolation wiring", () => {
	const tokensSource = readFileSync(join(__dirname, "tokens.service.ts"), "utf8")
	const atomicSource = readFileSync(join(__dirname, "../payments/lib/atomic-balance.ts"), "utf8")
	const grantSource = readFileSync(
		join(__dirname, "../sub-org-tokens/sub-org-tokens.service.ts"),
		"utf8"
	)
	const schemaSource = readFileSync(
		join(__dirname, "../../../../../../packages/db/src/schema.ts"),
		"utf8"
	)
	const migrationSource = readFileSync(
		join(
			__dirname,
			"../../../../../../packages/db/src/migrations/20260921020000_token_wallet_workspace/migration.sql"
		),
		"utf8"
	)

	it("scopes client_token_wallets PK to (userId, workspaceSubOrgId)", () => {
		expect(schemaSource).toMatch(/client_token_wallets[\s\S]*workspaceSubOrgId/)
		expect(schemaSource).toMatch(
			/primaryKey\(\{\s*columns:\s*\[t\.userId,\s*t\.workspaceSubOrgId\]\s*\}\)/
		)
	})

	it("migration backfills token wallets to personal workspace", () => {
		expect(migrationSource).toContain("client_token_wallets")
		expect(migrationSource).toContain("workspace_sub_org_id")
		expect(migrationSource).toContain('PRIMARY KEY ("user_id", "workspace_sub_org_id")')
	})

	it("atomic token helpers require workspaceSubOrgId", () => {
		expect(atomicSource).toMatch(
			/export async function atomicDebitTokenWallet\([\s\S]*workspaceSubOrgId: string/
		)
		expect(atomicSource).toMatch(
			/export async function atomicCreditTokenWalletAgainstDebt\([\s\S]*workspaceSubOrgId: string/
		)
		expect(atomicSource).toMatch(
			/export async function atomicApplySessionTokenDebit\([\s\S]*workspaceSubOrgId: string/
		)
	})

	it("getBalance and listLedger use active workspace", () => {
		expect(tokensSource).toMatch(
			/async getBalance\([\s\S]*workspaceFromCtx\(ctx\)[\s\S]*const walletScope = ctx\.activeContext === "firm" \? "workspace" : "global_profile"[\s\S]*syncWalletWithBilleroo\(ctx\.userId,\s*workspaceSubOrgId\)[\s\S]*loadBalance\(ctx\.userId,\s*workspaceSubOrgId,\s*\{ walletScope, sync \}\)/
		)
		expect(tokensSource).toMatch(
			/async listLedger\([\s\S]*workspaceFromCtx\(ctx\)[\s\S]*clientTokenLedger\.workspaceSubOrgId/
		)
	})

	it("personal Qredit balance defaults to global profile while firm inventory remains workspace-scoped", () => {
		expect(tokensSource).toContain('type QreditWalletScope = "global_profile" | "workspace"')
		expect(tokensSource).toMatch(
			/private async loadWalletState\([\s\S]*walletScope: QreditWalletScope = "global_profile"[\s\S]*globalProfileQreditWallets/
		)
		expect(tokensSource).toMatch(
			/private async loadWalletBucketsTx\([\s\S]*globalProfileQreditWallets\.bonusTokens[\s\S]*globalProfileQreditWallets\.purchasedTokens/
		)
		expect(tokensSource).toMatch(
			/syncWalletWithBilleroo\([\s\S]*walletScopeForWorkspace\(userId,\s*workspaceSubOrgId\)[\s\S]*globalProfileQreditLedger/
		)
		expect(grantSource).toMatch(/walletScope:\s*"workspace"/)
	})

	it("document review token estimate uses the ENP's wallet workspace for the actor", () => {
		expect(tokensSource).toMatch(
			/async getDocumentReviewTokenEstimate\([\s\S]*resolveEnpWalletWorkspaceForActor\(ctx,\s*enpUserId\)[\s\S]*syncWalletWithBilleroo\(enpUserId,\s*workspaceSubOrgId\)/
		)
		expect(tokensSource).toMatch(
			/async resolveEnpWalletWorkspaceForActor\([\s\S]*ctx\.userId === enpUserId\) return this\.workspaceFromCtx\(ctx\)[\s\S]*firmSubOrgIdForEnpUser\(enpUserId\)/
		)
	})

	it("session charge resolves ENP wallet via resolveWorkspaceForAppointment", () => {
		expect(tokensSource).toMatch(
			/chargeSessionTokensForCompletedSession[\s\S]*resolveWorkspaceForAppointment\(\s*appointmentId,\s*row\.enpUserId\s*\)/
		)
		expect(tokensSource).toMatch(/atomicApplySessionTokenDebit\(tx,\s*\{[\s\S]*workspaceSubOrgId/)
		expect(tokensSource).toContain("resolveEnpSessionWalletWorkspace")
		expect(tokensSource).toMatch(
			/resolveWorkspaceForAppointment[\s\S]*stampedKind === "firm"|resolveEnpSessionWalletWorkspace/
		)
	})

	it("firm grants credit the firm workspace wallet", () => {
		expect(grantSource).toMatch(/transferToEnp[\s\S]*const workspaceSubOrgId = input\.subOrgId/)
		expect(grantSource).toMatch(
			/atomicCreditTokenWalletAgainstDebt\(tx,\s*\{[\s\S]*workspaceSubOrgId/
		)
		expect(grantSource).toMatch(/eq\(clientTokenWallets\.workspaceSubOrgId,\s*subOrgId\)/)
	})
})
