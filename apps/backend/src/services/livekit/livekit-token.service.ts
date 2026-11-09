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

/**
 * Join JWT lifetime. LiveKit keeps an already-connected participant online after
 * expiry (server-side refresh), but the app-held token is reused for remounts and
 * fresh `connect()` calls — it must outlast a REN block plus extensions.
 */
export const LIVEKIT_PARTICIPANT_TOKEN_TTL = "2h"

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
			ttl: LIVEKIT_PARTICIPANT_TOKEN_TTL,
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

	/**
	 * Force-remove a participant from the room (queued Call Next / skip / no-show).
	 * Best-effort: ignores missing participants.
	 */
	async removeParticipant(roomName: string, identity: string): Promise<void> {
		if (env.LOAD_TEST_MODE === "true") return
		const host = env.LIVEKIT_URL?.trim()
		const apiKey = env.LIVEKIT_API_KEY?.trim()
		const apiSecret = env.LIVEKIT_API_SECRET?.trim()
		if (!host || !apiKey || !apiSecret) return

		const client = new RoomServiceClient(host, apiKey, apiSecret)
		try {
			await client.removeParticipant(roomName, identity)
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err)
			if (/not found|does not exist|participant/i.test(message)) return
			throw err
		}
	}

	/**
	 * Tear down the LiveKit room so every remaining participant is disconnected.
	 * Best-effort: missing rooms are ignored (already empty / already deleted).
	 */
	async deleteRoom(roomName: string): Promise<void> {
		if (env.LOAD_TEST_MODE === "true") return
		const host = env.LIVEKIT_URL?.trim()
		const apiKey = env.LIVEKIT_API_KEY?.trim()
		const apiSecret = env.LIVEKIT_API_SECRET?.trim()
		if (!host || !apiKey || !apiSecret) return

		const client = new RoomServiceClient(host, apiKey, apiSecret)
		try {
			await client.deleteRoom(roomName)
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err)
			if (/not found|does not exist|room/i.test(message)) return
			throw err
		}
	}

	livekitWsUrl(): string | undefined {
		if (env.LOAD_TEST_MODE === "true") return LOAD_TEST_LIVEKIT_URL
		const raw = env.LIVEKIT_URL?.trim()
		return raw || undefined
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
