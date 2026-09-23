import { Injectable } from "@nestjs/common"
import { createHash } from "node:crypto"
import { AccessToken, RoomServiceClient, TrackSource } from "livekit-server-sdk"

import { env } from "@/config/env.config"

export type LiveKitParticipantRole =
	| "enp"
	| "client"
	| "guest_signer"
	| "admin_host"
	| "hearing_applicant"
	| "hearing_oppositor"

const LOAD_TEST_LIVEKIT_URL = "ws://127.0.0.1:17880"

@Injectable()
export class LiveKitTokenService {
	/**
	 * Mints a short-lived JWT for joining a LiveKit room. Never exposes API secret to clients.
	 */
	async mintParticipantToken(args: {
		roomName: string
		identity: string
		displayName: string
		role: LiveKitParticipantRole
	}): Promise<string> {
		if (env.LOAD_TEST_MODE === "true") {
			return this.mintLoadTestParticipantToken(args)
		}

		const apiKey = env.LIVEKIT_API_KEY
		const apiSecret = env.LIVEKIT_API_SECRET
		if (!apiKey?.trim() || !apiSecret?.trim()) {
			throw new Error("LIVEKIT_API_KEY and LIVEKIT_API_SECRET must be configured to issue tokens")
		}

		const metadata = JSON.stringify({ role: args.role, displayName: args.displayName })
		const token = new AccessToken(apiKey, apiSecret, {
			identity: args.identity,
			name: args.displayName,
			metadata,
			ttl: "15m",
		})
		token.addGrant({
			roomJoin: true,
			room: args.roomName,
			canPublish: true,
			canSubscribe: true,
			canPublishData: true,
			// Explicit sources so principals/clients always get screen share (not only camera/mic).
			canPublishSources: [
				TrackSource.CAMERA,
				TrackSource.MICROPHONE,
				TrackSource.SCREEN_SHARE,
				TrackSource.SCREEN_SHARE_AUDIO,
			],
		})
		return token.toJwt()
	}

	livekitWsUrl(): string | undefined {
		if (env.LOAD_TEST_MODE === "true") return LOAD_TEST_LIVEKIT_URL
		const raw = env.LIVEKIT_URL?.trim()
		return raw || undefined
	}

	/**
	 * Ends a LiveKit room server-side, disconnecting every participant still in it
	 * with DisconnectReason.ROOM_DELETED. Resolves without acting when LiveKit isn't
	 * configured (same condition as `livekitWsUrl()` returning nothing) so callers can
	 * treat this as a plain best-effort step.
	 */
	async deleteRoom(roomName: string): Promise<void> {
		const ws = this.livekitWsUrl()
		if (!ws) return

		const apiKey = env.LIVEKIT_API_KEY
		const apiSecret = env.LIVEKIT_API_SECRET
		if (!apiKey?.trim() || !apiSecret?.trim()) {
			throw new Error("LIVEKIT_API_KEY and LIVEKIT_API_SECRET must be configured to end a room")
		}

		// RoomServiceClient expects an http(s) host; LIVEKIT_URL is configured as ws(s).
		const host = ws.replace(/^ws/, "http")
		const client = new RoomServiceClient(host, apiKey, apiSecret)
		await client.deleteRoom(roomName)
	}

	private mintLoadTestParticipantToken(args: {
		roomName: string
		identity: string
		displayName: string
		role: LiveKitParticipantRole
	}): string {
		const digest = createHash("sha256")
			.update(
				JSON.stringify({
					roomName: args.roomName,
					identity: args.identity,
					displayName: args.displayName,
					role: args.role,
				})
			)
			.digest("hex")
			.slice(0, 24)

		return `load-test.${digest}.mock`
	}
}
