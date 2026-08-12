import { Injectable } from "@nestjs/common"
import OpenAI from "openai"

import { env } from "@/config/env.config"

@Injectable()
export class ChatbotOpenAiClient {
	private readonly client: OpenAI | null

	constructor() {
		const apiKey = env.CHATBOT_OPENAI_API_KEY?.trim()
		this.client = apiKey ? new OpenAI({ apiKey }) : null
	}

	isConfigured(): boolean {
		return this.client !== null
	}

	async embed(text: string): Promise<number[]> {
		if (!this.client) {
			throw new Error("Chatbot OpenAI client is not configured")
		}
		const response = await this.client.embeddings.create({
			model: env.CHATBOT_EMBEDDING_MODEL,
			input: text,
		})
		const embedding = response.data[0]?.embedding
		if (!embedding) {
			throw new Error("OpenAI returned no embedding")
		}
		return embedding
	}

	async chat(system: string, user: string): Promise<string> {
		if (!this.client) {
			throw new Error("Chatbot OpenAI client is not configured")
		}
		const completion = await this.client.chat.completions.create({
			model: env.CHATBOT_OPENAI_MODEL,
			max_tokens: 400,
			temperature: 0.2,
			messages: [
				{ role: "system", content: system },
				{ role: "user", content: user },
			],
		})
		const content = completion.choices[0]?.message?.content
		if (!content) {
			throw new Error("OpenAI returned no completion content")
		}
		return content
	}

	async extractTextFromImage(imageBase64: string, mimeType: string): Promise<string> {
		if (!this.client) {
			throw new Error("Chatbot OpenAI client is not configured")
		}
		const completion = await this.client.chat.completions.create({
			model: env.CHATBOT_OPENAI_MODEL,
			max_tokens: 1500,
			temperature: 0,
			messages: [
				{
					role: "user",
					content: [
						{
							type: "text",
							text: "Extract all readable text from this image, verbatim. Return only the extracted text, no commentary.",
						},
						{ type: "image_url", image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
					],
				},
			],
		})
		const content = completion.choices[0]?.message?.content
		if (!content) {
			throw new Error("OpenAI returned no extraction content")
		}
		return content
	}
}
