import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("token cancel_credit → peso wallet migration", () => {
	it("credits client_wallets and zeroes remaining token cancel_credit rows", () => {
		const sql = readFileSync(
			join(
				__dirname,
				"../../../../../../packages/db/src/migrations/20260917023000_migrate_token_cancel_credit_to_peso_wallet/migration.sql"
			),
			"utf8"
		)
		expect(sql).toContain('INSERT INTO "client_wallets"')
		expect(sql).toContain('INSERT INTO "client_wallet_ledger"')
		expect(sql).toContain("'migration'")
		expect(sql).toContain("cancel_credit")
		expect(sql).toContain('"remaining_value_php" = 0')
		expect(sql).toContain("migratedRemainingToPesoWallet")
	})
})
