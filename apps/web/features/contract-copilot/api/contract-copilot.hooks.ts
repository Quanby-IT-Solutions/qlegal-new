"use client"

import { useCallback, useRef, useState } from "react"

import { useMutation } from "@tanstack/react-query"

import type {
	CreateContractCopilotInput,
	CreateContractCopilotResult,
	ReviewContractCopilotInput,
	ReviewContractCopilotResult,
	SuggestContractCopilotInput,
	SuggestContractCopilotResult,
} from "@repo/contracts"

import { env } from "@/env"
import { orpc } from "@/services/orpc/client"

export type DraftStreamState =
	| { status: "idle" }
	| { status: "streaming"; draftText: string }
	| {
			status: "done"
			draftText: string
			clauses: string[]
			missingInfo: string[]
			disclaimer: string
	  }
	| { status: "error"; message: string }

export function useCreateContractDraftStream() {
	const [state, setState] = useState<DraftStreamState>({ status: "idle" })
	const abortRef = useRef<AbortController | null>(null)

	const reset = useCallback(() => {
		abortRef.current?.abort()
		setState({ status: "idle" })
	}, [])

	const start = useCallback(async (message: string) => {
		abortRef.current?.abort()
		const controller = new AbortController()
		abortRef.current = controller

		setState({ status: "streaming", draftText: "" })

		try {
			const response = await fetch(
				`${env.NEXT_PUBLIC_API_BASE_URL}/v1/contract-copilot/create-stream`,
				{
					method: "POST",
					headers: { "Content-Type": "application/json" },
					credentials: "include",
					body: JSON.stringify({ message }),
					signal: controller.signal,
				}
			)

			if (!response.ok || !response.body) {
				setState({ status: "error", message: `Request failed (${response.status})` })
				return
			}

			const reader = response.body.getReader()
			const decoder = new TextDecoder()
			let buffer = ""
			let draftText = ""

			while (true) {
				const { done, value } = await reader.read()
				if (done) break

				buffer += decoder.decode(value, { stream: true })
				const lines = buffer.split("\n")
				buffer = lines.pop() ?? ""

				for (const line of lines) {
					if (!line.startsWith("data: ")) continue
					const rawData = line.slice(6).trim()
					if (!rawData) continue

					let data: Record<string, unknown>
					try {
						data = JSON.parse(rawData) as Record<string, unknown>
					} catch {
						continue
					}

					if (data.type === "chunk") {
						draftText += String(data.content ?? "")
						setState({ status: "streaming", draftText })
					} else if (data.type === "meta") {
						setState({
							status: "done",
							draftText,
							clauses: Array.isArray(data.clauses) ? (data.clauses as string[]) : [],
							missingInfo: Array.isArray(data.missingInfo) ? (data.missingInfo as string[]) : [],
							disclaimer: String(data.disclaimer ?? ""),
						})
					} else if (data.type === "error") {
						setState({ status: "error", message: String(data.message ?? "Stream failed") })
					}
				}
			}
		} catch (err) {
			if ((err as Error).name === "AbortError") return
			setState({
				status: "error",
				message: err instanceof Error ? err.message : "Stream failed",
			})
		}
	}, [])

	return { state, start, reset }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useCreateContractDraftMutation() {
	return useMutation<CreateContractCopilotResult, Error, CreateContractCopilotInput>(
		api.contractCopilot.create.mutationOptions()
	)
}

export function useSuggestContractRewritesMutation() {
	return useMutation<SuggestContractCopilotResult, Error, SuggestContractCopilotInput>(
		api.contractCopilot.suggest.mutationOptions()
	)
}

export function useReviewContractMutation() {
	return useMutation<ReviewContractCopilotResult, Error, ReviewContractCopilotInput>(
		api.contractCopilot.review.mutationOptions()
	)
}
