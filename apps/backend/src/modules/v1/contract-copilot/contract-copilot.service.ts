import { Injectable, Logger } from "@nestjs/common"
import type { z } from "zod"

import {
	ChatContractCopilotResultSchema,
	CONTRACT_COPILOT_DISCLAIMER,
	CreateContractCopilotResultSchema,
	ReviewContractCopilotResultSchema,
	ReviseContractCopilotResultSchema,
	SuggestContractCopilotResultSchema,
	type ChatContractCopilotInput,
	type ChatContractCopilotResult,
	type CreateContractCopilotInput,
	type CreateContractCopilotResult,
	type ReviewContractCopilotInput,
	type ReviewContractCopilotResult,
	type ReviseContractCopilotInput,
	type ReviseContractCopilotResult,
	type SuggestContractCopilotInput,
	type SuggestContractCopilotResult,
} from "@repo/contracts"
import { contractCopilotRuns } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { chatOutOfScopeResult, isContractCopilotChatInScope } from "./chat-domain-guardrails"
import { ContractCopilotRateLimitService } from "./contract-copilot-rate-limit.service"
import {
	chatFallback,
	chatFixture,
	createContractFallback,
	createContractFixture,
	reviewContractFallback,
	reviewContractFixture,
	reviseContractFallback,
	reviseContractFixture,
	suggestRewritesFallback,
	suggestRewritesFixture,
} from "./contract-copilot.fixtures"
import { ContractCopilotOpenAiClient } from "./openai.client"
import {
	buildChatPrompt,
	buildCreatePrompt,
	buildCreateStreamPrompt,
	buildReviewPrompt,
	buildRevisePrompt,
	buildSuggestPrompt,
} from "./prompts"

export type DraftStreamEvent =
	| { type: "chunk"; content: string }
	| { type: "meta"; clauses: string[]; missingInfo: string[]; disclaimer: string }
	| { type: "error"; message: string }

type ContractCopilotAction = "chat" | "create" | "revise" | "suggest" | "review"
type RunStatus = "success" | "fallback"

type RunContext = {
	userId: string
	subOrgId?: string
}

type RunOptions<TInput, TOutput> = {
	action: ContractCopilotAction
	context: RunContext
	input: TInput
	schema: z.ZodType<TOutput>
	schemaName: string
	prompt: ReturnType<typeof buildCreatePrompt>
	fixture: TOutput
	fallback: TOutput
	normalize?: (output: unknown) => unknown
}

type PersistRun = {
	action: ContractCopilotAction
	context: RunContext
	input: unknown
	output: unknown
	status: RunStatus
	failureReason?: string
	model: string | null
	tokensUsed: number | null
	riskLevel?: "high" | "medium" | "low"
}

@Injectable()
export class ContractCopilotService {
	private readonly logger = new Logger(ContractCopilotService.name)

	constructor(
		private readonly openAi: ContractCopilotOpenAiClient,
		private readonly rateLimit: ContractCopilotRateLimitService
	) {}

	async chat(
		context: RunContext,
		input: ChatContractCopilotInput
	): Promise<ChatContractCopilotResult> {
		if (!isContractCopilotChatInScope(input)) {
			await this.rateLimit.check(context.userId)
			const output = chatOutOfScopeResult()
			this.persist({
				action: "chat",
				context,
				input,
				output,
				status: "fallback",
				failureReason: "out_of_scope",
				model: null,
				tokensUsed: null,
			})
			return output
		}

		return this.run({
			action: "chat",
			context,
			input,
			schema: ChatContractCopilotResultSchema,
			schemaName: "contract_copilot_chat",
			prompt: buildChatPrompt(input),
			fixture: chatFixture(input),
			fallback: chatFallback,
		})
	}

	create(
		context: RunContext,
		input: CreateContractCopilotInput
	): Promise<CreateContractCopilotResult> {
		return this.run({
			action: "create",
			context,
			input,
			schema: CreateContractCopilotResultSchema,
			schemaName: "contract_copilot_create",
			prompt: buildCreatePrompt(input),
			fixture: createContractFixture(input),
			fallback: createContractFallback,
		})
	}

	revise(
		context: RunContext,
		input: ReviseContractCopilotInput
	): Promise<ReviseContractCopilotResult> {
		return this.run({
			action: "revise",
			context,
			input,
			schema: ReviseContractCopilotResultSchema,
			schemaName: "contract_copilot_revise",
			prompt: buildRevisePrompt(input),
			fixture: reviseContractFixture(input),
			fallback: reviseContractFallback(input),
		})
	}

	async *createStream(context: RunContext, message: string): AsyncGenerator<DraftStreamEvent> {
		await this.rateLimit.check(context.userId)

		if (!this.openAi.isConfigured()) {
			const fixture = createContractFixture({
				contractType: "Contract",
				jurisdiction: "Philippines",
				partyNames: ["Party A", "Party B"],
				keyTerms: { payment: "", term: "", terminationNotice: "", liabilityCap: "" },
				tone: "balanced",
			})
			yield { type: "chunk", content: fixture.draft }
			yield {
				type: "meta",
				clauses: fixture.clauses,
				missingInfo: fixture.missingInfo,
				disclaimer: fixture.disclaimer,
			}
			return
		}

		const prompt = buildCreateStreamPrompt(message)
		let fullText = ""

		try {
			for await (const chunk of this.openAi.streamText(prompt)) {
				fullText += chunk
				yield { type: "chunk", content: chunk }
			}

			const clauses = extractClauseHeadings(fullText)

			this.persist({
				action: "create",
				context,
				input: { message },
				output: { draft: fullText, clauses, disclaimer: CONTRACT_COPILOT_DISCLAIMER },
				status: "success",
				model: null,
				tokensUsed: null,
			})

			yield { type: "meta", clauses, missingInfo: [], disclaimer: CONTRACT_COPILOT_DISCLAIMER }
		} catch (error) {
			const msg = error instanceof Error ? error.message : "Stream failed"
			this.logger.warn(`Contract Copilot createStream failed: ${msg}`)
			yield { type: "error", message: msg }
		}
	}

	suggest(
		context: RunContext,
		input: SuggestContractCopilotInput
	): Promise<SuggestContractCopilotResult> {
		return this.run({
			action: "suggest",
			context,
			input,
			schema: SuggestContractCopilotResultSchema,
			schemaName: "contract_copilot_suggest",
			prompt: buildSuggestPrompt(input),
			fixture: suggestRewritesFixture(input),
			fallback: suggestRewritesFallback(input),
		})
	}

	review(
		context: RunContext,
		input: ReviewContractCopilotInput
	): Promise<ReviewContractCopilotResult> {
		return this.run({
			action: "review",
			context,
			input,
			schema: ReviewContractCopilotResultSchema,
			schemaName: "contract_copilot_review",
			prompt: buildReviewPrompt(input),
			fixture: reviewContractFixture(input),
			fallback: reviewContractFallback,
			normalize: output => this.filterUnsupportedFindings(output, input.contractText),
		})
	}

	private async run<TInput, TOutput>(options: RunOptions<TInput, TOutput>): Promise<TOutput> {
		await this.rateLimit.check(options.context.userId)

		if (!this.openAi.isConfigured()) {
			this.persist({
				action: options.action,
				context: options.context,
				input: options.input,
				output: options.fixture,
				status: "fallback",
				failureReason: "openai_not_configured",
				model: null,
				tokensUsed: null,
				riskLevel: this.readRiskLevel(options.fixture),
			})
			return options.fixture
		}

		let failureReason = "invalid_structured_output"
		let lastModel: string | null = null
		let lastTokensUsed: number | null = null

		for (let attempt = 0; attempt < 2; attempt += 1) {
			try {
				const completion = await this.openAi.complete(
					options.schema,
					options.schemaName,
					options.prompt
				)
				lastModel = completion.model
				lastTokensUsed = completion.tokensUsed
				const normalized = options.normalize
					? options.normalize(completion.output)
					: completion.output
				const parsed = options.schema.safeParse(normalized)

				if (parsed.success) {
					this.persist({
						action: options.action,
						context: options.context,
						input: options.input,
						output: parsed.data,
						status: "success",
						model: lastModel,
						tokensUsed: lastTokensUsed,
						riskLevel: this.readRiskLevel(parsed.data),
					})
					return parsed.data
				}
				failureReason = "invalid_structured_output"
			} catch (error) {
				failureReason = this.safeFailureReason(error)
				this.logger.warn(
					`Contract Copilot ${options.action} attempt ${attempt + 1} failed: ${failureReason}`
				)
			}
		}

		this.persist({
			action: options.action,
			context: options.context,
			input: options.input,
			output: options.fallback,
			status: "fallback",
			failureReason,
			model: lastModel,
			tokensUsed: lastTokensUsed,
			riskLevel: this.readRiskLevel(options.fallback),
		})
		return options.fallback
	}

	private filterUnsupportedFindings(output: unknown, contractText: string): unknown {
		if (!output || typeof output !== "object") return output
		const candidate = output as Record<string, unknown>
		if (!Array.isArray(candidate.findings)) return output

		const findings = candidate.findings.filter(finding => {
			if (!finding || typeof finding !== "object") return false
			const evidence = (finding as Record<string, unknown>).evidence
			return (
				typeof evidence === "string" &&
				evidence.trim().length > 0 &&
				contractText.includes(evidence.trim())
			)
		})
		if (findings.length === 0) return null

		return {
			...candidate,
			findings,
		}
	}

	private readRiskLevel(output: unknown): "high" | "medium" | "low" | undefined {
		if (!output || typeof output !== "object") return undefined
		const risk = (output as Record<string, unknown>).overallRisk
		return risk === "high" || risk === "medium" || risk === "low" ? risk : undefined
	}

	private safeFailureReason(error: unknown): string {
		if (!(error instanceof Error)) return "openai_request_failed"
		const message = error.message.toLowerCase()
		if (message.includes("refus")) return "openai_refusal"
		if (message.includes("timeout")) return "openai_timeout"
		if (message.includes("parsed") || message.includes("completion")) {
			return "invalid_structured_output"
		}
		return "openai_request_failed"
	}

	private persist(run: PersistRun): void {
		const values = {
			userId: run.context.userId,
			subOrgId: run.context.subOrgId ?? null,
			action: run.action,
			status: run.status,
			failureReason: run.failureReason ?? null,
			inputJson: run.input,
			outputJson: run.output,
			model: run.model,
			tokensUsed: run.tokensUsed,
			riskLevel: run.riskLevel ?? null,
		}

		try {
			const query = db.insert(contractCopilotRuns).values(values)
			void Promise.resolve(query).catch(() => {
				this.logger.error(`Failed to persist Contract Copilot ${run.action} run`)
			})
		} catch {
			this.logger.error(`Failed to persist Contract Copilot ${run.action} run`)
		}
	}
}

function extractClauseHeadings(text: string): string[] {
	const clauses: string[] = []
	for (const line of text.split("\n")) {
		const trimmed = line.trim()
		const match = /^(\d+|[IVX]+)\.\s+(.+)/.exec(trimmed)
		if (match && match[2] && match[2].length < 80) {
			clauses.push(match[2].replace(/[:;]$/, "").trim())
		}
	}
	return clauses.slice(0, 20)
}
