import { z } from "zod"

import { TimestampFields } from "../shared/schemas.js"

export const AiGenerateInputSchema = z.object({
	templateType: z.string(),
	parameters: z.record(z.string(), z.unknown()),
	language: z.enum(["en", "fil"]).default("en"),
})

export const AiGenerateResultSchema = z.object({
	id: z.string(),
	content: z.string(),
	templateType: z.string(),
	tokensUsed: z.number().int(),
	...TimestampFields,
})

export const AiAnalyzeInputSchema = z.object({
	documentUrl: z.string().url(),
	analysisType: z.enum(["compliance", "summary", "risk", "full"]),
})

export const AiAnalysisResultSchema = z.object({
	id: z.string(),
	documentUrl: z.string(),
	analysisType: z.string(),
	summary: z.string(),
	findings: z.array(
		z.object({
			category: z.string(),
			severity: z.enum(["info", "warning", "critical"]),
			description: z.string(),
			suggestion: z.string().nullable(),
		})
	),
	overallScore: z.number().min(0).max(100).nullable(),
	...TimestampFields,
})

export const AiChatMessageSchema = z.object({
	role: z.enum(["user", "assistant"]),
	content: z.string(),
	timestamp: z.string(),
})

export const AiChatInputSchema = z.object({
	message: z.string().min(1),
	conversationId: z.string().optional(),
	context: z.string().optional(),
})

export const AiChatResponseSchema = z.object({
	conversationId: z.string(),
	reply: z.string(),
	messages: z.array(AiChatMessageSchema),
})

export type AiGenerateResult = z.infer<typeof AiGenerateResultSchema>
export type AiAnalysisResult = z.infer<typeof AiAnalysisResultSchema>
export type AiChatResponse = z.infer<typeof AiChatResponseSchema>
