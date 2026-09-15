import { z } from "zod"

export const CHATBOT_SCOPE_SECTIONS = [
	"how-it-works",
	"features",
	"verify",
	"compliance",
	"faqs",
	"contact",
	"enp-commission",
	"partners",
	"about",
] as const

export const ChatbotSectionSchema = z.enum(CHATBOT_SCOPE_SECTIONS)

export const ChatbotHistoryMessageSchema = z.object({
	role: z.enum(["user", "assistant"]),
	content: z.string().trim().min(1).max(1000),
})

export const ChatSiteBotInputSchema = z.object({
	message: z.string().trim().min(1, "Message is required").max(500, "Keep it under 500 characters"),
	history: z.array(ChatbotHistoryMessageSchema).max(6).optional(),
	/** Client-generated id (persisted in localStorage), used only as an additional rate-limit key. */
	sessionId: z.string().trim().min(1).max(100).optional(),
})

export const ChatSiteBotResultSchema = z.object({
	reply: z.string().trim().min(1),
	section: ChatbotSectionSchema.nullable(),
})

export const ChatbotFeaturedQuestionSchema = z.object({
	question: z.string(),
	section: ChatbotSectionSchema,
})

export type ChatbotSection = z.infer<typeof ChatbotSectionSchema>
export type ChatbotHistoryMessage = z.infer<typeof ChatbotHistoryMessageSchema>
export type ChatSiteBotInput = z.infer<typeof ChatSiteBotInputSchema>
export type ChatSiteBotResult = z.infer<typeof ChatSiteBotResultSchema>
export type ChatbotFeaturedQuestion = z.infer<typeof ChatbotFeaturedQuestionSchema>
