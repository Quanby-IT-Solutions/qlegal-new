import { Injectable, Logger } from "@nestjs/common"

import { env } from "@/config/env.config"

export interface ScRegistrySubmitPayload {
	externalActId: string
	actNumber: string
	actType: string
	title: string
	parties: { name: string; role: string }[]
	executedAtIso: string
	bookNo?: string | null
	pageNo?: string | null
	feePhp?: number | null
	description?: string | null
}

export interface ScRegistrySubmitResult {
	ok: boolean
	externalReference?: string
	error?: string
}

@Injectable()
export class ScRegistryAdapterService {
	private readonly log = new Logger(ScRegistryAdapterService.name)

	isConfigured(): boolean {
		return Boolean(env.SC_REGISTRY_API_URL?.trim() && env.SC_REGISTRY_API_KEY?.trim())
	}

	/**
	 * Submits a notarial act to the partner Supreme Court / e-notary registry API.
	 * When URL and API key are unset, returns a deterministic mock success (no HTTP).
	 */
	async submitAct(payload: ScRegistrySubmitPayload): Promise<ScRegistrySubmitResult> {
		const base = env.SC_REGISTRY_API_URL?.trim()
		const apiKey = env.SC_REGISTRY_API_KEY?.trim()
		if (!base || !apiKey) {
			return { ok: true, externalReference: `mock_sc_${payload.externalActId}` }
		}

		const url = `${base.replace(/\/$/, "")}/submissions`
		const body = {
			external_act_id: payload.externalActId,
			act_number: payload.actNumber,
			act_type: payload.actType,
			title: payload.title,
			parties: payload.parties,
			executed_at: payload.executedAtIso,
			book_no: payload.bookNo ?? undefined,
			page_no: payload.pageNo ?? undefined,
			fee_php: payload.feePhp ?? undefined,
			description: payload.description ?? undefined,
		}

		try {
			const res = await fetch(url, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Authorization: `Bearer ${apiKey}`,
				},
				body: JSON.stringify(body),
			})
			const raw = await res.text()
			let json: Record<string, unknown> = {}
			try {
				json = JSON.parse(raw) as Record<string, unknown>
			} catch {
				/* empty */
			}
			if (!res.ok) {
				const msg =
					(typeof json.message === "string" && json.message) ||
					(typeof json.error === "string" && json.error) ||
					raw.slice(0, 240) ||
					`HTTP ${res.status}`
				this.log.warn(`SC registry submit failed: ${res.status} ${msg}`)
				return { ok: false, error: msg }
			}
			const data = (json.data as Record<string, unknown> | undefined) ?? json
			const externalReference =
				(typeof data.reference_id === "string" && data.reference_id) ||
				(typeof data.id === "string" && data.id) ||
				(typeof data.submission_id === "string" && data.submission_id) ||
				`sc_${payload.externalActId}`
			this.log.log(
				JSON.stringify({
					event: "sc_registry_submit_ok",
					externalActId: payload.externalActId,
					externalReference,
				})
			)
			return { ok: true, externalReference }
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err)
			this.log.warn(`SC registry submit error: ${msg}`)
			return { ok: false, error: msg }
		}
	}
}
