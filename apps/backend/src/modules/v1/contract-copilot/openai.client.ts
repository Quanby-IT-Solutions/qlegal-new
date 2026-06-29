import { Injectable } from "@nestjs/common"
import OpenAI from "openai"
import { zodResponseFormat } from "openai/helpers/zod"
import type { z } from "zod"

import { env } from "@/config/env.config"

import type { ContractCopilotPrompt } from "./prompts"

export type StructuredCompletion<T> = {
	output: T
	model: string
	tokensUsed: number | null
}

@Injectable()
export class ContractCopilotOpenAiClient {
	private readonly client: OpenAI | null

	constructor() {
		const apiKey = env.CONTRACT_COPILOT_OPENAI_API_KEY?.trim()
		this.client = apiKey ? new OpenAI({ apiKey }) : null
	}

	isConfigured(): boolean {
		return this.client !== null
	}

	async *streamText(prompt: ContractCopilotPrompt): AsyncGenerator<string> {
		if (!this.client) {
			throw new Error("Contract Copilot OpenAI client is not configured")
		}

		const stream = await this.client.chat.completions.create(
			{
				model: env.CONTRACT_COPILOT_OPENAI_MODEL,
				messages: [
					{ role: "system", content: prompt.system },
					{ role: "user", content: prompt.user },
				],
				stream: true,
			},
			{ timeout: env.CONTRACT_COPILOT_OPENAI_TIMEOUT_MS }
		)

		for await (const chunk of stream) {
			const content = chunk.choices[0]?.delta?.content
			if (content) yield content
		}
	}

	async complete<TSchema extends z.ZodType>(
		schema: TSchema,
		schemaName: string,
		prompt: ContractCopilotPrompt
	): Promise<StructuredCompletion<z.infer<TSchema>>> {
		if (!this.client) {
			throw new Error("Contract Copilot OpenAI client is not configured")
		}

		const completion = await this.client.chat.completions.parse(
			{
				model: env.CONTRACT_COPILOT_OPENAI_MODEL,
				messages: [
					{ role: "system", content: prompt.system },
					{ role: "user", content: prompt.user },
				],
				response_format: zodResponseFormat(schema, schemaName),
			},
			{ timeout: env.CONTRACT_COPILOT_OPENAI_TIMEOUT_MS }
		)

		const message = completion.choices[0]?.message
		if (!message) {
			throw new Error("OpenAI returned no completion choice")
		}
		if (message.refusal) {
			throw new Error("OpenAI refused the Contract Copilot request")
		}
		if (!message.parsed) {
			throw new Error("OpenAI returned no parsed structured output")
		}

		return {
			output: message.parsed,
			model: completion.model,
			tokensUsed: completion.usage?.total_tokens ?? null,
		}
	}
}
