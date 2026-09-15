import { BadRequestException } from "@nestjs/common"

import { readHeader } from "./doconchain-webhook-verify"

export type ParsedDoconchainWebhook = {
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
 * Parse DocOnChain webhook JSON.
 *
 * Canonical envelope (DocOnChain-Webhooks/1.0):
 * `{ id, type, api_version, created_at, data: { project: { uuid, status, completed_at } } }`
 * Headers may also include `X-Doconchain-Event` / `X-Doconchain-Signature`.
 */
export function parseDoconchainWebhookPayload(
	json: unknown,
	headers: Record<string, unknown>
): ParsedDoconchainWebhook {
	const root = asRecord(json)
	if (!root) throw new BadRequestException("Invalid JSON body")

	const data = asRecord(root.data)
	// Prefer nested `data.project` (live DocOnChain payload); fall back to flatter shapes.
	const project = asRecord(data?.project) ?? asRecord(root.project) ?? data ?? root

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
		asString(project.uuid) ??
		asString(project.project_uuid) ??
		asString(project.projectUuid) ??
		asString(data?.uuid) ??
		asString(data?.project_uuid) ??
		asString(root.project_uuid) ??
		asString(root.projectUuid)

	const projectStatus = normalizeStatus(
		asString(project.status) ??
			asString(project.project_status) ??
			asString(data?.status) ??
			asString(root.status)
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
