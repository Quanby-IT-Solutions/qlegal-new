import { Injectable, Logger, type OnModuleInit } from "@nestjs/common"
import { eq } from "drizzle-orm"

import type { ChatbotSection } from "@repo/contracts"
import { chatbotKnowledgeItems } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { ChatbotOpenAiClient } from "./openai.client"

export type KnowledgeItem = {
	id: number
	section: ChatbotSection
	kind: "chunk" | "quick_answer"
	heading: string
	question: string | null
	answerText: string
	isFeatured: boolean
}

export type FeaturedQuestion = {
	question: string
	section: ChatbotSection
}

export type RetrievedChunk = {
	chunk: KnowledgeItem
	score: number
}

export type QuickAnswerMatch = {
	answerText: string
	section: ChatbotSection
}

function cosineSimilarity(a: number[], b: number[]): number {
	let dot = 0
	let normA = 0
	let normB = 0
	for (let i = 0; i < a.length; i++) {
		dot += a[i]! * b[i]!
		normA += a[i]! * a[i]!
		normB += b[i]! * b[i]!
	}
	if (normA === 0 || normB === 0) return 0
	return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}

const STOP_WORDS = new Set([
	"a",
	"an",
	"the",
	"is",
	"are",
	"do",
	"does",
	"can",
	"i",
	"to",
	"for",
	"of",
	"in",
	"on",
	"what",
	"who",
	"how",
	"my",
	"your",
	"it",
	"be",
	"and",
	"or",
])

function keywordsOf(text: string): Set<string> {
	return new Set(
		text
			.toLowerCase()
			.replace(/[^a-z0-9\s]/g, " ")
			.split(/\s+/)
			.filter(word => word.length > 2 && !STOP_WORDS.has(word))
	)
}

/** Exported standalone for unit testing — overlap score between two arbitrary strings. */
export function keywordOverlapScore(a: string, b: string): number {
	const aWords = keywordsOf(a)
	const bWords = keywordsOf(b)
	if (aWords.size === 0 || bWords.size === 0) return 0
	let overlap = 0
	for (const word of aWords) {
		if (bWords.has(word)) overlap++
	}
	return overlap / Math.max(aWords.size, bWords.size)
}

const QUICK_ANSWER_MATCH_THRESHOLD = 0.6

/**
 * Single in-memory store for both retrieval chunks and quick-answers, loaded from
 * `chatbot_knowledge_items` at boot. Kept in sync with the DB by `reembedItem`/`removeItem`,
 * called by AdminService after every knowledge-item write. The corpus is small (low hundreds
 * of rows), so an in-memory index is simpler and cheaper than a vector database.
 */
@Injectable()
export class ChatbotKnowledgeIndexService implements OnModuleInit {
	private readonly logger = new Logger(ChatbotKnowledgeIndexService.name)
	private vectors: { item: KnowledgeItem; embedding: number[] }[] = []
	private quickAnswers: KnowledgeItem[] = []
	private ready = false

	constructor(private readonly openai: ChatbotOpenAiClient) {}

	async onModuleInit(): Promise<void> {
		// Quick-answer matching needs zero OpenAI calls, so it must load regardless of
		// whether embeddings are configured — otherwise FAQ shortcuts silently break
		// whenever CHATBOT_OPENAI_API_KEY is unset (a regression from the old static-file
		// system). Only the embedding loop below (retrieval `chunk` items) needs OpenAI.
		let items: KnowledgeItem[]
		try {
			const rows = await db.select().from(chatbotKnowledgeItems)
			items = rows.map(row => this.toItem(row))
			this.quickAnswers = items.filter(item => item.kind === "quick_answer")
		} catch (error) {
			this.logger.error(
				`Failed to load chatbot knowledge items: ${error instanceof Error ? error.message : String(error)}`
			)
			return
		}

		if (!this.openai.isConfigured()) {
			this.logger.warn(
				`CHATBOT_OPENAI_API_KEY unset — retrieval disabled, ${this.quickAnswers.length} quick answers still loaded`
			)
			return
		}

		try {
			const chunkItems = items.filter(item => item.kind === "chunk")
			this.vectors = await Promise.all(
				chunkItems.map(async item => ({
					item,
					embedding: await this.openai.embed(`${item.heading}\n${item.answerText}`),
				}))
			)
			this.ready = true
			this.logger.log(
				`Chatbot knowledge index ready (${this.vectors.length} chunks, ${this.quickAnswers.length} quick answers)`
			)
		} catch (error) {
			this.logger.error(
				`Failed to build chatbot knowledge index: ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}

	isReady(): boolean {
		return this.ready
	}

	retrieve(queryEmbedding: number[], topK: number): RetrievedChunk[] {
		return this.vectors
			.map(({ item, embedding }) => ({
				chunk: item,
				score: cosineSimilarity(queryEmbedding, embedding),
			}))
			.sort((a, b) => b.score - a.score)
			.slice(0, topK)
	}

	/** Admin-curated quick_answer items to show as greeting chips in the chatbot widget. */
	getFeaturedQuestions(): FeaturedQuestion[] {
		return this.quickAnswers
			.filter(item => item.isFeatured)
			.map(item => ({ question: item.question ?? item.heading, section: item.section }))
	}

	matchQuickAnswer(message: string): QuickAnswerMatch | null {
		let best: { item: KnowledgeItem; score: number } | null = null
		for (const item of this.quickAnswers) {
			const score = keywordOverlapScore(message, item.question ?? item.heading)
			if (!best || score > best.score) best = { item, score }
		}
		if (best && best.score >= QUICK_ANSWER_MATCH_THRESHOLD) {
			return { answerText: best.item.answerText, section: best.item.section }
		}
		return null
	}

	/** Re-embeds (chunk) or re-indexes (quick_answer) a single item after an admin create/update. */
	async reembedItem(id: number): Promise<void> {
		const [row] = await db
			.select()
			.from(chatbotKnowledgeItems)
			.where(eq(chatbotKnowledgeItems.id, id))
			.limit(1)
		if (!row) return
		const item = this.toItem(row)
		this.removeItem(id)
		if (item.kind === "chunk") {
			if (!this.openai.isConfigured()) return
			const embedding = await this.openai.embed(`${item.heading}\n${item.answerText}`)
			this.vectors.push({ item, embedding })
		} else {
			this.quickAnswers.push(item)
		}
	}

	/** Removes a single item after an admin delete (or before reembedItem re-adds it). */
	removeItem(id: number): void {
		this.vectors = this.vectors.filter(v => v.item.id !== id)
		this.quickAnswers = this.quickAnswers.filter(q => q.id !== id)
	}

	private toItem(row: typeof chatbotKnowledgeItems.$inferSelect): KnowledgeItem {
		return {
			id: row.id,
			section: row.section as ChatbotSection,
			kind: row.kind,
			heading: row.heading,
			question: row.question,
			answerText: row.answerText,
			isFeatured: row.isFeatured,
		}
	}
}
