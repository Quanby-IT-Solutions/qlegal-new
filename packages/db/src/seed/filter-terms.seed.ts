/* eslint-disable no-console */
import "dotenv/config"

import { drizzle } from "drizzle-orm/node-postgres"
import { Pool } from "pg"

import { messageFilterTerms, schema } from "../schema.js"
import { CURATED_FILTER_TERMS, LDNOOBW_FALLBACK, type FilterTermSeed } from "./filter-terms.data.js"
import { normalize } from "./filter-terms.normalize.js"

const LDNOOBW_URLS = {
	en: "https://raw.githubusercontent.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words/master/en",
	tl: "https://raw.githubusercontent.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words/master/tl",
} as const

function parseTerms(body: string): string[] {
	return body
		.split(/\r?\n/)
		.map(line => line.trim())
		.filter(line => line.length > 0 && !line.startsWith("#"))
}

async function fetchLdnoobw(language: "en" | "tl"): Promise<string[]> {
	try {
		const response = await fetch(LDNOOBW_URLS[language])
		if (!response.ok) throw new Error(`HTTP ${response.status}`)
		const terms = parseTerms(await response.text())
		return terms.length > 0 ? terms : LDNOOBW_FALLBACK[language]
	} catch (error) {
		console.warn(`Using committed ${language} filter fallback:`, error)
		return LDNOOBW_FALLBACK[language]
	}
}

function uniqueSeeds(seeds: FilterTermSeed[]): Array<typeof messageFilterTerms.$inferInsert> {
	const byNormalized = new Map<string, typeof messageFilterTerms.$inferInsert>()
	const now = new Date()

	for (const seed of seeds) {
		const normalized = normalize(seed.term)
		if (!normalized) continue
		byNormalized.set(normalized, {
			term: seed.term,
			normalized,
			language: seed.language,
			category: seed.category,
			action: seed.action,
			isActive: true,
			createdAt: now,
			updatedAt: now,
		})
	}

	return Array.from(byNormalized.values())
}

async function seedFilterTerms() {
	const connectionString = process.env.DATABASE_URL
	if (!connectionString) throw new Error("DATABASE_URL environment variable is not set")

	const [english, tagalog] = await Promise.all([fetchLdnoobw("en"), fetchLdnoobw("tl")])
	const seeds = uniqueSeeds([
		...english.map(term => ({
			term,
			language: "en" as const,
			category: "profanity" as const,
			action: "mask" as const,
		})),
		...tagalog.map(term => ({
			term,
			language: "tl" as const,
			category: "profanity" as const,
			action: "mask" as const,
		})),
		...CURATED_FILTER_TERMS,
	])

	const pool = new Pool({ connectionString })
	const db = drizzle({ client: pool, schema })

	try {
		await db
			.insert(messageFilterTerms)
			.values(seeds)
			.onConflictDoNothing({ target: messageFilterTerms.normalized })

		console.log(`Seeded ${seeds.length} message filter terms.`)
		console.log(`Spot check: t1wala -> ${normalize("t1wala")}`)
	} finally {
		await pool.end()
	}
}

void seedFilterTerms().catch(error => {
	console.error("Message filter term seeding failed.")
	console.error(error)
	process.exitCode = 1
})
