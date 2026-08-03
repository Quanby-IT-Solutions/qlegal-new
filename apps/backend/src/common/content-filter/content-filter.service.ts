import { Injectable, Logger, OnModuleInit } from "@nestjs/common"
import { eq } from "drizzle-orm"

import { messageFilterTerms } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { normalizeWithMap } from "./normalize"

export type FilterTermAction = "mask" | "block"
export type FilterTermCategory = "profanity" | "slur" | "competitor"

export type FilterVerdict = {
	blocked: { term: string; category: string }[]
	maskedText: string
	masked: boolean
}

type CachedFilterTerm = {
	normalized: string
	category: FilterTermCategory
	action: FilterTermAction
}

function isWordChar(value: string | undefined): boolean {
	return typeof value === "string" && /^[a-z0-9]$/.test(value)
}

function hasWordBoundary(text: string, start: number, end: number): boolean {
	return !isWordChar(text[start - 1]) && !isWordChar(text[end])
}

@Injectable()
export class ContentFilterService implements OnModuleInit {
	private readonly logger = new Logger(ContentFilterService.name)
	private readonly terms = new Map<string, CachedFilterTerm>()

	async onModuleInit(): Promise<void> {
		try {
			await this.refresh()
		} catch (error) {
			// Fail open so a down DB during boot does not take the whole API offline.
			this.logger.warn(
				`Content filter terms unavailable at startup; continuing with empty cache. ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		}
	}

	async refresh(): Promise<void> {
		const rows = await db
			.select({
				normalized: messageFilterTerms.normalized,
				category: messageFilterTerms.category,
				action: messageFilterTerms.action,
			})
			.from(messageFilterTerms)
			.where(eq(messageFilterTerms.isActive, true))

		this.terms.clear()
		for (const row of rows) {
			this.terms.set(row.normalized, row)
		}
	}

	getActiveTerms(): CachedFilterTerm[] {
		return Array.from(this.terms.values())
	}

	scan(text: string): FilterVerdict {
		const normalized = normalizeWithMap(text)
		const blocked: FilterVerdict["blocked"] = []
		const maskRanges: Array<{ start: number; end: number }> = []

		for (const term of this.terms.values()) {
			const normalizedTerm = term.normalized.trim()
			if (!normalizedTerm) continue

			const matches = this.findMatches(normalized.text, normalizedTerm, term.action)
			for (const match of matches) {
				if (term.action === "block") {
					blocked.push({ term: normalizedTerm, category: term.category })
					continue
				}

				const first = normalized.map[match.start]
				const last = normalized.map[match.end - 1]
				if (first && last) maskRanges.push({ start: first.start, end: last.end })
			}
		}

		if (maskRanges.length === 0) {
			return { blocked: dedupeBlocked(blocked), maskedText: text, masked: false }
		}

		const chars = Array.from(text)
		for (const range of mergeRanges(maskRanges)) {
			for (let index = range.start; index < range.end; index += 1) {
				if (chars[index] && !/\s/.test(chars[index] ?? "")) chars[index] = "*"
			}
		}

		return { blocked: dedupeBlocked(blocked), maskedText: chars.join(""), masked: true }
	}

	private findMatches(
		normalizedText: string,
		normalizedTerm: string,
		action: FilterTermAction
	): Array<{ start: number; end: number }> {
		const matches: Array<{ start: number; end: number }> = []
		let cursor = 0
		while (cursor < normalizedText.length) {
			const start = normalizedText.indexOf(normalizedTerm, cursor)
			if (start === -1) break
			const end = start + normalizedTerm.length
			if (hasWordBoundary(normalizedText, start, end)) matches.push({ start, end })
			cursor = start + 1
		}

		if (matches.length > 0 || action !== "block" || normalizedTerm.length < 4) return matches

		const start = normalizedText.indexOf(normalizedTerm)
		return start === -1 ? [] : [{ start, end: start + normalizedTerm.length }]
	}
}

function mergeRanges(
	ranges: Array<{ start: number; end: number }>
): Array<{ start: number; end: number }> {
	const sorted = [...ranges].sort((a, b) => a.start - b.start)
	const merged: Array<{ start: number; end: number }> = []

	for (const range of sorted) {
		const previous = merged.at(-1)
		if (!previous || range.start > previous.end) {
			merged.push({ ...range })
			continue
		}
		previous.end = Math.max(previous.end, range.end)
	}

	return merged
}

function dedupeBlocked(blocked: FilterVerdict["blocked"]): FilterVerdict["blocked"] {
	const seen = new Set<string>()
	return blocked.filter(item => {
		const key = `${item.term}:${item.category}`
		if (seen.has(key)) return false
		seen.add(key)
		return true
	})
}
