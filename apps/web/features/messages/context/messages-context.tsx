"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { useFilterTerms } from "@/core/hooks/use-filter-terms"
import { scan } from "@/core/lib/content-filter/client-filter"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { authClient } from "@/services/better-auth/auth-client"
import { orpc, orpcClient } from "@/services/orpc/client"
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
	useDeleteMessageMutation,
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
	pendingTicketHandoffFromRoute,
	sendTextWithTicketHandoff,
} from "@/features/messages/lib/ticket-message-handoff"
import {
	dmFileUrlFromObjectId,
	uploadDmAttachmentFile,
} from "@/features/messages/lib/upload-dm-attachment"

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
	deleteMessage: (messageId: string, scope: "me") => Promise<void>
	loadOlderMessages: () => void
	sendMessage: (opts?: { file?: File | null; content?: string }) => void
	startConversationWithPeer: (
		peerUserId: string,
		existingConversationId?: string | null,
		source?: "profile_qr"
	) => Promise<{ ok: boolean; message?: string }>
	/** ENP or lawyer id from a profile "Chat with me" link. Empty when the chat is not pending. */
	profileChatPeerId: string
}

type TicketStatus = "received" | "in_progress" | "resolved" | "closed"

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
	const ticketIdParam = searchParams.get("ticketId")
	const statusTicketIdParam = searchParams.get("statusTicketId")
	const ticketStatusParam = searchParams.get("ticketStatus")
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
	const deleteMessageMutation = useDeleteMessageMutation()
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
	const consumedTicketStatusUpdateRef = React.useRef("")
	const consumedTicketHandoffRef = React.useRef("")
	const [pendingTicketHandoff, setPendingTicketHandoff] = React.useState<{
		ticketId: number
		conversationId: string
	} | null>(null)

	React.useEffect(() => {
		const handoff = pendingTicketHandoffFromRoute({
			ticketIdParam,
			handoffConversationId: conversationParam,
		})
		if (!handoff) {
			return
		}

		const handoffKey = `${handoff.ticketId}:${handoff.conversationId}`
		if (consumedTicketHandoffRef.current === handoffKey) return
		setPendingTicketHandoff(handoff)
	}, [conversationParam, ticketIdParam])

	const sendMessage = React.useCallback(
		(opts?: { file?: File | null; content?: string }) => {
			const text = (opts?.content ?? draft).trim()
			const file = opts?.file ?? null
			const sharedFiles = pendingSharedFiles
			const textFilter = opts?.content ? scan(text, filterTermsQuery.data ?? []) : draftFilter
			if ((!text && !file && sharedFiles.length === 0) || !selectedId) return
			if (text.length > DM_MESSAGE_MAX_LENGTH) return
			if (text && textFilter.blocked.length > 0) return

			const run = async () => {
				try {
					if (file) setIsUploadingAttachment(true)

					if (file) {
						const uploaded = await uploadDmAttachmentFile({
							file,
							conversationId: selectedId,
						})
						await send.mutateAsync({
							conversationId: selectedId,
							content: file.name,
							type: "file",
							fileUrl: uploaded.fileUrl,
						})
					}

					for (const shared of sharedFiles) {
						await send.mutateAsync({
							conversationId: selectedId,
							content: serializeSecretaryDocumentShare(shared),
							type: "file",
							fileUrl: dmFileUrlFromObjectId(shared.fileObjectId),
						})
					}

					if (text) {
						const nextPendingTicketHandoff = await sendTextWithTicketHandoff({
							send: send.mutateAsync,
							pending: pendingTicketHandoff,
							message: {
								conversationId: selectedId,
								content: text,
								type: "text",
							},
						})
						if (!nextPendingTicketHandoff && pendingTicketHandoff) {
							consumedTicketHandoffRef.current = `${pendingTicketHandoff.ticketId}:${pendingTicketHandoff.conversationId}`
						}
						setPendingTicketHandoff(nextPendingTicketHandoff)
					}

					setDraft("")
					setPendingSharedFiles([])
					setComposeSourceLabel(null)
					clearSecretaryComposeDraft(selectedId)

					const ticketStatusId = Number(statusTicketIdParam ?? ticketIdParam)
					if (
						Number.isInteger(ticketStatusId) &&
						ticketStatusId > 0 &&
						ticketStatusParam === "received" &&
						consumedTicketStatusUpdateRef.current !== `${ticketStatusId}:${selectedId}`
					) {
						try {
							await (
								orpcClient as {
									admin: {
										updateTicketStatus: (input: {
											id: number
											status: TicketStatus
										}) => Promise<unknown>
									}
								}
							).admin.updateTicketStatus({ id: ticketStatusId, status: "in_progress" })
							consumedTicketStatusUpdateRef.current = `${ticketStatusId}:${selectedId}`
							await queryClient.invalidateQueries({ queryKey: api.admin.listTickets.key() })
							await queryClient.invalidateQueries({ queryKey: api.admin.getTicket.key() })
							await queryClient.invalidateQueries({ queryKey: api.admin.listTicketAudits.key() })
						} catch {
							toast.error("Message sent, but the ticket status could not be updated.")
						}
					}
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
		[
			draft,
			draftFilter.blocked.length,
			filterTermsQuery.data,
			pendingSharedFiles,
			pendingTicketHandoff,
			queryClient,
			selectedId,
			send,
			ticketIdParam,
			statusTicketIdParam,
			ticketStatusParam,
		]
	)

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

	const deleteMessage = React.useCallback(
		async (messageId: string, scope: "me") => {
			await deleteMessageMutation.mutateAsync({ messageId, scope })
		},
		[deleteMessageMutation]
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
			deleteMessage,
			loadOlderMessages,
			sendMessage,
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
			openConversation.isPending,
			isPeerTyping,
			typingParticipantName,
			pendingSharedFiles,
			composeSourceLabel,
			clearSelectedConversation,
			clearPendingSharedFile,
			setTyping,
			deleteMessage,
			loadOlderMessages,
			sendMessage,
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
