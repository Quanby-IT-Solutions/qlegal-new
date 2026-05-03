import { Injectable } from "@nestjs/common"

import {
	mockAiAnalysisResult,
	mockAiChatHistory,
	mockAiGenerateResult,
} from "../mock-data/contract-ai.fixtures"

@Injectable()
export class ContractAiService {
	private chatSessions = new Map<string, { role: "user" | "assistant"; content: string; timestamp: string }[]>()

	generate(data: { templateType: string; parameters: Record<string, unknown>; language?: string }) {
		const now = new Date().toISOString()
		return {
			...mockAiGenerateResult,
			id: `ai_gen_${Date.now()}`,
			templateType: data.templateType,
			createdAt: now,
			updatedAt: now,
		}
	}

	analyze(data: { documentUrl: string; analysisType: string }) {
		const now = new Date().toISOString()
		return {
			...mockAiAnalysisResult,
			id: `ai_analysis_${Date.now()}`,
			documentUrl: data.documentUrl,
			analysisType: data.analysisType,
			createdAt: now,
			updatedAt: now,
		}
	}

	chat(data: { message: string; conversationId?: string; context?: string }) {
		const conversationId = data.conversationId ?? `chat_${Date.now()}`
		const now = new Date().toISOString()

		if (!this.chatSessions.has(conversationId)) {
			this.chatSessions.set(conversationId, [...mockAiChatHistory])
		}

		const messages = this.chatSessions.get(conversationId)!
		messages.push({ role: "user" as const, content: data.message, timestamp: now })

		const reply = `Based on Philippine notarial law, here's what I found regarding "${data.message.substring(0, 50)}": This is a mock AI response. In production, this would connect to an LLM for contract-specific legal guidance.`
		messages.push({ role: "assistant" as const, content: reply, timestamp: now })

		return { conversationId, reply, messages }
	}
}
