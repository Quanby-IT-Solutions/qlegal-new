import { Injectable, Logger, type OnModuleInit } from "@nestjs/common"

import { KNOWLEDGE_CHUNKS, type KnowledgeChunk } from "./knowledge"
import { ChatbotOpenAiClient } from "./openai.client"

export type RetrievedChunk = {
	chunk: KnowledgeChunk
	score: number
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

/**
 * Embeds the static knowledge base once at startup and answers cosine-similarity
 * retrieval queries from memory. The corpus is small (dozens of short chunks),
 * so an in-memory index is simpler and cheaper than a vector database.
 */
@Injectable()
export class ChatbotKnowledgeIndexService implements OnModuleInit {
	private readonly logger = new Logger(ChatbotKnowledgeIndexService.name)
	private vectors: { chunk: KnowledgeChunk; embedding: number[] }[] = []
	private ready = false

	constructor(private readonly openai: ChatbotOpenAiClient) {}

	async onModuleInit(): Promise<void> {
		if (!this.openai.isConfigured()) {
			this.logger.warn("CHATBOT_OPENAI_API_KEY unset — chatbot knowledge index disabled")
			return
		}
		try {
			this.vectors = await Promise.all(
				KNOWLEDGE_CHUNKS.map(async chunk => ({
					chunk,
					embedding: await this.openai.embed(`${chunk.heading}\n${chunk.text}`),
				}))
			)
			this.ready = true
			this.logger.log(`Chatbot knowledge index ready (${this.vectors.length} chunks)`)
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
			.map(({ chunk, embedding }) => ({
				chunk,
				score: cosineSimilarity(queryEmbedding, embedding),
			}))
			.sort((a, b) => b.score - a.score)
			.slice(0, topK)
	}
}
