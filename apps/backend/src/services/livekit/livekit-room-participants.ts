import { Logger } from "@nestjs/common"
import { ParticipantInfo_State, RoomServiceClient } from "livekit-server-sdk"

import { env } from "@/config/env.config"

/** One connected participant as LiveKit reports it, reduced to what presence checks need. */
export type LivekitRoomParticipant = {
	identity: string
	/** `role` from the token metadata minted by LiveKitTokenService (`enp`, `client`, ...). */
	role: string | null
}

/**
 * Presence reads are cached per room, so many signers polling every 5s cost about one LiveKit
 * call per room every few seconds, while an ENP who just joined is seen within one poll.
 */
const PARTICIPANTS_CACHE_MS = 3_000
/** Keep the signing request fast when LiveKit is slow; a timeout counts as "not present". */
const REQUEST_TIMEOUT_SECONDS = 4

const log = new Logger("LivekitRoomParticipants")

type CacheEntry = { at: number; participants: Promise<LivekitRoomParticipant[]> }
const cache = new Map<string, CacheEntry>()

let client: RoomServiceClient | null = null

function roomServiceClient(): RoomServiceClient | null {
	if (env.LOAD_TEST_MODE === "true") return null
	const host = env.LIVEKIT_URL?.trim()
	const apiKey = env.LIVEKIT_API_KEY?.trim()
	const apiSecret = env.LIVEKIT_API_SECRET?.trim()
	if (!host || !apiKey || !apiSecret) return null
	if (!client) {
		client = new RoomServiceClient(host, apiKey, apiSecret, {
			requestTimeout: REQUEST_TIMEOUT_SECONDS,
		})
	}
	return client
}

function metadataRole(metadata: string | undefined): string | null {
	if (!metadata?.trim()) return null
	try {
		const parsed = JSON.parse(metadata) as { role?: unknown }
		return typeof parsed.role === "string" ? parsed.role : null
	} catch {
		return null
	}
}

async function fetchParticipants(
	service: RoomServiceClient,
	roomName: string
): Promise<LivekitRoomParticipant[]> {
	try {
		const participants = await service.listParticipants(roomName)
		return participants
			.filter(
				p =>
					p.state === ParticipantInfo_State.JOINED || p.state === ParticipantInfo_State.ACTIVE
			)
			.map(p => ({ identity: p.identity, role: metadataRole(p.metadata) }))
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err)
		// An empty room is deleted by LiveKit, so "not found" just means nobody is connected.
		if (!/not[ _]?found|does not exist/i.test(message)) {
			log.warn(`LiveKit listParticipants failed for ${roomName}: ${message}`)
		}
		return []
	}
}

/**
 * Participants currently connected to a LiveKit room, read from the LiveKit server API.
 * Fails closed: missing LiveKit config, errors and timeouts return an empty list.
 */
export async function listLivekitRoomParticipants(
	roomName: string
): Promise<LivekitRoomParticipant[]> {
	const service = roomServiceClient()
	if (!service) return []
	const now = Date.now()
	const hit = cache.get(roomName)
	if (hit && now - hit.at < PARTICIPANTS_CACHE_MS) return hit.participants
	const participants = fetchParticipants(service, roomName)
	cache.set(roomName, { at: now, participants })
	if (cache.size > 500) {
		for (const [key, entry] of cache) {
			if (now - entry.at >= PARTICIPANTS_CACHE_MS) cache.delete(key)
		}
	}
	return participants
}

/**
 * Same match the webhook span lookup uses: the participant's identity is the ENP's user id
 * (tokens are minted with `identity: userId`), or its token metadata role is `enp`.
 */
export function isEnpLivekitParticipant(
	participant: LivekitRoomParticipant,
	enpUserId: string
): boolean {
	return participant.identity === enpUserId || participant.role === "enp"
}