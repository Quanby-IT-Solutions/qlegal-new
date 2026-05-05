"use client"

export type LobbyState =
	| "preparing"
	| "ready"
	| "expired_invite"
	| "failed_verification"
	| "no_permission"
	| "network_issue"

export type SessionPhase = "lobby" | "in_session" | "draft_act" | "finalized"

export type ParticipantRole = "enp" | "client" | "witness"

export type SidePanelTab = "documents" | "chat"

export interface Participant {
	id: string
	name: string
	role: ParticipantRole
	isMuted: boolean
	isCameraOff: boolean
}

export interface ChatMessage {
	id: string
	senderId: string
	senderName: string
	text: string
	timestamp: string
}

export interface SessionDocument {
	id: string
	name: string
	size: string
	uploadedBy: string
	status: "pending" | "signed" | "rejected"
}

export interface DraftNotarialAct {
	documentTitle: string
	notarizationType: string
	parties: string
	pageNo: string
	bookNo: string
	fee: string
	description: string
}

export interface SessionState {
	phase: SessionPhase
	lobbyState: LobbyState
	/** Populated after a successful registry finalize-session-draft call */
	registryActId: string | null
	appointmentId: string
	notaryName: string
	clientName: string
	notarizationType: string
	participants: Participant[]
	documents: SessionDocument[]
	chat: ChatMessage[]
	draftAct: DraftNotarialAct
	isMicOn: boolean
	isCameraOn: boolean
	sidePanelTab: SidePanelTab
	showSignPanel: boolean
}

export const LOBBY_STATE_CONFIG: Record<
	LobbyState,
	{ title: string; description: string; actionLabel?: string; canRetry: boolean }
> = {
	preparing: {
		title: "Preparing Your Session",
		description: "Setting up the notarization environment. This may take a moment…",
		canRetry: false,
	},
	ready: {
		title: "Session Ready",
		description: "All checks passed. You may now join the session.",
		actionLabel: "Join Session",
		canRetry: false,
	},
	expired_invite: {
		title: "Invite Expired",
		description: "This session invite has expired. Please request a new appointment.",
		canRetry: false,
	},
	failed_verification: {
		title: "Verification Failed",
		description: "Your identity could not be verified. Please contact support or try again.",
		canRetry: true,
	},
	no_permission: {
		title: "Permission Denied",
		description:
			"Camera and microphone access is required. Please enable permissions in your browser settings.",
		canRetry: true,
	},
	network_issue: {
		title: "Connection Issue",
		description: "Unable to establish a stable connection. Please check your internet and retry.",
		canRetry: true,
	},
}

export const FIXTURE_PARTICIPANTS: Participant[] = [
	{ id: "p-enp", name: "Maria Cruz", role: "enp", isMuted: false, isCameraOff: false },
	{ id: "p-client", name: "Juan Dela Cruz", role: "client", isMuted: false, isCameraOff: false },
	{ id: "p-witness", name: "Ana Santos", role: "witness", isMuted: true, isCameraOff: false },
]

export const FIXTURE_DOCUMENTS: SessionDocument[] = [
	{
		id: "doc-1",
		name: "Deed_of_Sale.pdf",
		size: "2.4 MB",
		uploadedBy: "Juan Dela Cruz",
		status: "pending",
	},
	{
		id: "doc-2",
		name: "Government_ID_Front.jpg",
		size: "890 KB",
		uploadedBy: "Juan Dela Cruz",
		status: "signed",
	},
	{
		id: "doc-3",
		name: "Special_Power_of_Attorney.pdf",
		size: "1.1 MB",
		uploadedBy: "Maria Cruz",
		status: "pending",
	},
]

export const FIXTURE_CHAT: ChatMessage[] = [
	{
		id: "msg-1",
		senderId: "p-enp",
		senderName: "Maria Cruz",
		text: "Good morning. Let's begin with the Deed of Sale.",
		timestamp: "10:01 AM",
	},
	{
		id: "msg-2",
		senderId: "p-client",
		senderName: "Juan Dela Cruz",
		text: "Good morning, Atty. I have uploaded the documents.",
		timestamp: "10:02 AM",
	},
	{
		id: "msg-3",
		senderId: "p-enp",
		senderName: "Maria Cruz",
		text: "Thank you. I can see them. Let me review before we proceed.",
		timestamp: "10:03 AM",
	},
]

export function createInitialSessionState(): SessionState {
	return {
		phase: "lobby",
		lobbyState: "preparing",
		registryActId: null,
		appointmentId: "appt-003",
		notaryName: "Maria Cruz",
		clientName: "Juan Dela Cruz",
		notarizationType: "Acknowledgment",
		participants: FIXTURE_PARTICIPANTS,
		documents: FIXTURE_DOCUMENTS,
		chat: FIXTURE_CHAT,
		draftAct: {
			documentTitle: "Deed of Sale — Lot 15, Block 3, Makati City",
			notarizationType: "Acknowledgment",
			parties: "Juan Dela Cruz (Vendor) & Carmen Lim (Vendee)",
			pageNo: "",
			bookNo: "",
			fee: "500",
			description: "",
		},
		isMicOn: true,
		isCameraOn: true,
		sidePanelTab: "documents",
		showSignPanel: false,
	}
}
