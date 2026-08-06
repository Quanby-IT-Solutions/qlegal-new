/**
 * One-time: migrate client_wallets PHP balances into client_token_wallets
 * (floor(php / 50) tokens + residual_php). Idempotent per user via wallet_migration ledger.
 *
 * Usage (from repo root):
 *   pnpm --filter @repo/db exec tsx scripts/migrate-client-wallets-to-tokens.ts
 *   # or dry-run:
 *   DRY_RUN=1 pnpm --filter @repo/db exec tsx scripts/migrate-client-wallets-to-tokens.ts
 *
 * Loads env from apps/backend/.env when present.
 */
import { config } from "dotenv"
import { resolve } from "node:path"

config({ path: resolve(process.cwd(), "apps/backend/.env") })
config({ path: resolve(process.cwd(), "../../apps/backend/.env") })
config({ path: resolve(process.cwd(), ".env") })
config()

import { and, eq, inArray } from "drizzle-orm"

import { createDBClient } from "../src/client.js"
import {
	clientTokenLedger,
	clientTokenWallets,
	clientWalletLedger,
	clientWallets,
} from "../src/schema.js"

const CLIENT_TOKEN_PHP_PER_TOKEN = 50

function splitPhpIntoTokensAndResidual(
	php: number,
	rate: number
): { tokens: number; residualPhp: number } {
	const n = Math.max(0, Math.floor(Number(php) || 0))
	const r = Math.max(1, Math.floor(Number(rate) || 0))
	return { tokens: Math.floor(n / r), residualPhp: n % r }
}

function applyTokenCreditAgainstDebt(input: {
	availableTokens: number
	tokenDebt: number
	creditTokens: number
}): { availableTokens: number; tokenDebt: number } {
	let debt = Math.max(0, Math.floor(input.tokenDebt))
	let available = Math.max(0, Math.floor(input.availableTokens))
	let credit = Math.max(0, Math.floor(input.creditTokens))
	const repay = Math.min(debt, credit)
	debt -= repay
	credit -= repay
	available += credit
	return { availableTokens: available, tokenDebt: debt }
}

function assertNotProduction(): void {
	if (process.env.NODE_ENV === "production" && process.env.ALLOW_WALLET_TOKEN_MIGRATION !== "true") {
		console.error(
			"Refusing to run in production without ALLOW_WALLET_TOKEN_MIGRATION=true"
		)
		process.exit(1)
	}
}

async function main(): Promise<void> {
	assertNotProduction()
	const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true"
	const databaseUrl = process.env.DATABASE_URL?.trim()
	if (!databaseUrl) {
		console.error("DATABASE_URL is required")
		process.exit(1)
	}

	const db = createDBClient(databaseUrl)
	const rate = CLIENT_TOKEN_PHP_PER_TOKEN
	const wallets = await db.select().from(clientWallets)

	let usersMigrated = 0
	let tokensCredited = 0
	let residualPhpTotal = 0

	for (const w of wallets) {
		const php = Math.max(0, Math.floor(w.availableBalancePhp ?? 0))
		if (php <= 0) continue

		const already = await db
			.select({ id: clientTokenLedger.id })
			.from(clientTokenLedger)
			.where(
				and(
					eq(clientTokenLedger.userId, w.userId),
					eq(clientTokenLedger.entryType, "wallet_migration")
				)
			)
			.limit(1)
		if (already[0]) {
			console.log(`skip ${w.userId}: already migrated`)
			continue
		}

		const [tokenWallet] = await db
			.select()
			.from(clientTokenWallets)
			.where(eq(clientTokenWallets.userId, w.userId))
			.limit(1)

		const beforeTokens = tokenWallet?.availableTokens ?? 0
		const beforeDebt = tokenWallet?.tokenDebt ?? 0
		const beforeResidual = tokenWallet?.residualPhp ?? 0
		const combined = php + beforeResidual
		const { tokens, residualPhp } = splitPhpIntoTokensAndResidual(combined, rate)
		const applied = applyTokenCreditAgainstDebt({
			availableTokens: beforeTokens,
			tokenDebt: beforeDebt,
			creditTokens: tokens,
		})

		console.log(
			`${dryRun ? "[dry-run] " : ""}migrate ${w.userId}: ₱${php} → ${tokens} tokens + ₱${residualPhp} residual`
		)

		if (dryRun) {
			usersMigrated += 1
			tokensCredited += tokens
			residualPhpTotal += residualPhp
			continue
		}

		const now = new Date()
		await db.transaction(async tx => {
			if (!tokenWallet) {
				await tx.insert(clientTokenWallets).values({
					userId: w.userId,
					availableTokens: applied.availableTokens,
					tokenDebt: applied.tokenDebt,
					residualPhp,
					createdAt: now,
					updatedAt: now,
				})
			} else {
				await tx
					.update(clientTokenWallets)
					.set({
						availableTokens: applied.availableTokens,
						tokenDebt: applied.tokenDebt,
						residualPhp,
						updatedAt: now,
					})
					.where(eq(clientTokenWallets.userId, w.userId))
			}

			await tx.insert(clientTokenLedger).values({
				userId: w.userId,
				amountTokens: tokens,
				balanceAfterTokens: applied.availableTokens,
				entryType: "wallet_migration",
				metadata: {
					migratedPhp: php,
					phpPerToken: rate,
					residualPhpAfter: residualPhp,
				},
				createdAt: now,
			})

			await tx
				.update(clientWallets)
				.set({ availableBalancePhp: 0, updatedAt: now })
				.where(eq(clientWallets.userId, w.userId))

			await tx
				.update(clientWalletLedger)
				.set({ remainingPhp: 0 })
				.where(
					and(
						eq(clientWalletLedger.userId, w.userId),
						inArray(clientWalletLedger.entryType, ["cancel_credit", "migration"])
					)
				)

			await tx.insert(clientWalletLedger).values({
				userId: w.userId,
				amountPhp: -php,
				balanceAfterPhp: 0,
				remainingPhp: null,
				entryType: "migration",
				metadata: { migratedToTokens: true, tokensCredited: tokens },
				createdAt: now,
			})
		})

		usersMigrated += 1
		tokensCredited += tokens
		residualPhpTotal += residualPhp
	}

	console.log(
		JSON.stringify(
			{ dryRun, usersMigrated, tokensCredited, residualPhpTotal },
			null,
			2
		)
	)
	process.exit(0)
}

main().catch(err => {
	console.error(err)
	process.exit(1)
})
