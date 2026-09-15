import {
	BadRequestException,
	Injectable,
	Logger,
	OnModuleInit,
	UnauthorizedException,
} from "@nestjs/common"
import { eq } from "drizzle-orm"

import { doconchainWebhookEvents, quicksignProjects } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import { isDoconchainRemoteStatusCompleted } from "@/services/doconchain/doconchain-project-details"

import {
	readHeader,
	verifyDoconchainWebhookSignature,
	type DoconchainWebhookSigningMode,
} from "./lib/doconchain-webhook-verify"

type ParsedDoconchainWebhook = {
	eventId: string
	eventType: string
	deliveryId: string | null
	projectUuid: string | null
	projectStatus: string | null
	apiVersion: string | null
	payload: Record<string, unknown>
}

function asRecord(value: unknown): Record<string, unknown> | null {
	return value && typeof value === "object" && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: null
}

function asString(value: unknown): string | null {
	return typeof value === "string" && value.trim() ? value.trim() : null
}

function normalizeStatus(raw: string | null): string | null {
	if (!raw) return null
	return raw.trim().toLowerCase()
}

/**
 * Parse DocOnChain webhook JSON. Shape may vary; we accept common envelopes:
 * `{ id, type, data: { uuid|project_uuid, status }, api_version }` and flat equivalents.
 */
export function parseDoconchainWebhookPayload(
	json: unknown,
	headers: Record<string, unknown>
): ParsedDoconchainWebhook {
	const root = asRecord(json)
	if (!root) throw new BadRequestException("Invalid JSON body")

	const data = asRecord(root.data) ?? asRecord(root.project) ?? root

	const eventId =
		asString(root.id) ??
		asString(root.event_id) ??
		asString(readHeader(headers, "x-doconchain-event-id")) ??
		""
	if (!eventId) throw new BadRequestException("Missing event id")

	const eventType =
		asString(root.type) ??
		asString(root.event) ??
		asString(root.event_type) ??
		asString(readHeader(headers, "x-doconchain-event")) ??
		""
	if (!eventType) throw new BadRequestException("Missing event type")

	const projectUuid =
		asString(data.uuid) ??
		asString(data.project_uuid) ??
		asString(data.projectUuid) ??
		asString(root.project_uuid) ??
		asString(root.projectUuid)

	const projectStatus = normalizeStatus(
		asString(data.status) ?? asString(root.status) ?? asString(data.project_status)
	)

	const deliveryId =
		asString(root.delivery_id) ??
		asString(readHeader(headers, "x-doconchain-delivery-id")) ??
		null

	const apiVersion =
		asString(root.api_version) ??
		asString(root.apiVersion) ??
		asString(readHeader(headers, "x-doconchain-api-version")) ??
		null

	return {
		eventId,
		eventType,
		deliveryId,
		projectUuid,
		projectStatus,
		apiVersion,
		payload: root,
	}
}

@Injectable()
export class DoconchainWebhooksService implements OnModuleInit {
	private readonly log = new Logger(DoconchainWebhooksService.name)

	onModuleInit(): void {
		if (!env.DOCONCHAIN_WEBHOOK_SECRET?.trim()) {
			this.log.warn(
				"DOCONCHAIN_WEBHOOK_SECRET is unset; POST /api/v1/doconchain/webhook will be rejected until configured."
			)
		}
	}

	assertValidSignature(headers: Record<string, unknown>, rawBody: Buffer): void {
		const secret = env.DOCONCHAIN_WEBHOOK_SECRET?.trim()
		if (!secret) {
			throw new UnauthorizedException("DocOnChain webhook is not configured")
		}
		const headerName =
			env.DOCONCHAIN_WEBHOOK_SIGNATURE_HEADER?.trim() || "x-doconchain-signature"
		const sig = readHeader(headers, headerName)
		if (!sig) {
			throw new UnauthorizedException("Missing webhook signature")
		}
		const mode = (env.DOCONCHAIN_WEBHOOK_SIGNING_MODE?.trim() ||
			"auto") as DoconchainWebhookSigningMode
		const timestamp =
			readHeader(headers, "x-doconchain-timestamp") ??
			readHeader(headers, "x-doconchain-signature-timestamp")
		if (
			!verifyDoconchainWebhookSignature({
				rawBody,
				providedSignature: sig,
				secret,
				mode,
				timestamp,
			})
		) {
			throw new UnauthorizedException("Invalid webhook signature")
		}
	}

	async handleVerifiedJsonPayload(
		json: unknown,
		headers: Record<string, unknown>
	): Promise<{ duplicate: boolean; quicksignProjectId: string | null }> {
		const parsed = parseDoconchainWebhookPayload(json, headers)

		const [existing] = await db
			.select({ eventId: doconchainWebhookEvents.eventId })
			.from(doconchainWebhookEvents)
			.where(eq(doconchainWebhookEvents.eventId, parsed.eventId))
			.limit(1)
		if (existing) {
			this.log.debug(`DocOnChain webhook duplicate eventId=${parsed.eventId}`)
			return { duplicate: true, quicksignProjectId: null }
		}

		let quicksignProjectId: string | null = null
		const now = new Date()

		if (parsed.projectUuid) {
			const [qs] = await db
				.select({
					id: quicksignProjects.id,
					status: quicksignProjects.status,
					completedAt: quicksignProjects.completedAt,
				})
				.from(quicksignProjects)
				.where(eq(quicksignProjects.doconchainProjectUuid, parsed.projectUuid))
				.limit(1)
			quicksignProjectId = qs?.id ?? null

			if (qs) {
				const fromEvent = parsed.eventType.replace(/^project\./i, "").toLowerCase()
				const remoteStatus = parsed.projectStatus ?? (fromEvent || null)
				const markCompleted = isDoconchainRemoteStatusCompleted(remoteStatus)
				await db
					.update(quicksignProjects)
					.set({
						doconchainRemoteStatus: remoteStatus,
						doconchainWebhookReceivedAt: now,
						doconchainLastEventId: parsed.eventId,
						updatedAt: now,
						...(markCompleted && qs.status !== "completed"
							? {
									status: "completed" as const,
									completedAt: qs.completedAt ?? now,
								}
							: {}),
					})
					.where(eq(quicksignProjects.id, qs.id))
			} else {
				this.log.warn(
					`DocOnChain webhook projectUuid=${parsed.projectUuid} has no local quicksign_projects row`
				)
			}
		}

		await db.insert(doconchainWebhookEvents).values({
			eventId: parsed.eventId,
			eventType: parsed.eventType,
			deliveryId: parsed.deliveryId,
			projectUuid: parsed.projectUuid,
			projectStatus: parsed.projectStatus,
			apiVersion: parsed.apiVersion,
			payloadJson: parsed.payload,
			quicksignProjectId,
			receivedAt: now,
		})

		this.log.log(
			`DocOnChain webhook accepted eventId=${parsed.eventId} type=${parsed.eventType} project=${parsed.projectUuid ?? "n/a"} qs=${quicksignProjectId ?? "n/a"}`
		)

		return { duplicate: false, quicksignProjectId }
	}
}
