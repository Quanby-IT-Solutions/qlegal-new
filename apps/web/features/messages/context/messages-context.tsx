"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { useFilterTerms } from "@/core/hooks/use-filter-terms"
import { scan } from "@/core/lib/content-filter/client-filter"
import { authClient } from "@/services/better-auth/auth-client"
import { orpc } from "@/services/orpc/client"
import {
	emitQlegalClientEvent,
	ensureQlegalSocketConnected,
	subscribeQlegalEvent,
} from "@/services/ws/ws-client"
import {
	DM_MESSAGE_MAX_LENGTH,
	flattenMessagePages,
	useConversationMessagesQuery,
	useConversationsQuery,
	useMarkConversationReadMutation,
	useOpenDmConversationMutation,
	useSendMessageMutation,
	type Conversation,
	type Message,
} from "@/features/messages/api/messages.hooks"
import {
	dmFileUrlFromObjectId,
	uploadDmAttachmentFile,
} from "@/features/messages/lib/upload-dm-attachment"

export type PendingMessageContext = {
	label: string
	title: string
	fileObjectId: string | null
	fileName: string | null
	fileUrl: string | null
}

type MessagesContextValue = {
	loadingConversations: boolean
	loadingMessages: boolean
	loadingOlderMessages: boolean
	hasOlderMessages: boolean
	conversations: Conversation[]
	thread: Message[]
	selectedId: string
	selectedConversation: Conversation | undefined
	draft: string
	draftBlockedTerms: string[]
	draftHasBlock: boolean
	draftMasked: boolean
	draftMaskedText: string
	pendingContext: PendingMessageContext | null
	userId: string
	isSending: boolean
	isOpeningConversation: boolean
	isPeerTyping: boolean
	typingParticipantName: string | null
	setSelectedId: React.Dispatch<React.SetStateAction<string>>
	setDraft: React.Dispatch<React.SetStateAction<string>>
	clearPendingContext: () => void
	clearSelectedConversation: () => void
	setTyping: (isTyping: boolean) => void
	loadOlderMessages: () => void
	sendMessage: (opts?: { file?: File | null }) => void
	startConversationWithPeer: (
		peerUserId: string,
		existingConversationId?: string | null
	) => Promise<{ ok: boolean; message?: string }>
}

const MessagesContext = React.createContext<MessagesContextValue | null>(null)

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

function buildContextMessage(context: PendingMessageContext): string {
	const lines = [`Regarding ${context.label}: ${context.title}`]
	if (context.fileName) lines.push(`Document: ${context.fileName}`)
	if (context.fileUrl) lines.push(`Attachment: ${context.fileUrl}`)
	return lines.join("\n")
}

export function MessagesProvider({ children }: { children: React.ReactNode }) {
	const queryClient = useQueryClient()
	const searchParams = useSearchParams()
	const { data: session } = authClient.useSession()
	const userId = session?.user?.id ?? ""

	const listQuery = useConversationsQuery()
	const conversations = React.useMemo(
		() => (listQuery.data as Conversation[] | undefined) ?? [],
		[listQuery.data]
	)
	const [selectedId, setSelectedId] = React.useState("")
	const [draft, setDraft] = React.useState("")
	const [pendingContext, setPendingContext] = React.useState<PendingMessageContext | null>(null)
	const filterTermsQuery = useFilterTerms()
	const draftFilter = React.useMemo(() => {
		const terms = filterTermsQuery.data ?? []
		if (!draft || terms.length === 0) {
			return { blocked: [], masked: false, maskedText: draft }
		}
		return scan(draft, terms)
	}, [draft, filterTermsQuery.data])

	const messagesQuery = useConversationMessagesQuery(selectedId || null)
	const thread = React.useMemo(() => flattenMessagePages(messagesQuery.data), [messagesQuery.data])
	const hasOlderMessages = messagesQuery.hasNextPage ?? false
	const loadingOlderMessages = messagesQuery.isFetchingNextPage

	const send = useSendMessageMutation()
	const markRead = useMarkConversationReadMutation()
	const openConversation = useOpenDmConversationMutation()
	const consumedContextKeyRef = React.useRef<string | null>(null)
	const markReadRef = React.useRef(markRead)
	React.useEffect(() => {
		markReadRef.current = markRead
	}, [markRead])
	const [typingByConversation, setTypingByConversation] = React.useState<
		Record<string, { senderUserId: string; isTyping: boolean }>
	>({})
	const typingTimeoutsRef = React.useRef<Record<string, ReturnType<typeof setTimeout>>>({})

	React.useEffect(() => {
		const requestedConversation = searchParams.get("conversation")
		if (requestedConversation && conversations.some(item => item.id === requestedConversation)) {
			setSelectedId(requestedConversation)
			return
		}
		if (!selectedId && conversations[0]) {
			if (typeof window === "undefined" || window.matchMedia("(min-width: 768px)").matches) {
				setSelectedId(conversations[0].id)
			}
		}
	}, [conversations, searchParams, selectedId])

	React.useEffect(() => {
		const requestedConversation = searchParams.get("conversation")
		const label = searchParams.get("context_label")?.trim()
		const title = searchParams.get("context_title")?.trim()
		if (!requestedConversation || selectedId !== requestedConversation || !label || !title) return

		const fileObjectId = searchParams.get("context_file_id")?.trim() || null
		const fileName = searchParams.get("context_file_name")?.trim() || null
		const key = `${requestedConversation}:${label}:${title}:${fileObjectId ?? ""}:${fileName ?? ""}`
		if (consumedContextKeyRef.current === key) return

		consumedContextKeyRef.current = key
		setPendingContext({
			label,
			title,
			fileObjectId,
			fileName,
			fileUrl: fileObjectId ? dmFileUrlFromObjectId(fileObjectId) : null,
		})
	}, [searchParams, selectedId])

	React.useEffect(() => {
		ensureQlegalSocketConnected()

		const offMessage = subscribeQlegalEvent("dm:message", () => {
			void queryClient.invalidateQueries({ queryKey: api.message.getMessages.key() })
			void queryClient.invalidateQueries({ queryKey: api.message.listConversations.key() })
		})
		const offConversation = subscribeQlegalEvent("dm:conversation-updated", () => {
			void queryClient.invalidateQueries({ queryKey: api.message.listConversations.key() })
		})
		const offRead = subscribeQlegalEvent("dm:read", () => {
			void queryClient.invalidateQueries({ queryKey: api.message.getMessages.key() })
			void queryClient.invalidateQueries({ queryKey: api.message.listConversations.key() })
		})
		const offTyping = subscribeQlegalEvent("dm:typing", payload => {
			if (!payload.conversationId || payload.senderUserId === userId) return

			setTypingByConversation(prev => ({
				...prev,
				[payload.conversationId]: {
					senderUserId: payload.senderUserId,
					isTyping: payload.isTyping,
				},
			}))

			if (typingTimeoutsRef.current[payload.conversationId]) {
				clearTimeout(typingTimeoutsRef.current[payload.conversationId])
			}

			if (payload.isTyping) {
				typingTimeoutsRef.current[payload.conversationId] = setTimeout(() => {
					setTypingByConversation(prev => ({
						...prev,
						[payload.conversationId]: {
							senderUserId: payload.senderUserId,
							isTyping: false,
						},
					}))
				}, 2500)
			}
		})

		return () => {
			offMessage()
			offConversation()
			offRead()
			offTyping()

			for (const timeout of Object.values(typingTimeoutsRef.current)) {
				clearTimeout(timeout)
			}
			typingTimeoutsRef.current = {}
		}
	}, [queryClient, userId])

	React.useEffect(() => {
		if (!selectedId || !userId) return

		ensureQlegalSocketConnected()
		emitQlegalClientEvent("join-dm", { conversationId: selectedId })
		markReadRef.current.mutate(selectedId)

		return () => {
			emitQlegalClientEvent("leave-dm", { conversationId: selectedId })
		}
	}, [selectedId, userId])

	const selectedConversation = React.useMemo(
		() => conversations.find(conversation => conversation.id === selectedId),
		[conversations, selectedId]
	)

	const [isUploadingAttachment, setIsUploadingAttachment] = React.useState(false)

	const sendMessage = React.useCallback(
		(opts?: { file?: File | null }) => {
			const text = draft.trim()
			const file = opts?.file ?? null
			if ((!text && !file) || !selectedId) return
			if (text.length > DM_MESSAGE_MAX_LENGTH) return
			if (text && draftFilter.blocked.length > 0) return

			const run = async () => {
				try {
					let fileUrl: string | undefined
					if (file) {
						setIsUploadingAttachment(true)
						const uploaded = await uploadDmAttachmentFile({
							file,
							conversationId: selectedId,
						})
						fileUrl = uploaded.fileUrl
					}
					if (pendingContext) {
						await send.mutateAsync({
							conversationId: selectedId,
							content: buildContextMessage(pendingContext),
							type: "text",
						})
					}
					await send.mutateAsync({
						conversationId: selectedId,
						content: text || (file ? file.name : ""),
						type: fileUrl ? "file" : "text",
						fileUrl,
					})
					setDraft("")
					setPendingContext(null)
				} catch (error) {
					if (isMessageBlockedError(error)) {
						toast.error("This message can't be sent.")
						return
					}
					const message =
						error instanceof Error && error.message.trim()
							? error.message
							: "Could not send message. Please try again."
					toast.error(message)
				} finally {
					setIsUploadingAttachment(false)
				}
			}

			void run()
		},
		[draft, draftFilter.blocked.length, pendingContext, selectedId, send]
	)

	const loadOlderMessages = React.useCallback(() => {
		if (!hasOlderMessages || loadingOlderMessages) return
		void messagesQuery.fetchNextPage()
	}, [hasOlderMessages, loadingOlderMessages, messagesQuery])

	const clearSelectedConversation = React.useCallback(() => {
		setSelectedId("")
	}, [])

	const clearPendingContext = React.useCallback(() => {
		setPendingContext(null)
	}, [])

	const startConversationWithPeer = React.useCallback(
		async (
			peerUserId: string,
			_existingConversationId?: string | null
		): Promise<{ ok: boolean; message?: string }> => {
			if (!peerUserId) return { ok: false, message: "Invalid user selected." }

			try {
				const conversation = await openConversation.mutateAsync(peerUserId)
				setSelectedId(conversation.id)
				return { ok: true }
			} catch {
				return { ok: false, message: "Could not start the conversation. Please try again." }
			}
		},
		[openConversation]
	)

	const setTyping = React.useCallback(
		(isTyping: boolean) => {
			if (!selectedId) return
			emitQlegalClientEvent("dm:typing", { conversationId: selectedId, isTyping })
		},
		[selectedId]
	)

	const isPeerTyping = selectedId ? (typingByConversation[selectedId]?.isTyping ?? false) : false
	const typingParticipantName = isPeerTyping
		? selectedConversation
			? (selectedConversation.participantNames[
					selectedConversation.participantIds.findIndex(id => id !== userId)
				] ?? "Someone")
			: "Someone"
		: null

	const value = React.useMemo<MessagesContextValue>(
		() => ({
			loadingConversations: listQuery.isLoading,
			loadingMessages: messagesQuery.isLoading,
			loadingOlderMessages,
			hasOlderMessages,
			conversations,
			thread,
			selectedId,
			selectedConversation,
			draft,
			draftBlockedTerms: draftFilter.blocked,
			draftHasBlock: draftFilter.blocked.length > 0,
			draftMasked: draftFilter.masked,
			draftMaskedText: draftFilter.maskedText,
			pendingContext,
			userId,
			isSending: send.isPending || isUploadingAttachment,
			isOpeningConversation: openConversation.isPending,
			isPeerTyping,
			typingParticipantName,
			setSelectedId,
			setDraft,
			clearPendingContext,
			clearSelectedConversation,
			setTyping,
			loadOlderMessages,
			sendMessage,
			startConversationWithPeer,
		}),
		[
			listQuery.isLoading,
			messagesQuery.isLoading,
			loadingOlderMessages,
			hasOlderMessages,
			conversations,
			thread,
			selectedId,
			selectedConversation,
			draft,
			draftFilter,
			pendingContext,
			userId,
			send.isPending,
			isUploadingAttachment,
			openConversation.isPending,
			isPeerTyping,
			typingParticipantName,
			clearPendingContext,
			clearSelectedConversation,
			setTyping,
			loadOlderMessages,
			sendMessage,
			startConversationWithPeer,
		]
	)

	return <MessagesContext.Provider value={value}>{children}</MessagesContext.Provider>
}

function isMessageBlockedError(error: unknown): boolean {
	if (!error || typeof error !== "object") return false
	const record = error as Record<string, unknown>
	if (record.code === "MESSAGE_BLOCKED") return true
	const data = record.data as Record<string, unknown> | undefined
	if (data?.code === "MESSAGE_BLOCKED") return true
	const body = record.body as Record<string, unknown> | undefined
	if (body?.code === "MESSAGE_BLOCKED") return true
	const nestedError = body?.error as Record<string, unknown> | undefined
	return nestedError?.code === "MESSAGE_BLOCKED"
}

export function useMessagesContext() {
	const context = React.useContext(MessagesContext)
	if (!context) {
		throw new Error("useMessagesContext must be used within MessagesProvider")
	}
	return context
}
