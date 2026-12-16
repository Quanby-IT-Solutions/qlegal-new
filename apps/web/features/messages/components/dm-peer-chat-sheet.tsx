"use client"

import * as React from "react"
import Link from "next/link"
import {
	Attachment01Icon,
	Reply,
	Sent02Icon,
	Tick01Icon,
	TickDouble01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { format, isSameDay } from "date-fns"
import { toast } from "sonner"

import { Chat } from "@/core/components/chat"
import { LinkifiedText } from "@/core/components/linkified-text"
import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Separator } from "@/core/components/ui/separator"
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "@/core/components/ui/sheet"
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn, getInitials } from "@/core/lib/utils"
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
	useDmPeerProfileQuery,
	useMarkConversationReadMutation,
	useOpenDmConversationMutation,
	useSendMessageMutation,
	type Conversation,
	type DmPeerProfile,
	type Message,
} from "@/features/messages/api/messages.hooks"
import { DmComposerAttachment } from "@/features/messages/components/dm-composer-attachment"
import {
	dmGalleryItemsFromThread,
	DmImageGalleryProvider,
} from "@/features/messages/components/dm-image-lightbox"
import { DmMessageAttachment } from "@/features/messages/components/dm-message-attachment"
import {
	DM_REPLY_ACTION_CLASS,
	DmReplyComposerBar,
	DmReplyQuote,
} from "@/features/messages/components/dm-reply-quote"
import { GuestInviteLinkCard } from "@/features/messages/components/guest-invite-link-card"
import { SecretaryDocumentShareCard } from "@/features/messages/components/secretary-document-share-card"
import { SupportPeerTag } from "@/features/messages/components/support-peer-tag"
import {
	DM_JUMP_MISS_MESSAGE,
	dmMessageRowId,
	findDmMessageRow,
	jumpToDmMessageRow,
} from "@/features/messages/lib/dm-jump-to-message"
import { parseGuestInviteLinkMessage } from "@/features/messages/lib/guest-invite-link"
import { pastedImageFile } from "@/features/messages/lib/paste-dm-attachment"
import { parseSecretaryDocumentShare } from "@/features/messages/lib/secretary-document-share"
import {
	uploadDmAttachmentFile,
	validateDmAttachmentFile,
} from "@/features/messages/lib/upload-dm-attachment"
import { registerViewedChatConversation } from "@/features/messages/lib/chat-notification-sound"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

function findConversationWithPeer(
	conversations: Conversation[],
	peerUserId: string
): Conversation | undefined {
	return conversations.find(c => c.participantIds.includes(peerUserId))
}

function formatAbsoluteTime(iso: string | Date | null): string {
	if (!iso) return ""
	try {
		const date = typeof iso === "string" ? new Date(iso) : iso
		return format(date, "PPp")
	} catch {
		return ""
	}
}

function formatShortTime(iso: string | Date | null): string {
	if (!iso) return ""
	try {
		const date = typeof iso === "string" ? new Date(iso) : iso
		return format(date, "p")
	} catch {
		return ""
	}
}

const GROUP_GAP_MS = 10 * 60 * 1000

function formatGroupSeparator(previous: Message | undefined, current: Message): string {
	try {
		const date = new Date(current.createdAt)
		if (!previous || !isSameDay(new Date(previous.createdAt), date)) {
			return format(date, "EEE p")
		}
		return format(date, "p")
	} catch {
		return ""
	}
}

function hasGroupBreak(previous: Message | undefined, current: Message): boolean {
	if (!previous) return true
	try {
		const prev = new Date(previous.createdAt).getTime()
		const curr = new Date(current.createdAt).getTime()
		if (!isSameDay(new Date(prev), new Date(curr))) return true
		return curr - prev > GROUP_GAP_MS
	} catch {
		return true
	}
}

interface DmPeerChatSheetProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	peerUserId: string | null
	peerName: string
	contextLabel?: string | null
	/**
	 * Profile "Chat with me": show an existing thread or an empty state, and
	 * create the DM only when the user sends. Other callers still open on mount.
	 */
	deferCreateUntilSend?: boolean
	/** Passed to openConversation when the first send creates the thread. */
	openSource?: "profile_qr"
	/** Called after the message is stored, with the thread id. */
	onSent?: (conversationId: string) => void
	/** Profile details kept above the transcript. */
	headerExtra?: React.ReactNode
	/**
	 * `sheet` docks the chat to the right edge (document review). `modal` centres
	 * it over the page, which is what the consultation directory wants: the chat
	 * belongs to the card you clicked, not to a side rail. `inline` renders the chat
	 * as a plain panel inside the page (Send quote page); `open` controls whether it loads.
	 */
	presentation?: "sheet" | "modal" | "inline"
}

export function DmPeerChatSheet({
	open,
	onOpenChange,
	peerUserId,
	peerName,
	contextLabel,
	deferCreateUntilSend = false,
	openSource,
	onSent,
	headerExtra,
	presentation = "sheet",
}: DmPeerChatSheetProps) {
	const isModal = presentation === "modal"
	const isInline = presentation === "inline"
	const HeaderWrapper = isInline ? InlineChatHeader : isModal ? DialogHeader : SheetHeader
	const HeaderTitle = isInline ? InlineChatTitle : isModal ? DialogTitle : SheetTitle
	const HeaderDescription = isInline
		? InlineChatDescription
		: isModal
			? DialogDescription
			: SheetDescription
	const queryClient = useQueryClient()
	const { data: session } = authClient.useSession()
	const userId = session?.user?.id ?? ""

	const listQuery = useConversationsQuery()
	const conversations = React.useMemo(
		() => (listQuery.data as Conversation[] | undefined) ?? [],
		[listQuery.data]
	)

	const [conversationId, setConversationId] = React.useState<string | null>(null)
	const [draft, setDraft] = React.useState("")
	const [replyingTo, setReplyingTo] = React.useState<Message | null>(null)
	const [pendingFile, setPendingFile] = React.useState<File | null>(null)
	const [uploading, setUploading] = React.useState(false)
	const [pendingFileFailed, setPendingFileFailed] = React.useState(false)
	/** T-013 §5.3: a quote jump waiting for older pages to load. */
	const pendingJumpRef = React.useRef<{ id: string; pages: number; sawLoading: boolean } | null>(
		null
	)
	const [opening, setOpening] = React.useState(false)
	const [openError, setOpenError] = React.useState<string | null>(null)
	const fileInputRef = React.useRef<HTMLInputElement>(null)

	const openConversation = useOpenDmConversationMutation()
	const messagesQuery = useConversationMessagesQuery(conversationId)
	const thread = React.useMemo(() => flattenMessagePages(messagesQuery.data), [messagesQuery.data])
	const send = useSendMessageMutation()
	const markRead = useMarkConversationReadMutation()
	const markReadRef = React.useRef(markRead)
	React.useEffect(() => {
		markReadRef.current = markRead
	}, [markRead])

	const peerProfileQuery = useDmPeerProfileQuery(peerUserId)
	const peerProfile = peerProfileQuery.data as DmPeerProfile | null | undefined
	const displayName = peerProfile?.name ?? peerName
	const peerImage = peerProfile?.image ?? null
	const peerVerified = peerProfile?.isVerified ?? false
	const peerSupportTag = peerProfile?.supportTag ?? null

	const scrollRef = React.useRef<HTMLDivElement>(null)
	const pendingScrollRestoreRef = React.useRef<number | null>(null)
	const typingTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)
	const [isPeerTyping, setIsPeerTyping] = React.useState(false)

	const initPeerRef = React.useRef<string | null>(null)

	React.useEffect(() => {
		if (!open || !peerUserId) {
			initPeerRef.current = null
			setConversationId(null)
			setDraft("")
			setOpenError(null)
			setOpening(false)
			return
		}

		const existing = findConversationWithPeer(conversations, peerUserId)
		if (existing) {
			setConversationId(existing.id)
			setOpening(false)
			setOpenError(null)
			initPeerRef.current = peerUserId
			return
		}

		if (deferCreateUntilSend) {
			if (!listQuery.isLoading) {
				setConversationId(null)
				setOpening(false)
				setOpenError(null)
				initPeerRef.current = peerUserId
			}
			return
		}

		if (initPeerRef.current === peerUserId) return

		let cancelled = false
		initPeerRef.current = peerUserId
		setOpening(true)
		setOpenError(null)

		void openConversation
			.mutateAsync(peerUserId)
			.then(conversation => {
				if (!cancelled) setConversationId(conversation.id)
			})
			.catch(() => {
				if (!cancelled) {
					setOpenError("Could not open conversation. Please try again.")
					initPeerRef.current = null
				}
			})
			.finally(() => {
				if (!cancelled) setOpening(false)
			})

		return () => {
			cancelled = true
		}
	}, [open, peerUserId, conversations, openConversation, deferCreateUntilSend, listQuery.isLoading])

	React.useEffect(() => {
		if (!open) return

		ensureQlegalSocketConnected()

		const offMessage = subscribeQlegalEvent("dm:message", payload => {
			void queryClient.invalidateQueries({ queryKey: api.message.getMessages.key() })
			void queryClient.invalidateQueries({ queryKey: api.message.listConversations.key() })
			// The peer's reply is on screen, so it is read; otherwise the QChat button's unread
			// badge would show it again once the sheet closes.
			if (
				conversationId &&
				payload?.conversationId === conversationId &&
				payload?.senderId !== userId
			) {
				markReadRef.current.mutate(conversationId)
			}
		})
		const offConversation = subscribeQlegalEvent("dm:conversation-updated", () => {
			void queryClient.invalidateQueries({ queryKey: api.message.listConversations.key() })
		})
		const offRead = subscribeQlegalEvent("dm:read", () => {
			void queryClient.invalidateQueries({ queryKey: api.message.getMessages.key() })
			void queryClient.invalidateQueries({ queryKey: api.message.listConversations.key() })
		})
		const offTyping = subscribeQlegalEvent("dm:typing", payload => {
			if (!conversationId || payload.conversationId !== conversationId) return
			if (payload.senderUserId === userId) return

			setIsPeerTyping(payload.isTyping)
			if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
			if (payload.isTyping) {
				typingTimeoutRef.current = setTimeout(() => setIsPeerTyping(false), 2500)
			}
		})

		return () => {
			offMessage()
			offConversation()
			offRead()
			offTyping()
			if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
		}
	}, [open, conversationId, userId, queryClient])

	// Notification sound: this conversation is on screen while the sheet is open.
	React.useEffect(() => {
		if (!open || !conversationId) return
		return registerViewedChatConversation(conversationId)
	}, [open, conversationId])

	React.useEffect(() => {
		if (!open || !conversationId || !userId) return

		ensureQlegalSocketConnected()
		emitQlegalClientEvent("join-dm", { conversationId })
		markReadRef.current.mutate(conversationId)

		return () => {
			emitQlegalClientEvent("leave-dm", { conversationId })
		}
	}, [open, conversationId, userId])

	React.useEffect(() => {
		const container = scrollRef.current
		if (!container) return

		if (pendingScrollRestoreRef.current !== null) {
			const delta = container.scrollHeight - pendingScrollRestoreRef.current
			container.scrollTop = delta
			pendingScrollRestoreRef.current = null
			return
		}

		container.scrollTo({ top: container.scrollHeight, behavior: "smooth" })
	}, [thread.length, isPeerTyping, messagesQuery.isFetchingNextPage])

	React.useEffect(() => {
		if (!open || !conversationId) return
		if (!draft.trim()) {
			emitQlegalClientEvent("dm:typing", { conversationId, isTyping: false })
			return
		}

		emitQlegalClientEvent("dm:typing", { conversationId, isTyping: true })
		const timeout = setTimeout(() => {
			emitQlegalClientEvent("dm:typing", { conversationId, isTyping: false })
		}, 1200)

		return () => clearTimeout(timeout)
	}, [draft, open, conversationId])

	function handleLoadOlderMessages() {
		const container = scrollRef.current
		if (container) pendingScrollRestoreRef.current = container.scrollHeight
		if (messagesQuery.hasNextPage && !messagesQuery.isFetchingNextPage) {
			void messagesQuery.fetchNextPage()
		}
	}

	const galleryItems = React.useMemo(() => dmGalleryItemsFromThread(thread), [thread])

	function handleJumpToMessage(messageId: string) {
		const row = findDmMessageRow(messageId, scrollRef.current ?? document)
		if (row) {
			jumpToDmMessageRow(row)
			return
		}
		if (!messagesQuery.hasNextPage) {
			toast.error(DM_JUMP_MISS_MESSAGE)
			return
		}
		pendingJumpRef.current = { id: messageId, pages: 1, sawLoading: false }
		handleLoadOlderMessages()
	}

	// Older pages arrived: jump if the original is there, else keep paging (capped), else say so.
	React.useEffect(() => {
		const pending = pendingJumpRef.current
		if (!pending) return
		if (messagesQuery.isFetchingNextPage) {
			pending.sawLoading = true
			return
		}
		if (!pending.sawLoading) return
		const row = findDmMessageRow(pending.id, scrollRef.current ?? document)
		if (row) {
			pendingJumpRef.current = null
			jumpToDmMessageRow(row)
			return
		}
		if (messagesQuery.hasNextPage && pending.pages < 20) {
			pendingJumpRef.current = { ...pending, pages: pending.pages + 1, sawLoading: false }
			handleLoadOlderMessages()
			return
		}
		pendingJumpRef.current = null
		toast.error(DM_JUMP_MISS_MESSAGE)
		// eslint-disable-next-line react-hooks/exhaustive-deps -- reacts to page loads only
	}, [thread, messagesQuery.isFetchingNextPage, messagesQuery.hasNextPage])

	function handlePickFile(event: React.ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0] ?? null
		if (!file) return
		const error = validateDmAttachmentFile(file)
		if (error) {
			toast.error(error)
			event.target.value = ""
			return
		}
		setPendingFileFailed(false)
		setPendingFile(file)
	}

	/**
	 * Paste a screenshot straight into the thread, the way every chat app works.
	 *
	 * Attaching one otherwise means saving it to disk first, finding it in a file picker,
	 * and leaving behind a file nobody wanted.
	 */
	function handlePasteAttachment(event: React.ClipboardEvent<HTMLInputElement>) {
		const file = pastedImageFile(event.clipboardData, new Date())
		if (!file) return

		event.preventDefault()
		const error = validateDmAttachmentFile(file)
		if (error) {
			toast.error(error)
			return
		}
		setPendingFileFailed(false)
		setPendingFile(file)
	}

	function clearPendingFile() {
		setPendingFile(null)
		setPendingFileFailed(false)
		if (fileInputRef.current) fileInputRef.current.value = ""
	}

	React.useEffect(() => {
		setReplyingTo(null)
	}, [conversationId, open])

	const canCompose =
		Boolean(userId) && !opening && !openError && (Boolean(conversationId) || deferCreateUntilSend)

	function handleSend() {
		const text = draft.trim()
		const file = pendingFile
		if ((!text && !file) || !canCompose || text.length > DM_MESSAGE_MAX_LENGTH) return
		if (!conversationId && !deferCreateUntilSend) return

		const run = async () => {
			try {
				let id = conversationId
				if (!id) {
					if (!peerUserId) return
					setOpening(true)
					const conversation = await openConversation.mutateAsync(
						openSource ? { peerUserId, source: openSource } : peerUserId
					)
					id = conversation.id
					setConversationId(id)
					setOpening(false)
				}
				let fileUrl: string | undefined
				setPendingFileFailed(false)
				if (file) {
					setUploading(true)
					const uploaded = await uploadDmAttachmentFile({ file, conversationId: id })
					fileUrl = uploaded.fileUrl
				}
				await send.mutateAsync({
					conversationId: id,
					content: text || (file ? file.name : ""),
					type: fileUrl ? "file" : "text",
					fileUrl,
					...(replyingTo ? { replyToMessageId: replyingTo.id } : {}),
				})
				setDraft("")
				setReplyingTo(null)
				clearPendingFile()
				onSent?.(id)
			} catch (error) {
				if (file) setPendingFileFailed(true)
				toast.error(getOrpcMutationErrorMessage(error, "Could not send message."))
			} finally {
				setUploading(false)
				setOpening(false)
			}
		}

		void run()
	}

	const header = (
		<HeaderWrapper className={cn("shrink-0 border-b px-4 py-3", isInline ? "pr-4" : "pr-12")}>
			<div className="flex items-center gap-3">
				<Avatar size="sm">
					<AvatarImage src={peerImage ?? undefined} />
					<AvatarFallback>{getInitials(displayName)}</AvatarFallback>
				</Avatar>
				<div className="min-w-0 flex-1 text-left">
					<div className="flex items-center gap-1.5">
						<HeaderTitle className="truncate text-sm">{displayName}</HeaderTitle>
						<SupportPeerTag tag={peerSupportTag} />
						{peerVerified ? (
							<Badge variant="secondary" className="px-1.5 py-0 text-[0.625rem]">
								Verified
							</Badge>
						) : null}
					</div>
					<HeaderDescription className="truncate text-xs">
						{contextLabel ? `Re: ${contextLabel}` : (peerSupportTag ?? "Direct message")}
					</HeaderDescription>
				</div>
			</div>
			{headerExtra}
		</HeaderWrapper>
	)

	const body = (
		<div className="flex min-h-0 flex-1 flex-col">
			<div className="flex-1 overflow-y-auto p-4" ref={scrollRef}>
				{!userId ? (
					<p className="text-muted-foreground text-sm">Sign in to send messages.</p>
				) : opening ? (
					<p className="text-muted-foreground text-xs">Opening conversation…</p>
				) : openError ? (
					<p className="text-destructive text-xs">{openError}</p>
				) : listQuery.isLoading && !conversationId ? (
					<p className="text-muted-foreground text-xs">Loading messages…</p>
				) : !conversationId && deferCreateUntilSend ? (
					<p className="text-muted-foreground text-sm">
						No messages yet. Send a message to start the conversation.
					</p>
				) : messagesQuery.isLoading ? (
					<p className="text-muted-foreground text-xs">Loading messages…</p>
				) : (
					<DmImageGalleryProvider items={galleryItems}>
						<Chat.List className="space-y-0">
							{messagesQuery.hasNextPage ? (
								<div className="mb-3 flex justify-center">
									<Button
										type="button"
										variant="ghost"
										size="sm"
										className="text-muted-foreground h-7 text-xs"
										onClick={handleLoadOlderMessages}
										disabled={messagesQuery.isFetchingNextPage}
									>
										{messagesQuery.isFetchingNextPage
											? "Loading older messages…"
											: "Load older messages"}
									</Button>
								</div>
							) : null}
							{thread.length === 0 ? (
								<p className="text-muted-foreground text-sm">No messages yet.</p>
							) : null}
							{thread.map((message, index) => {
								const previous = thread[index - 1]
								const next = thread[index + 1]
								const gapBefore = hasGroupBreak(previous, message)
								const gapAfter = !next || hasGroupBreak(message, next)
								const isFirst = gapBefore || previous?.senderId !== message.senderId
								const isLast = gapAfter || next?.senderId !== message.senderId

								return (
									<React.Fragment key={message.id}>
										{gapBefore ? (
											<Chat.TimeSeparator>
												{formatGroupSeparator(previous, message)}
											</Chat.TimeSeparator>
										) : null}
										<DmMessageBubble
											message={message}
											currentUserId={userId}
											isFirst={isFirst}
											isLast={isLast}
											peerImage={peerImage}
											onReply={setReplyingTo}
											onJumpToMessage={handleJumpToMessage}
										/>
									</React.Fragment>
								)
							})}
							{isPeerTyping ? (
								<Chat.Bubble variant="received" isFirst isLast>
									<Chat.BubbleAvatar
										src={peerImage ?? undefined}
										fallback={getInitials(displayName)}
										showAvatar
									/>
									<div>
										<Chat.BubbleMessage typing />
										<Chat.BubbleTimestamp>{displayName} is typing…</Chat.BubbleTimestamp>
									</div>
								</Chat.Bubble>
							) : null}
						</Chat.List>
					</DmImageGalleryProvider>
				)}
			</div>

			<Separator />
			<form
				className="flex shrink-0 flex-col gap-2 p-3"
				onSubmit={event => {
					event.preventDefault()
					handleSend()
				}}
			>
				{replyingTo ? (
					<DmReplyComposerBar replyTo={replyingTo} onCancel={() => setReplyingTo(null)} />
				) : null}
				{pendingFile ? (
					<DmComposerAttachment
						file={pendingFile}
						status={pendingFileFailed ? "error" : uploading ? "sending" : "idle"}
						onRemove={clearPendingFile}
					/>
				) : null}
				<div className="flex items-center gap-2">
					<input
						ref={fileInputRef}
						type="file"
						className="sr-only"
						accept="image/*,.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
						onChange={handlePickFile}
					/>
					<Button
						type="button"
						size="icon"
						variant="ghost"
						className="size-9 shrink-0"
						onClick={() => fileInputRef.current?.click()}
						disabled={!canCompose || uploading}
						aria-label="Attach image or file"
					>
						<HugeiconsIcon icon={Attachment01Icon} className="size-4" />
					</Button>
					<Input
						placeholder="Type a message…"
						onPaste={handlePasteAttachment}
						value={draft}
						maxLength={DM_MESSAGE_MAX_LENGTH}
						onChange={event => setDraft(event.target.value)}
						className="flex-1"
						disabled={!canCompose}
					/>
					<Button
						type="submit"
						size="icon"
						className="size-9 shrink-0"
						disabled={
							(!draft.trim() && !pendingFile) ||
							!canCompose ||
							send.isPending ||
							uploading ||
							draft.length > DM_MESSAGE_MAX_LENGTH
						}
						aria-label="Send message"
					>
						{send.isPending || uploading ? (
							<Spinner className="size-4" />
						) : (
							<HugeiconsIcon icon={Sent02Icon} className="size-4" />
						)}
					</Button>
				</div>
			</form>

			<div className="text-muted-foreground shrink-0 border-t px-3 py-2 text-center text-[0.6875rem]">
				<Link href="/qchat" className="hover:text-foreground underline-offset-4 hover:underline">
					Open in Messages
				</Link>
				<span aria-hidden> · </span>
				<span>Messages sync with your inbox</span>
			</div>
		</div>
	)

	if (isInline) {
		return (
			<div
				data-testid="dm-peer-chat-inline"
				className="bg-background flex h-full min-h-0 w-full flex-col overflow-hidden"
			>
				{header}
				{body}
			</div>
		)
	}

	if (isModal) {
		return (
			<Dialog open={open} onOpenChange={onOpenChange}>
				<DialogContent
					className="h-[min(85svh,34rem)] gap-0 overflow-hidden p-0 sm:max-w-lg"
					showCloseButton
				>
					{header}
					{body}
				</DialogContent>
			</Dialog>
		)
	}

	return (
		<Sheet open={open} onOpenChange={onOpenChange}>
			<SheetContent
				side="right"
				className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
				showCloseButton
			>
				{header}
				{body}
			</SheetContent>
		</Sheet>
	)
}

function DmMessageBubble({
	message,
	currentUserId,
	isFirst,
	isLast,
	peerImage,
	onReply,
	onJumpToMessage,
}: {
	message: Message
	currentUserId: string
	isFirst: boolean
	isLast: boolean
	peerImage: string | null
	onReply: (message: Message) => void
	onJumpToMessage?: (messageId: string) => void
}) {
	const isMe = message.senderId === currentUserId
	const variant = isMe ? "sent" : "received"
	const avatarFallback = getInitials(message.senderName ?? "")
	const content = message.content?.trim() ?? ""
	const documentShare = parseSecretaryDocumentShare(content)
	const guestInvite = parseGuestInviteLinkMessage(content)
	const looksLikeFilenameOnly =
		Boolean(message.fileUrl) && /^[\w.\- ()[\]]+\.\w{2,8}$/i.test(content)
	const captionText = guestInvite ? guestInvite.body : content
	const showCaption =
		Boolean(captionText) && content !== "Shared a file" && !looksLikeFilenameOnly && !documentShare
	const attachmentName = content && content !== "Shared a file" ? content : "Attachment"
	const isEmpty = !message.fileUrl && !showCaption && !documentShare && !guestInvite
	// T-013 §5.1: the quote is the first child of the first bubble, so it has a surface.
	const quoteSlot: "caption" | "attachment" | "empty" | "own" | null = !message.replyTo
		? null
		: showCaption
			? "caption"
			: !documentShare && message.fileUrl
				? "attachment"
				: isEmpty
					? "empty"
					: "own"
	const quote = message.replyTo ? (
		<DmReplyQuote
			replyTo={message.replyTo}
			variant={variant}
			className="mb-1.5"
			onJump={onJumpToMessage}
		/>
	) : null

	return (
		<div
			id={dmMessageRowId(message.id)}
			data-message-id={message.id}
			tabIndex={-1}
			className="outline-none"
		>
			<Chat.Bubble
				variant={variant}
				isFirst={isFirst}
				isLast={isLast}
				timestamp={formatAbsoluteTime(message.createdAt)}
				className={isFirst ? "mt-2" : "mt-0.5"}
			>
				<Chat.BubbleAvatar
					showAvatar={!isMe && isLast}
					src={!isMe ? (peerImage ?? undefined) : undefined}
					fallback={avatarFallback}
				/>
				<div className="group relative space-y-0.5">
					{!message.isDeletedForEveryone ? (
						<button
							type="button"
							aria-label="Reply to message"
							onClick={() => onReply(message)}
							className={DM_REPLY_ACTION_CLASS}
						>
							<HugeiconsIcon icon={Reply} className="size-3.5" />
						</button>
					) : null}
					{quoteSlot === "own" ? <Chat.BubbleMessage>{quote}</Chat.BubbleMessage> : null}
					{showCaption ? (
						<Chat.BubbleMessage>
							{quoteSlot === "caption" ? quote : null}
							<LinkifiedText
								text={captionText}
								className="text-sm"
								linkClassName={isMe ? "decoration-primary-foreground/70" : "text-primary"}
							/>
						</Chat.BubbleMessage>
					) : null}
					{!message.isDeletedForEveryone && guestInvite ? (
						<GuestInviteLinkCard
							joinUrl={guestInvite.joinUrl}
							kind={guestInvite.kind}
							variant={variant}
						/>
					) : null}
					{documentShare ? (
						<SecretaryDocumentShareCard
							share={documentShare}
							fileUrl={message.fileUrl}
							variant={variant}
						/>
					) : message.fileUrl ? (
						<Chat.BubbleMessage>
							{quoteSlot === "attachment" ? quote : null}
							<DmMessageAttachment
								fileUrl={message.fileUrl}
								fileName={attachmentName}
								variant={variant}
							/>
						</Chat.BubbleMessage>
					) : null}
					{isEmpty ? (
						<Chat.BubbleMessage>
							{quoteSlot === "empty" ? quote : null}
							<span className="text-muted-foreground text-xs italic">Empty message</span>
						</Chat.BubbleMessage>
					) : null}
					{isLast ? (
						<Chat.BubbleTimestamp>
							<span>{formatShortTime(message.createdAt)}</span>
							{isMe ? (
								<HugeiconsIcon
									icon={message.isRead ? TickDouble01Icon : Tick01Icon}
									className={`ml-1 inline size-3 ${message.isRead ? "text-primary" : "text-muted-foreground"}`}
								/>
							) : null}
						</Chat.BubbleTimestamp>
					) : null}
				</div>
			</Chat.Bubble>
		</div>
	)
}

/** Header shims for the inline panel: dialog/sheet titles need their dialog context. */
function InlineChatHeader({ className, ...props }: React.ComponentProps<"div">) {
	return <div className={cn("flex flex-col gap-1.5", className)} {...props} />
}

function InlineChatTitle({ className, ...props }: React.ComponentProps<"h2">) {
	return <h2 className={cn("text-foreground font-medium", className)} {...props} />
}

function InlineChatDescription({ className, ...props }: React.ComponentProps<"p">) {
	return <p className={cn("text-muted-foreground text-sm", className)} {...props} />
}
