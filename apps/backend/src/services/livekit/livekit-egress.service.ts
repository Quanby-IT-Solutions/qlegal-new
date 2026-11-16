import { Injectable } from "@nestjs/common"
import {
	EgressClient,
	EgressStatus,
	EncodedFileOutput,
	EncodedFileType,
	S3Upload,
	type EgressInfo,
} from "livekit-server-sdk"

import { env } from "@/config/env.config"
import { normalizeLogicalFileKey } from "@/modules/v1/files/file-storage.adapter"

const SESSIONS_BUCKET = "qlegal-sessions" as const
const EGRESS_COMPLETION_POLL_DELAYS_MS = [250, 500, 1000, 2000, 4000] as const

export interface LiveKitRoomRecordingStartResult {
	egressId: string
	roomName: string
	s3Key: string
	info: EgressInfo
}

export interface LiveKitRoomRecordingStopResult {
	egressId: string
	roomName: string
	s3Key: string | null
	info: EgressInfo
}

@Injectable()
export class LiveKitEgressService {
	isConfigured(): boolean {
		const accessKey = env.LIVEKIT_EGRESS_S3_ACCESS_KEY_ID ?? env.S3_ACCESS_KEY_ID
		const secret = env.LIVEKIT_EGRESS_S3_SECRET_ACCESS_KEY ?? env.S3_SECRET_ACCESS_KEY
		return Boolean(
			env.LIVEKIT_URL?.trim() &&
			env.LIVEKIT_API_KEY?.trim() &&
			env.LIVEKIT_API_SECRET?.trim() &&
			accessKey?.trim() &&
			secret?.trim()
		)
	}

	private client(): EgressClient {
		const host = env.LIVEKIT_URL?.trim()
		const apiKey = env.LIVEKIT_API_KEY?.trim()
		const apiSecret = env.LIVEKIT_API_SECRET?.trim()
		if (!host || !apiKey || !apiSecret) {
			throw new Error(
				"LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET are required for egress"
			)
		}
		return new EgressClient(host, apiKey, apiSecret)
	}

	async startRoomRecording(roomName: string): Promise<LiveKitRoomRecordingStartResult> {
		const s3Key = this.recordingKey(roomName)
		const info = await this.client().startRoomCompositeEgress(
			roomName,
			new EncodedFileOutput({
				fileType: EncodedFileType.MP4,
				filepath: this.egressFilepath(s3Key),
				output: {
					case: "s3",
					value: this.s3UploadConfig(),
				},
			}),
			{ layout: "grid" }
		)

		return {
			egressId: info.egressId,
			roomName,
			s3Key,
			info,
		}
	}

	async getRoomRecording(egressId: string): Promise<EgressInfo | null> {
		const [info] = await this.client().listEgress({ egressId })
		return info ?? null
	}

	async stopRoomRecording(egressId: string): Promise<LiveKitRoomRecordingStopResult> {
		const client = this.client()
		let stopped: EgressInfo
		try {
			stopped = await client.stopEgress(egressId)
		} catch (stopError) {
			const [existing] = await client.listEgress({ egressId })
			if (!existing) throw stopError
			stopped = existing
		}
		const info = await this.waitForCompletedEgress(client, egressId, stopped)
		const rawKey = info.fileResults[0]?.filename ?? null
		return {
			egressId: info.egressId || egressId,
			roomName: info.roomName,
			s3Key: rawKey ? normalizeLogicalFileKey(SESSIONS_BUCKET, rawKey) : null,
			info,
		}
	}

	private async waitForCompletedEgress(
		client: EgressClient,
		egressId: string,
		initial: EgressInfo
	): Promise<EgressInfo> {
		if (initial.fileResults.length > 0) return initial

		let latest = initial
		for (const delayMs of EGRESS_COMPLETION_POLL_DELAYS_MS) {
			await new Promise<void>(resolve => setTimeout(resolve, delayMs))
			const [current] = await client.listEgress({ egressId })
			if (!current) continue

			latest = current
			if (current.fileResults.length > 0) return current
			if (
				current.status === EgressStatus.EGRESS_FAILED ||
				current.status === EgressStatus.EGRESS_ABORTED
			) {
				throw new Error(
					`LiveKit egress ${egressId} ${current.status === EgressStatus.EGRESS_FAILED ? "failed" : "was aborted"}: ${current.error || current.details || "unknown error"}`
				)
			}
		}

		throw new Error(
			`LiveKit egress ${egressId} did not return a completed file result (status ${latest.status})`
		)
	}

	private s3UploadConfig(): S3Upload {
		const accessKey = env.LIVEKIT_EGRESS_S3_ACCESS_KEY_ID ?? env.S3_ACCESS_KEY_ID
		const secret = env.LIVEKIT_EGRESS_S3_SECRET_ACCESS_KEY ?? env.S3_SECRET_ACCESS_KEY
		if (!accessKey?.trim() || !secret?.trim()) {
			throw new Error("S3 credentials are required for LiveKit egress recording")
		}

		const endpoint = (env.LIVEKIT_EGRESS_S3_ENDPOINT ?? env.S3_ENDPOINT)?.trim()
		return new S3Upload({
			accessKey,
			secret,
			region: env.LIVEKIT_EGRESS_S3_REGION ?? env.S3_REGION ?? "us-east-1",
			...(endpoint ? { endpoint } : {}),
			bucket: env.LIVEKIT_EGRESS_S3_BUCKET ?? env.S3_BUCKET_NAME ?? "qlegal-sessions",
			forcePathStyle:
				(env.LIVEKIT_EGRESS_S3_FORCE_PATH_STYLE ?? env.S3_FORCE_PATH_STYLE) === "true",
		})
	}

	private recordingKey(roomName: string): string {
		const prefix = (env.LIVEKIT_EGRESS_S3_PREFIX ?? "commission-hearings").replace(/^\/+|\/+$/g, "")
		const safeRoom = roomName.replace(/[^a-zA-Z0-9._-]/g, "-")
		return `${prefix}/${safeRoom}/${Date.now()}.mp4`
	}

	/** LiveKit writes to the physical bucket; prefix the logical bucket when unified S3 is used. */
	private egressFilepath(logicalKey: string): string {
		const physicalBucket = (env.LIVEKIT_EGRESS_S3_BUCKET ?? env.S3_BUCKET_NAME)?.trim()
		if (physicalBucket) {
			return `${SESSIONS_BUCKET}/${logicalKey}`
		}
		return logicalKey
	}
}
