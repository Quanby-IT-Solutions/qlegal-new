"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { useFilterTerms } from "@/core/hooks/use-filter-terms"
import { scan } from "@/core/lib/content-filter/client-filter"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { authClient } from "@/services/better-auth/auth-client"
import { orpc } from "@/services/orpc/client"
import {
	emitQlegalClientEvent,
	ensureQlegalSocketConnected,
	subscribeQlegalEvent,
} from "@/services/ws/ws-client"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	DM_MESSAGE_MAX_LENGTH,
	flattenMessagePages,
	useConversationMessagesQuery,
	useConversationsQuery,
	useMarkConversationReadMutation,
	useOpenDmConversationMutation,
	useSendMessageMutation,
	useSupportPeersQuery,
	type Conversation,
	type DmPeer,
	type Message,
} from "@/features/messages/api/messages.hooks"
import {
	clearSecretaryComposeDraft,
	readSecretaryComposeDraft,
	type SecretaryComposeAttachment,
} from "@/features/messages/lib/secretary-compose-draft"
import { serializeSecretaryDocumentShare } from "@/features/messages/lib/secretary-document-share"
import {
	findSalesSupportPeer,
	findTechSupportPeer,
} from "@/features/messages/lib/support-peer-display"
import {
	dmFileUrlFromObjectId,
	uploadDmAttachmentFile,
} from "@/features/messages/lib/upload-dm-attachment"
import { registerViewedChatConversation } from "@/features/messages/lib/chat-notification-sound"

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
	userId: string
	isSuperAdmin: boolean
	isSending: boolean
	/** The last send in the open conversation failed; the draft or attachment is still there. */
	sendFailed: boolean
	/** Sends again what failed. */
	retrySend: () => void
	isOpeningConversation: boolean
	isPeerTyping: boolean
	typingParticipantName: string | null
	pendingSharedFiles: SecretaryComposeAttachment[]
	composeSourceLabel: string | null
	setSelectedId: React.Dispatch<React.SetStateAction<string>>
	setDraft: React.Dispatch<React.SetStateAction<string>>
	clearSelectedConversation: () => void
	clearPendingSharedFile: (fileObjectId: string) => void
	setTyping: (isTyping: boolean) => void
	loadOlderMessages: () => void
	/** Resolves `true` once everything was sent (T-013: the composer keeps an attachment until then). */
	sendMessage: (opts?: { file?: File | null; content?: string }) => Promise<boolean>
	replyingTo: Message | null
	setReplyingTo: (message: Message | null) => void
	startConversationWithPeer: (
		peerUserId: string,
		existingConversationId?: string | null,
		source?: "profile_qr"
	) => Promise<{ ok: boolean; message?: string }>
	/** ENP or lawyer id from a profile "Chat with me" link. Empty when the chat is not pending. */
	profileChatPeerId: string
}

const MessagesContext = React.createContext<MessagesContextValue | null>(null)

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function MessagesProvider({ children }: { children: React.ReactNode }) {
	const queryClient = useQueryClient()
	const searchParams = useSearchParams()
	const conversationParam = searchParams.get("conversation")
	const draftParam = searchParams.get("draft")
	const supportParam = searchParams.get("support")
	const withParam = searchParams.get("with")?.trim() ?? ""
	const { data: session } = authClient.useSession()
	const userId = session?.user?.id ?? ""
	const profileQuery = useAuthProfileMeQuery()
	const isSuperAdmin = profileQuery.data?.role === "super_admin"

	const listQuery = useConversationsQuery()
	const conversations = React.useMemo(
		() => (listQuery.data as Conversation[] | undefined) ?? [],
		[listQuery.data]
	)
	const [selectedId, setSelectedId] = React.useState("")
	const [draft, setDraft] = React.useState("")
	const [pendingSharedFiles, setPendingSharedFiles] = React.useState<SecretaryComposeAttachment[]>(
		[]
	)
	const [composeSourceLabel, setComposeSourceLabel] = React.useState<string | null>(null)
	const [replyingTo, setReplyingTo] = React.useState<Message | null>(null)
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
	const supportPeers = useSupportPeersQuery(supportParam === "sales")
	const markReadRef = React.useRef(markRead)
	const consumedDraftParamRef = React.useRef("")
	const consumedSupportIntentRef = React.useRef("")
	const profileChatPeerId = withParam && withParam !== userId ? withParam : ""
	React.useEffect(() => {
		markReadRef.current = markRead
	}, [markRead])
	const selectedIdRef = React.useRef(selectedId)
	React.useEffect(() => {
		selectedIdRef.current = selectedId
	}, [selectedId])
	const [typingByConversation, setTypingByConversation] = React.useState<
		Record<string, { senderUserId: string; isTyping: boolean }>
	>({})
	const typingTimeoutsRef = React.useRef<Record<string, ReturnType<typeof setTimeout>>>({})

	React.useEffect(() => {
		if (!conversationParam) return
		if (selectedId !== conversationParam) {
			setSelectedId(conversationParam)
		}
	}, [conversationParam, selectedId])

	React.useEffect(() => {
		if (!draftParam || !selectedId) return
		const draftKey = `${selectedId}:${draftParam}`
		if (consumedDraftParamRef.current === draftKey) return
		consumedDraftParamRef.current = draftKey
		setDraft(draftParam)
	}, [draftParam, selectedId])

	React.useEffect(() => {
		setReplyingTo(null)
		if (!selectedId) {
			setPendingSharedFiles([])
			setComposeSourceLabel(null)
			return
		}
		const composeDraft = readSecretaryComposeDraft()
		if (composeDraft && composeDraft.conversationId === selectedId) {
			setPendingSharedFiles(composeDraft.attachments)
			setComposeSourceLabel(composeDraft.sourceLabel || null)
			clearSecretaryComposeDraft(selectedId)
			return
		}
		setPendingSharedFiles([])
		setComposeSourceLabel(null)
	}, [selectedId])

	React.useEffect(() => {
		ensureQlegalSocketConnected()

		const offMessage = subscribeQlegalEvent("dm:message", payload => {
			void queryClient.invalidateQueries({ queryKey: api.message.getMessages.key() })
			void queryClient.invalidateQueries({ queryKey: api.message.listConversations.key() })
			if (payload?.conversationId && payload.conversationId === selectedIdRef.current) {
				markReadRef.current.mutate(payload.conversationId)
			}
		})
		const offConversation = subscribeQlegalEvent("dm:conversation-updated", () => {
			void queryClient.invalidateQueries({ queryKey: api.message.listConversations.key() })
		})
		const offConversationDeleted = subscribeQlegalEvent("dm:conversation-deleted", payload => {
			queryClient.setQueryData(
				api.message.listConversations.key(),
				(old: Conversation[] | undefined) =>
					old?.filter(conversation => conversation.id !== payload.conversationId) ?? []
			)
			if (selectedIdRef.current === payload.conversationId) setSelectedId("")
			void queryClient.removeQueries({
				queryKey: [...api.message.getMessages.key(), { id: payload.conversationId }],
			})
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
			offConversationDeleted()
			offRead()
			offTyping()

			for (const timeout of Object.values(typingTimeoutsRef.current)) {
				clearTimeout(timeout)
			}
			typingTimeoutsRef.current = {}
		}
	}, [queryClient, userId])

	// Notification sound: this conversation is on screen while it is selected.
	React.useEffect(() => {
		if (!selectedId) return
		return registerViewedChatConversation(selectedId)
	}, [selectedId])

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
	// Conversation whose last send failed. Keyed by id so switching conversations clears it.
	const [failedSendConversationId, setFailedSendConversationId] = React.useState<string | null>(
		null
	)
	const lastSendOptsRef = React.useRef<{ file?: File | null; content?: string } | undefined>(
		undefined
	)

	const sendMessage = React.useCallback(
		(opts?: { file?: File | null; content?: string }) => {
			const text = (opts?.content ?? draft).trim()
			const file = opts?.file ?? null
			const sharedFiles = pendingSharedFiles
			const replyToMessageId = replyingTo?.id
			const textFilter = opts?.content ? scan(text, filterTermsQuery.data ?? []) : draftFilter
			if ((!text && !file && sharedFiles.length === 0) || !selectedId) return Promise.resolve(false)
			if (text.length > DM_MESSAGE_MAX_LENGTH) return Promise.resolve(false)
			if (text && textFilter.blocked.length > 0) return Promise.resolve(false)

			lastSendOptsRef.current = opts
			setFailedSendConversationId(null)

			const run = async (): Promise<boolean> => {
				try {
					if (file) setIsUploadingAttachment(true)
					let replyAttached = false
					const withReply = <T extends Record<string, unknown>>(payload: T): T & {
						replyToMessageId?: string
					} => {
						if (replyAttached || !replyToMessageId) return payload
						replyAttached = true
						return { ...payload, replyToMessageId }
					}

					if (file) {
						const uploaded = await uploadDmAttachmentFile({
							file,
							conversationId: selectedId,
						})
						await send.mutateAsync(
							withReply({
								conversationId: selectedId,
								content: file.name,
								type: "file" as const,
								fileUrl: uploaded.fileUrl,
							})
						)
					}

					for (const shared of sharedFiles) {
						await send.mutateAsync(
							withReply({
								conversationId: selectedId,
								content: serializeSecretaryDocumentShare(shared),
								type: "file" as const,
								fileUrl: dmFileUrlFromObjectId(shared.fileObjectId),
							})
						)
					}

					if (text) {
						await send.mutateAsync(
							withReply({
								conversationId: selectedId,
								content: text,
								type: "text" as const,
							})
						)
					}

					setDraft("")
					setReplyingTo(null)
					setPendingSharedFiles([])
					setComposeSourceLabel(null)
					clearSecretaryComposeDraft(selectedId)
					return true
				} catch (error) {
					if (isMessageBlockedError(error)) {
						toast.error("This message can't be sent.")
						return false
					}
					const message =
						error instanceof Error && error.message.trim()
							? error.message
							: "Could not send message. Please try again."
					toast.error(message)
					setFailedSendConversationId(selectedId)
					return false
				} finally {
					setIsUploadingAttachment(false)
				}
			}

			return run()
		},
		[draft, draftFilter.blocked.length, filterTermsQuery.data, pendingSharedFiles, replyingTo?.id, selectedId, send]
	)

	const retrySend = React.useCallback(() => {
		void sendMessage(lastSendOptsRef.current)
	}, [sendMessage])

	const loadOlderMessages = React.useCallback(() => {
		if (!hasOlderMessages || loadingOlderMessages) return
		void messagesQuery.fetchNextPage()
	}, [hasOlderMessages, loadingOlderMessages, messagesQuery])

	const clearSelectedConversation = React.useCallback(() => {
		setSelectedId("")
		setPendingSharedFiles([])
		setComposeSourceLabel(null)
	}, [])

	const clearPendingSharedFile = React.useCallback((fileObjectId: string) => {
		setPendingSharedFiles(prev => prev.filter(file => file.fileObjectId !== fileObjectId))
	}, [])

	const startConversationWithPeer = React.useCallback(
		async (
			peerUserId: string,
			_existingConversationId?: string | null,
			source?: "profile_qr"
		): Promise<{ ok: boolean; message?: string }> => {
			if (!peerUserId) return { ok: false, message: "Invalid user selected." }

			try {
				const conversation = await openConversation.mutateAsync(
					source ? { peerUserId, source } : peerUserId
				)
				setSelectedId(conversation.id)
				return { ok: true }
			} catch (error) {
				return {
					ok: false,
					message: getOrpcMutationErrorMessage(
						error,
						"Could not start the conversation. Please try again."
					),
				}
			}
		},
		[openConversation]
	)

	React.useEffect(() => {
		if (
			(supportParam !== "sales" && supportParam !== "tech") ||
			selectedId ||
			supportPeers.isLoading
		)
			return
		if (consumedSupportIntentRef.current === supportParam) return

		const peers = (supportPeers.data as DmPeer[] | undefined) ?? []
		const peer = supportParam === "tech" ? findTechSupportPeer(peers) : findSalesSupportPeer(peers)
		if (!peer) return

		consumedSupportIntentRef.current = supportParam
		void startConversationWithPeer(peer.id, peer.existingConversationId)
	}, [
		selectedId,
		startConversationWithPeer,
		supportParam,
		supportPeers.data,
		supportPeers.isLoading,
	])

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
			userId,
			isSuperAdmin,
			isSending: send.isPending || isUploadingAttachment,
			sendFailed: failedSendConversationId !== null && failedSendConversationId === selectedId,
			retrySend,
			isOpeningConversation: openConversation.isPending,
			isPeerTyping,
			typingParticipantName,
			pendingSharedFiles,
			composeSourceLabel,
			setSelectedId,
			setDraft,
			clearSelectedConversation,
			clearPendingSharedFile,
			setTyping,
			loadOlderMessages,
			sendMessage,
			replyingTo,
			setReplyingTo,
			startConversationWithPeer,
			profileChatPeerId,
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
			userId,
			isSuperAdmin,
			send.isPending,
			isUploadingAttachment,
			failedSendConversationId,
			retrySend,
			openConversation.isPending,
			isPeerTyping,
			typingParticipantName,
			pendingSharedFiles,
			composeSourceLabel,
			clearSelectedConversation,
			clearPendingSharedFile,
			setTyping,
			loadOlderMessages,
			sendMessage,
			replyingTo,
			setReplyingTo,
			startConversationWithPeer,
			profileChatPeerId,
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
