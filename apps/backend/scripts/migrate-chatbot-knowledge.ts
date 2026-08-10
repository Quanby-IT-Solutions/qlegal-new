import "dotenv/config"

import type { ChatbotSection } from "@repo/contracts"
import { chatbotKnowledgeItems } from "@repo/db/schema"
import { createDBClient } from "@repo/db/client"
import {
	ABOUT_QUICK_ANSWERS,
	CONTACT_QUICK_ANSWERS,
	ENP_COMMISSION_QUICK_ANSWERS,
	FAQ_ENTRIES,
	HOW_IT_WORKS_QUICK_ANSWERS,
	PARTNER_QUICK_ANSWERS,
	type FaqEntry,
} from "../src/modules/v1/chatbot/faq-answers.js"
import { KNOWLEDGE_CHUNKS } from "../src/modules/v1/chatbot/knowledge.js"

type Row = typeof chatbotKnowledgeItems.$inferInsert

function chunkRows(): Row[] {
	return KNOWLEDGE_CHUNKS.map(chunk => ({
		section: chunk.section,
		kind: "chunk" as const,
		heading: chunk.heading,
		question: null,
		answerText: chunk.text,
		source: "manual" as const,
	}))
}

function quickAnswerRows(entries: FaqEntry[], section: ChatbotSection): Row[] {
	return entries.map(entry => ({
		section,
		kind: "quick_answer" as const,
		heading: entry.question,
		question: entry.question,
		answerText: entry.answer,
		source: "manual" as const,
	}))
}

async function main(): Promise<void> {
	const databaseUrl = process.env.DATABASE_URL
	if (!databaseUrl) {
		throw new Error("DATABASE_URL environment variable is not set")
	}

	const db = createDBClient(databaseUrl)

	const existingRows = await db
		.select({ id: chatbotKnowledgeItems.id })
		.from(chatbotKnowledgeItems)
		.limit(1)

	if (existingRows.length > 0) {
		// eslint-disable-next-line no-console
		console.log("chatbot_knowledge_items already has rows — skipping (already migrated).")
		return
	}

	const rows: Row[] = [
		...chunkRows(),
		...quickAnswerRows(FAQ_ENTRIES, "faqs"),
		...quickAnswerRows(ABOUT_QUICK_ANSWERS, "about"),
		...quickAnswerRows(HOW_IT_WORKS_QUICK_ANSWERS, "how-it-works"),
		...quickAnswerRows(CONTACT_QUICK_ANSWERS, "contact"),
		...quickAnswerRows(ENP_COMMISSION_QUICK_ANSWERS, "enp-commission"),
		...quickAnswerRows(PARTNER_QUICK_ANSWERS, "partners"),
	]

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	await db.insert(chatbotKnowledgeItems).values(rows as any)
	// eslint-disable-next-line no-console
	console.log(`Inserted ${rows.length} chatbot_knowledge_items rows.`)
}

main()
	.then(() => process.exit(0))
	.catch(error => {
		// eslint-disable-next-line no-console
		console.error(error)
		process.exit(1)
	})
