"use client"

import { useEffect, useState } from "react"
import { io, type Socket } from "socket.io-client"

import type {
	CommissionHearingChatMessage,
	MeetingEnbSigningWsEvent,
	MeetingSigningWsEvent,
	PostpaidReloadRequest,
	PostpaidStatement,
	PostpaidWaiveRequest,
	SessionChatMessage,
	SessionMeetingTimeBlockWsEvent,
	SessionRecordingNotice,
	TokenPostpaidState,
} from "@repo/contracts"

import { env } from "@/env"

/**
 * Known server → client events on the `/events` namespace.
 * Extend this map as features add real-time payloads.
 */
export type QlegalServerToClientEvents = {
	"pong": (payload: { timestamp: string }) => void
	"ws:error": (payload: { code: string; message: string }) => void
	"ws:joined": (payload: {
		kind: "session" | "dm"
		roomId?: string
		conversationId?: string
	}) => void
	/** ENP inbox: new pending appointment (payload from backend `EventsService`) */
	"appointments:pending": (payload: { appointmentId: string; clientId: string }) => void
	/** Client: confirm / decline / other updates */
	"appointments:updated": (payload: {
		appointmentId: string
		status: string
		/** Present when an ENP moved the meeting or consultation schedule. */
		reason?: "rescheduled" | string
		/** SE-5: unique per emit; dedupe key for at-most-once application. */
		eventId?: string
		/** SE-5: per-resource version; older values are stale. */
		emittedAtMs?: number
	}) => void
	/** Client: secretary requested that an ENP-cancelled appointment move to another ENP */
	"appointment-reassignment:requested": (payload: {
		appointmentId: string
		proposalId: string | null
		originalEnpUserId: string
		proposedEnpUserId: string
	}) => void
	"appointments:payment-updated": (payload: {
		appointmentId: string
		status: "succeeded" | string
	}) => void
	/** Meeting session: ENP (or principal) linked a session recording */
	"appointments:meeting-recording-added": (payload: {
		appointmentId: string
		fileObjectId: string
		uploadedByUserId?: string
	}) => void
	/** Meeting session: ENP deleted a session recording */
	"appointments:meeting-recording-removed": (payload: {
		appointmentId: string
		fileObjectId: string
	}) => void
	/** Live Docs: ENP or client linked a meeting document (consultation + notarization) */
	"appointments:meeting-document-added": (payload: {
		appointmentId: string
		fileObjectId: string
		uploadedByUserId?: string
	}) => void
	/** Live Docs: ENP removed a meeting document */
	"appointments:meeting-document-removed": (payload: {
		appointmentId: string
		fileObjectId: string
	}) => void
	"tokens:balance-updated": (payload: {
		availableTokens: number
		tokenDebt?: number
		paymentIntentId?: string
		postpaid?: TokenPostpaidState
	}) => void
	/** ENP: monthly postpaid statement lifecycle */
	"postpaid:statement-issued": (payload: { statement: PostpaidStatement }) => void
	"postpaid:statement-reminder": (payload: { statement: PostpaidStatement }) => void
	"postpaid:suspended": (payload: { statement: PostpaidStatement }) => void
	"postpaid:statement-settled": (payload: { statement: PostpaidStatement }) => void
	/** ENP: owed postpaid Qredits crossed 80% of the credit limit (sent once per crossing) */
	"postpaid:limit-warning": (payload: {
		creditLimitTokens: number
		outstandingTokens: number
		remainingTokens: number
	}) => void
	/** ENP: a super admin approved or rejected their postpaid reload request */
	"postpaid:reload-decided": (payload: { request: PostpaidReloadRequest }) => void
	/** ENP: a super admin approved or rejected their postpaid usage waive request */
	"postpaid:waive-decided": (payload: { request: PostpaidWaiveRequest }) => void
	/** ENP: invoice pushed from billing.notario.ph */
	"notario-billing:invoice-updated": (payload: {
		invoiceNumber: string
		event: string
		totalPhp: number
		dueAt: string | null
		payUrl: string | null
	}) => void
	/** Identity verification status changed (HyperVerge webhook, refresh, or dedupe result) */
	"identity:updated": (payload: { transactionId: string }) => void
	"signed:ctc-payment-updated": (payload: { requestId: string; status: string }) => void
	"enb-access:payment-updated": (payload: { requestId: string; status: string }) => void
	"commission-hearing:payment-updated": (payload: {
		hearingRoomId: string
		status: string
		paidAt: string | null
	}) => void
	"commission-hearing:opposition-updated": (payload: {
		hearingRoomId: string | null
		applicationId: string
		oppositionId: string
		status: string
	}) => void
	/** ENP inbox: a client uploaded a document for review */
	"document-review:pending": (payload: { reviewRequestId: string; clientId: string }) => void
	/** ENP inbox: client posted an open upload (no notary assigned yet) */
	"document-review:open": (payload: { reviewRequestId: string; clientId: string }) => void
	/** ENP: directed (QR / directory) upload failed before a review was created */
	"document-review:failed-upload-attempt": (payload: {
		attemptId: string
		clientId: string
		clientName?: string | null
		viaQrInvite?: boolean
	}) => void
	/** Client: ENP approved, rejected, or the request was cancelled */
	"document-review:updated": (payload: {
		reviewRequestId: string
		status: string
		appointmentId?: string
		clientEnpDecision?: "accepted" | "denied"
		/** ENP approval is final; the client is not asked to accept or deny. */
		enpApprovalFinal?: boolean
		/** A competing ENP claimed this open marketplace upload. */
		approvedByOtherEnp?: boolean
		/** Open-pool cancel: reason shown to the client (re-upload required). */
		clientNotice?: string
		/** Open-pool cancel: client must submit a new upload. */
		reuploadRequired?: boolean
		/** SE-5: unique per emit; dedupe key for at-most-once application. */
		eventId?: string
		/** SE-5: per-resource version; older values are stale. */
		emittedAtMs?: number
	}) => void
	/** Registered user was invited as a guest principal/witness on a notarization */
	"sessions:guest-invited": (payload: {
		appointmentId: string
		intendedRole: "principal" | "witness" | null
		appearanceMode: "in_person" | "remote" | null
		eventId?: string
		emittedAtMs?: number
	}) => void
	/** LiveKit session room: persisted chat mirrored over WebSocket */
	"session:chat": (payload: SessionChatMessage) => void
	/** LiveKit session room: ENP started or stopped local session recording */
	"session:recording-notice": (payload: SessionRecordingNotice) => void
	/** Live session: ENP left — meeting paused; Time left freezes (egress keeps running) */
	"session:meeting-paused": (payload: {
		sessionRoomId: string
		paused: boolean
		pausedAt?: string | null
		pausedByUserId?: string | null
		meetingEndsAt?: string | null
	}) => void
	/** Live session: ENP rejoined — meeting resumed; paused time added back to meetingEndsAt */
	"session:meeting-resumed": (payload: {
		sessionRoomId: string
		paused: boolean
		pausedAt?: string | null
		pausedByUserId?: string | null
		meetingEndsAt?: string | null
	}) => void
	/** Live session: ENP ended (or system closed) the meeting — all participants should leave */
	"session:ended": (payload: {
		sessionRoomId: string
		appointmentId: string
		status: "ended" | string
		/** `rescheduled` = live room closed for a new schedule; appointment stays confirmed. */
		reason?: "completed" | "rescheduled"
	}) => void
	/** LiveKit session room: ENB principal e-sign phase updated */
	"session:enb-signing": (payload: MeetingEnbSigningWsEvent) => void
	/** Live session: document signing order or signer status changed */
	"session:meeting-signing-updated": (payload: MeetingSigningWsEvent) => void
	/**
	 * This account's access to one signing ceremony was withdrawn, because the ENP
	 * corrected the signer's email (QUA-712). Only the ceremony is revoked — the
	 * recipient stays signed in to the rest of the product.
	 */
	"session:signer-access-revoked": (payload: {
		recipientId: string
		quicksignProjectId: string
		appointmentId: string | null
		accessGeneration: number
	}) => void
	/** Live session: ENP 30-minute meeting token block charged / timer extended */
	"session:meeting-time-block": (payload: SessionMeetingTimeBlockWsEvent) => void
	/** Enterprise queued 1:1: full queue snapshot for waiting UI / ENP panel */
	"session:signer-queue-updated": (payload: {
		appointmentId: string
		sessionRoomId: string | null
		signerAdmissionMode: "shared_room" | "queued_1to1"
		entries: Array<{
			id: string
			appointmentId: string
			signerUserId: string
			signerName: string
			queueNumber: number
			status: string
			pendingDocumentFileObjectIds: string[]
			joinedWaitingAt: string | null
			calledAt: string | null
			notarizationStartedAt: string | null
			notarizationEndedAt: string | null
		}>
		currentSignerUserId: string | null
		nextSignerUserId: string | null
	}) => void
	/** Enterprise queued 1:1: called signer should obtain a LiveKit token */
	"session:signer-notarization-ready": (payload: {
		appointmentId: string
		signerUserId: string
	}) => void
	/** IEN QuickSign: ENP sent this user a document signing link (email + Messages) */
	"quicksign:signing-link-sent": (payload: {
		documentTitle: string
		role: "principal" | "witness" | "enp"
		signDocumentUrl: string
		documentIndex: number | null
		documentCount: number | null
		/** Set only for the booking client — links to their upload details page. */
		reviewRequestId?: string | null
	}) => void
	/** Commission hearing room: ENA opened the hearing */
	"commission-hearing:opened": (payload: { hearingRoomId: string }) => void
	/** Commission hearing: ENA scheduled the virtual summary hearing */
	"commission-hearing:scheduled": (payload: {
		hearingRoomId: string
		scheduledAt: string
		lobbyPath: string
	}) => void
	/** Commission hearing room: ENA ended the hearing */
	"commission-hearing:ended": (payload: { hearingRoomId: string }) => void
	/** Commission hearing application: ENA granted or denied the application */
	"commission-hearing:decided": (payload: { applicationId: string; status: string }) => void
	/** Commission hearing room: persisted chat mirrored over WebSocket */
	"commission-hearing:chat": (payload: CommissionHearingChatMessage) => void
	/** Commission hearing room: server-side egress recording state changed */
	"commission-hearing:recording": (payload: {
		hearingRoomId: string
		status: "started" | "stopped"
		egressId?: string | null
		fileObjectId?: string | null
	}) => void
	/** DM thread: new message (payload matches {@link Message} from contracts) */
	"dm:message": (payload: Record<string, unknown>) => void
	"dm:conversation-updated": (payload: {
		conversationId: string
		lastMessagePreview: string
		lastMessageAt: string
	}) => void
	"dm:conversation-deleted": (payload: { conversationId: string }) => void
	"dm:read": (payload: { conversationId: string; readerUserId: string; readAt: string }) => void
	"dm:typing": (payload: {
		conversationId: string
		senderUserId: string
		isTyping: boolean
	}) => void
}

let socket: Socket | null = null
let socketConnected = false
const socketConnectedListeners = new Set<(connected: boolean) => void>()
const qlegalEventHandlers = new Map<
	keyof QlegalServerToClientEvents,
	Set<(payload: unknown) => void>
>()
let bufferedRecordingNotice: SessionRecordingNotice | null = null
let activeRealtimeLeases = 0
let destroyTimer: number | null = null

function logWsLifecycle(message: string, detail: unknown): void {
	if (env.NODE_ENV !== "development") {
		return
	}
	const c = globalThis.console
	if (typeof c?.info === "function") {
		c.info(`[qlegal-ws] ${message}`, detail)
	}
}

function backendOrigin(): string {
	if (env.NEXT_PUBLIC_WS_ORIGIN) {
		return env.NEXT_PUBLIC_WS_ORIGIN.replace(/\/$/, "")
	}
	const appOrigin =
		typeof window !== "undefined"
			? window.location.origin.replace(/\/$/, "")
			: env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "")

	// Default: same-origin. Next.js rewrites proxy `/socket.io/*` to the Nest backend.
	// This avoids hardcoding ports (your backend might run on :3080, not :3000).
	if (appOrigin) {
		return appOrigin
	}

	// Fallback for non-browser contexts (should not happen because this module is `"use client"`).
	return env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ?? "http://localhost:3001"
}

/**
 * Lazily creates the tab-scoped Socket.IO client (namespace `/events`, cookies/credentials).
 * Call {@link ensureQlegalSocketConnected} after the user is authenticated.
 */
export function getQlegalSocket(): Socket {
	if (socket) {
		return socket
	}

	const instance = io(`${backendOrigin()}/events`, {
		path: "/socket.io",
		addTrailingSlash: false,
		autoConnect: false,
		withCredentials: true,
		reconnection: true,
		reconnectionAttempts: Number.POSITIVE_INFINITY,
		reconnectionDelay: 1000,
		reconnectionDelayMax: 30_000,
		transports: ["websocket", "polling"],
	})

	const setConnected = (connected: boolean) => {
		if (socketConnected === connected) return
		socketConnected = connected
		for (const listener of socketConnectedListeners) {
			listener(connected)
		}
	}

	let presencePingTimer: ReturnType<typeof setInterval> | null = null
	const stopPresencePing = () => {
		if (presencePingTimer) {
			clearInterval(presencePingTimer)
			presencePingTimer = null
		}
	}
	const startPresencePing = () => {
		stopPresencePing()
		/** Ask the server to re-read the active workspace. The connection itself stays online via the server keepalive. */
		presencePingTimer = setInterval(() => {
			if (instance.connected) instance.emit("presence")
		}, 45_000)
		if (instance.connected) instance.emit("presence")
	}

	instance.on("connect", () => {
		setConnected(true)
		startPresencePing()
	})
	instance.on("disconnect", () => {
		stopPresencePing()
		setConnected(false)
	})
	instance.io.on("reconnect", attempt => {
		logWsLifecycle("reconnect", { attempt })
		// Socket.IO room memberships are per-connection — re-join after reconnect.
		const rooms = [...joinedSessionRooms]
		joinedSessionRooms.clear()
		for (const roomId of rooms) {
			void joinSessionRoom(roomId).catch(() => undefined)
		}
	})

	instance.io.on("reconnect_attempt", attempt => {
		logWsLifecycle("reconnect_attempt", { attempt })
	})

	attachBufferedEventForwarders(instance)
	socket = instance
	return instance
}

function attachBufferedEventForwarders(instance: Socket): void {
	const forward = <K extends keyof QlegalServerToClientEvents>(event: K) => {
		instance.on(
			event as never,
			((payload: unknown) => {
				if (event === "session:recording-notice") {
					const notice = payload as SessionRecordingNotice
					bufferedRecordingNotice = notice.status === "stopped" ? null : notice
				}
				for (const handler of qlegalEventHandlers.get(event) ?? []) {
					handler(payload)
				}
			}) as never
		)
	}

	forward("pong")
	forward("ws:error")
	forward("ws:joined")
	forward("appointments:pending")
	forward("appointments:updated")
	forward("appointment-reassignment:requested")
	forward("appointments:payment-updated")
	forward("appointments:meeting-recording-added")
	forward("appointments:meeting-recording-removed")
	forward("appointments:meeting-document-added")
	forward("appointments:meeting-document-removed")
	forward("tokens:balance-updated")
	forward("postpaid:statement-issued")
	forward("postpaid:statement-reminder")
	forward("postpaid:suspended")
	forward("postpaid:statement-settled")
	forward("postpaid:limit-warning")
	forward("postpaid:reload-decided")
	forward("postpaid:waive-decided")
	forward("notario-billing:invoice-updated")
	forward("identity:updated")
	forward("signed:ctc-payment-updated")
	forward("enb-access:payment-updated")
	forward("document-review:pending")
	forward("document-review:open")
	forward("document-review:failed-upload-attempt")
	forward("document-review:updated")
	forward("sessions:guest-invited")
	forward("session:chat")
	forward("session:recording-notice")
	forward("session:meeting-paused")
	forward("session:meeting-resumed")
	forward("session:ended")
	forward("session:enb-signing")
	forward("session:meeting-signing-updated")
	forward("session:signer-access-revoked")
	forward("session:meeting-time-block")
	forward("session:signer-queue-updated")
	forward("session:signer-notarization-ready")
	forward("quicksign:signing-link-sent")
	forward("commission-hearing:opened")
	forward("commission-hearing:scheduled")
	forward("commission-hearing:ended")
	forward("commission-hearing:decided")
	forward("commission-hearing:chat")
	forward("commission-hearing:recording")
	forward("commission-hearing:payment-updated")
	forward("commission-hearing:opposition-updated")
	forward("dm:message")
	forward("dm:conversation-updated")
	forward("dm:conversation-deleted")
	forward("dm:read")
	forward("dm:typing")
}

export function ensureQlegalSocketConnected(): void {
	const client = getQlegalSocket()
	if (!client.connected) {
		client.connect()
	}
}

export function acquireQlegalSocketConnection(): () => void {
	activeRealtimeLeases += 1
	if (destroyTimer) {
		window.clearTimeout(destroyTimer)
		destroyTimer = null
	}
	ensureQlegalSocketConnected()

	let released = false
	return () => {
		if (released) {
			return
		}
		released = true
		activeRealtimeLeases = Math.max(0, activeRealtimeLeases - 1)
		if (activeRealtimeLeases > 0 || destroyTimer) {
			return
		}
		destroyTimer = window.setTimeout(() => {
			destroyTimer = null
			if (activeRealtimeLeases === 0) {
				destroyQlegalSocket()
			}
		}, 500)
	}
}

function whenSocketConnected(): Promise<void> {
	const client = getQlegalSocket()
	if (client.connected) {
		return Promise.resolve()
	}
	return new Promise(resolve => {
		client.once("connect", () => resolve())
	})
}

const joinedSessionRooms = new Set<string>()

/** `ws:error` codes the server sends in reply to `join-session`. */
const JOIN_SESSION_ERROR_CODES = new Set([
	"session_forbidden",
	"unauthenticated",
	"invalid_payload",
])

/** Join a LiveKit session room for real-time events (chat, recording notices). */
export async function joinSessionRoom(roomId: string): Promise<void> {
	ensureQlegalSocketConnected()
	await whenSocketConnected()
	if (joinedSessionRooms.has(roomId)) {
		return
	}

	const client = getQlegalSocket()
	await new Promise<void>((resolve, reject) => {
		const timeout = window.setTimeout(() => {
			client.off("ws:joined", onJoined)
			client.off("ws:error", onError)
			reject(new Error("Timed out joining session room"))
		}, 10_000)

		const onJoined = (payload: { kind: string; roomId?: string }) => {
			if (payload.kind !== "session" || payload.roomId !== roomId) {
				return
			}
			window.clearTimeout(timeout)
			client.off("ws:joined", onJoined)
			client.off("ws:error", onError)
			joinedSessionRooms.add(roomId)
			resolve()
		}

		// Any refusal of this join ends the wait at once; otherwise it only times out 10s later.
		const onError = (payload: { code: string; message: string }) => {
			if (!JOIN_SESSION_ERROR_CODES.has(payload.code)) {
				return
			}
			window.clearTimeout(timeout)
			client.off("ws:joined", onJoined)
			client.off("ws:error", onError)
			reject(new Error(payload.message))
		}

		client.on("ws:joined", onJoined)
		client.on("ws:error", onError)
		client.emit("join-session", { roomId })
	})
}

export function leaveSessionRoom(roomId: string): void {
	if (!joinedSessionRooms.has(roomId)) {
		return
	}
	joinedSessionRooms.delete(roomId)
	emitQlegalClientEvent("leave-session", { roomId })
}

export function destroyQlegalSocket(): void {
	activeRealtimeLeases = 0
	if (destroyTimer) {
		window.clearTimeout(destroyTimer)
		destroyTimer = null
	}
	if (!socket) {
		socketConnected = false
		return
	}
	socket.removeAllListeners()
	socket.disconnect()
	socket = null
	socketConnected = false
	qlegalEventHandlers.clear()
	bufferedRecordingNotice = null
	joinedSessionRooms.clear()
}

/** Subscribe to Socket.IO connect/disconnect for poll gating (PERF-9). */
export function subscribeQlegalSocketConnected(listener: (connected: boolean) => void): () => void {
	socketConnectedListeners.add(listener)
	listener(socketConnected)
	return () => {
		socketConnectedListeners.delete(listener)
	}
}

export function isQlegalSocketConnected(): boolean {
	return socketConnected
}

export function useQlegalSocketConnected(): boolean {
	const [connected, setConnected] = useState(socketConnected)

	useEffect(() => subscribeQlegalSocketConnected(setConnected), [])

	return connected
}

export function subscribeQlegalEvent<K extends keyof QlegalServerToClientEvents>(
	event: K,
	handler: QlegalServerToClientEvents[K]
): () => void {
	const listener = handler as (payload: unknown) => void
	let handlers = qlegalEventHandlers.get(event)
	if (!handlers) {
		handlers = new Set()
		qlegalEventHandlers.set(event, handlers)
	}
	handlers.add(listener)
	if (event === "session:recording-notice" && bufferedRecordingNotice) {
		window.setTimeout(() => listener(bufferedRecordingNotice), 0)
	}
	getQlegalSocket()
	return () => {
		handlers?.delete(listener)
	}
}

export function emitQlegalClientEvent(
	event:
		| "ping"
		| "join-session"
		| "leave-session"
		| "join-dm"
		| "leave-dm"
		| "dm:typing"
		| "session:recording-notice",
	payload?: unknown
): void {
	const client = getQlegalSocket()
	client.emit(event, payload)
}

/** Like {@link emitQlegalClientEvent} but waits until the socket is connected first. */
export async function emitQlegalClientEventAsync(
	event:
		| "ping"
		| "join-session"
		| "leave-session"
		| "join-dm"
		| "leave-dm"
		| "dm:typing"
		| "session:recording-notice",
	payload?: unknown
): Promise<void> {
	ensureQlegalSocketConnected()
	await whenSocketConnected()
	emitQlegalClientEvent(event, payload)
}

/** Stamp workspace presence after switch (or any time the active workspace changes). */
export function emitPresencePing(): void {
	void emitQlegalClientEventAsync("ping").catch(() => undefined)
}
