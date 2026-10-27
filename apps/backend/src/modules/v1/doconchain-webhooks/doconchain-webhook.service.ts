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

import { MeetingSignersService } from "../sessions/meeting-signers.service"
import {
	mapDoconchainEventToQuicksignStatus,
	parseDoconchainWebhookPayload,
	readHeader,
	readSignatureHeader,
	shouldFetchNotarizedFromWebhook,
	verifyDoconchainWebhookSignature,
	type DoconchainWebhookSigningMode,
	type QuicksignLocalStatus,
} from "./lib/doconchain-webhook-verify"

@Injectable()
export class DoconchainWebhookService implements OnModuleInit {
	private readonly log = new Logger(DoconchainWebhookService.name)

	constructor(private readonly meetingSigners: MeetingSignersService) {}

	onModuleInit(): void {
		if (!env.DOCONCHAIN_WEBHOOK_SECRET?.trim()) {
			this.log.warn(
				"[DC-WEBHOOK] DOCONCHAIN_WEBHOOK_SECRET is unset; DocOnChain webhooks will be rejected. Register POST /api/v2/webhooks with url=…/api/v1/doconchain/webhook and set the signing secret."
			)
			return
		}
		this.log.log(
			`[DC-WEBHOOK] receiver ready at POST /api/v1/doconchain/webhook mode=${env.DOCONCHAIN_WEBHOOK_SIGNING_MODE?.trim() || "auto"} header=${env.DOCONCHAIN_WEBHOOK_SIGNATURE_HEADER?.trim() || "x-doconchain-signature"}`
		)
	}

	assertValidSignature(headers: Record<string, unknown>, rawBody: Buffer): void {
		const secret = env.DOCONCHAIN_WEBHOOK_SECRET?.trim()
		if (!secret) {
			throw new UnauthorizedException("DocOnChain webhook is not configured")
		}
		const signature = readSignatureHeader(headers, env.DOCONCHAIN_WEBHOOK_SIGNATURE_HEADER)
		if (!signature) {
			throw new UnauthorizedException("Missing DocOnChain webhook signature")
		}
		const timestamp = readHeader(headers, "x-doconchain-timestamp")
		const mode = (env.DOCONCHAIN_WEBHOOK_SIGNING_MODE?.trim() ||
			"auto") as DoconchainWebhookSigningMode
		const ok = verifyDoconchainWebhookSignature({
			secret,
			rawBody,
			signatureHeader: signature,
			timestampHeader: timestamp,
			mode,
		})
		if (!ok) {
			throw new UnauthorizedException("Invalid DocOnChain webhook signature")
		}
	}

	async handleVerifiedJsonPayload(
		json: unknown,
		headers: Record<string, unknown> = {}
	): Promise<void> {
		let parsed
		try {
			parsed = parseDoconchainWebhookPayload(json)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			throw new BadRequestException(msg)
		}

		const deliveryId = readHeader(headers, "x-doconchain-delivery-id") ?? null
		const headerEventId = readHeader(headers, "x-doconchain-event-id")
		const eventId = headerEventId?.trim() || parsed.eventId
		this.log.log(
			`[DC-WEBHOOK] signature ok event=${eventId} type=${parsed.eventType} project_uuid=${parsed.projectUuid} status=${parsed.projectStatus ?? "-"} completed_at=${parsed.completedAt ?? "-"} delivery=${deliveryId ?? "-"}`
		)

		const [existing] = await db
			.select({ eventId: doconchainWebhookEvents.eventId })
			.from(doconchainWebhookEvents)
			.where(eq(doconchainWebhookEvents.eventId, eventId))
			.limit(1)
		if (existing) {
			this.log.log(`[DC-WEBHOOK] duplicate delivery skipped event=${eventId}`)
			return
		}

		const [project] = await db
			.select({
				id: quicksignProjects.id,
				status: quicksignProjects.status,
				completedAt: quicksignProjects.completedAt,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.doconchainProjectUuid, parsed.projectUuid))
			.limit(1)

		const now = new Date()
		const payloadJson =
			json && typeof json === "object" ? (json as Record<string, unknown>) : { raw: json }

		const inserted = await db
			.insert(doconchainWebhookEvents)
			.values({
				eventId,
				eventType: parsed.eventType,
				deliveryId,
				projectUuid: parsed.projectUuid,
				projectStatus: parsed.projectStatus,
				apiVersion: parsed.apiVersion,
				payloadJson,
				quicksignProjectId: project?.id ?? null,
				receivedAt: now,
			})
			.onConflictDoNothing({ target: doconchainWebhookEvents.eventId })
			.returning({ eventId: doconchainWebhookEvents.eventId })

		if (inserted.length === 0) {
			this.log.log(`[DC-WEBHOOK] duplicate delivery skipped (race) event=${eventId}`)
			return
		}

		if (!project) {
			this.log.warn(
				`[DC-WEBHOOK] no quicksign project for project_uuid=${parsed.projectUuid} type=${parsed.eventType} (stored event only)`
			)
			return
		}

		const nextLocal = mapDoconchainEventToQuicksignStatus({
			eventType: parsed.eventType,
			projectStatus: parsed.projectStatus,
			currentStatus: project.status as QuicksignLocalStatus,
		})

		const remoteStatus =
			parsed.projectStatus?.trim() ||
			(parsed.eventType.startsWith("project.")
				? parsed.eventType.slice("project.".length)
				: parsed.eventType)

		const patch: {
			doconchainRemoteStatus: string
			doconchainWebhookReceivedAt: Date
			doconchainLastEventId: string
			updatedAt: Date
			status?: QuicksignLocalStatus
			completedAt?: Date
		} = {
			doconchainRemoteStatus: remoteStatus,
			doconchainWebhookReceivedAt: now,
			doconchainLastEventId: eventId,
			updatedAt: now,
		}

		if (nextLocal) {
			patch.status = nextLocal
			if (nextLocal === "completed" && !project.completedAt) {
				const completedAt =
					parsed.completedAt && !Number.isNaN(Date.parse(parsed.completedAt))
						? new Date(parsed.completedAt)
						: now
				patch.completedAt = completedAt
			}
		}

		await db.update(quicksignProjects).set(patch).where(eq(quicksignProjects.id, project.id))

		this.log.log(
			`[DC-WEBHOOK] applied event=${eventId} type=${parsed.eventType} project_uuid=${parsed.projectUuid} quicksign=${project.id} remoteStatus=${remoteStatus} localStatus=${project.status}->${nextLocal ?? "unchanged"}`
		)

		const completed =
			parsed.eventType.toLowerCase() === "project.completed" ||
			remoteStatus.toLowerCase() === "completed" ||
			Boolean(parsed.completedAt?.trim())
		const fetchNotarized = shouldFetchNotarizedFromWebhook(parsed)
		this.log.log(
			`[DC-WEBHOOK] follow-up quicksign=${project.id} completed=${completed} fetchNotarized=${fetchNotarized}${fetchNotarized ? " (one vault fetch; no View fallback)" : ""}`
		)
		void this.meetingSigners
			.handleDoconchainProjectWebhook(project.id, { completed, fetchNotarized })
			.catch(e => {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`[DC-WEBHOOK] follow-up failed event=${eventId} quicksign=${project.id}: ${msg.slice(0, 200)}`
				)
			})
	}
}
