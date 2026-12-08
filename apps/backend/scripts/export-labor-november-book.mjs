#!/usr/bin/env node
/**
 * Export Atty Labor's November 2026 notarial book PDF (same renderer as monthly submit).
 *
 * From apps/backend:
 *   DATABASE_URL="<qsign-prod>" node --import tsx scripts/export-labor-november-book.mjs
 */
import { config } from "dotenv"
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = dirname(fileURLToPath(import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const ENP_ID = "zYC4zZ6qNZUHSJxV1EOtvAdajv0ruWWs"
const BOOK_YEAR_KEY = "2026-11"
const OUT_DIR = resolve(__dirname, "../../../tmp")
const OUT_FILE = resolve(OUT_DIR, "labor-notarial-book-2026-11.pdf")

async function main() {
	if (!process.env.DATABASE_URL?.trim()) {
		console.error("DATABASE_URL is required (qsign-prod)")
		process.exit(1)
	}
	process.env.CORS_ORIGINS ??= "http://localhost:3001"
	process.env.BETTER_AUTH_SECRET ??= "export-book-temp-secret"
	process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost:3001"
	process.env.NODE_ENV ??= "development"

	const { Logger } = await import("@nestjs/common")
	const { RegistryService } = await import("../src/modules/v1/registry/registry.service.ts")
	const { dbPool } = await import("../src/common/database/database.client.ts")

	const log = new Logger("export-labor-november-book")
	for (const level of ["warn", "log", "debug", "error"]) {
		log[level] = (...args) => console[level === "log" ? "log" : level](...args)
	}
	const svc = Object.assign(Object.create(RegistryService.prototype), { log })

	const acts = await svc.findAllForEnp(ENP_ID, { runMaintenance: false })
	const monthActs = acts.filter(
		a => svc.bookYearKeyFromExecutedAt(a.executedAt) === BOOK_YEAR_KEY
	)

	console.log(`Loaded ${acts.length} acts; ${monthActs.length} in ${BOOK_YEAR_KEY}`)
	if (monthActs.length === 0) {
		console.error("No November 2026 entries found")
		process.exit(1)
	}

	const pdfBytes = await svc.renderMonthlyBookPdf(ENP_ID, BOOK_YEAR_KEY, monthActs)
	mkdirSync(OUT_DIR, { recursive: true })
	writeFileSync(OUT_FILE, pdfBytes)
	console.log(`Wrote ${OUT_FILE} (${pdfBytes.length} bytes)`)

	await dbPool.end()
}

main().catch(async err => {
	console.error(err instanceof Error ? err.stack || err.message : err)
	try {
		const { dbPool } = await import("../src/common/database/database.client.ts")
		await dbPool.end()
	} catch {
		/* ignore */
	}
	process.exit(1)
})
