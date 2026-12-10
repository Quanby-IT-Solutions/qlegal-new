"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import {
	ArrowLeft01Icon,
	Attachment01Icon,
	Link04Icon,
	MessageMultiple01Icon,
	Reply,
	Sent02Icon,
	Tick01Icon,
	TickDouble01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format, isSameDay } from "date-fns"
import { toast } from "sonner"

import { brand } from "@/core/brand/brand"
import { Chat } from "@/core/components/chat"
import { LinkifiedText } from "@/core/components/linkified-text"
import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Separator } from "@/core/components/ui/separator"
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@/core/components/ui/sheet"
import { Spinner } from "@/core/components/ui/spinner"
import { Textarea } from "@/core/components/ui/textarea"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { cn, getInitials } from "@/core/lib/utils"
import { SalesPrefilledEnterpriseForm } from "@/features/enterprise-prefilled-forms/components/sales-prefilled-enterprise-form"
import {
	DM_MESSAGE_MAX_LENGTH,
	getPeerName,
	getPeerSupportTag,
	getPeerVerified,
	useDmPeerProfileQuery,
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
	dmDeletedBubbleTextClass,
	DmReplyComposerBar,
	DmReplyQuote,
} from "@/features/messages/components/dm-reply-quote"
import { GuestInviteLinkCard } from "@/features/messages/components/guest-invite-link-card"
import { SecretaryDocumentShareCard } from "@/features/messages/components/secretary-document-share-card"
import { SupportPeerTag } from "@/features/messages/components/support-peer-tag"
import { useMessagesContext } from "@/features/messages/context/messages-context"
import {
	DM_JUMP_MISS_MESSAGE,
	dmMessageRowId,
	findDmMessageRow,
	jumpToDmMessageRow,
} from "@/features/messages/lib/dm-jump-to-message"
import { parseGuestInviteLinkMessage } from "@/features/messages/lib/guest-invite-link"
import { pastedImageFile } from "@/features/messages/lib/paste-dm-attachment"
import {
	isQuanbyLegalConversation,
	parseCommissionHearingNotice,
	parseDocumentPasswordNotice,
	QUANBY_LEGAL_SENDER_INITIALS,
	QUANBY_LEGAL_SENDER_NAME,
	systemSenderDisplayName,
} from "@/features/messages/lib/quanby-legal-messages"
import { parseSecretaryDocumentShare } from "@/features/messages/lib/secretary-document-share"
import { validateDmAttachmentFile } from "@/features/messages/lib/upload-dm-attachment"

const QCHAT_SUGGESTED_QUESTIONS = [
	"What happens if an ENP's commission expires, is suspended, or revoked?",
	"What factors can cause delays in the processing time of a notarization?",
	"Are Qredits refundable if a session is cancelled?",
	"What should a user do if they encounter identity verification or liveness check issues?",
	"Can a notarization session still proceed if a participant or witness is located outside the Philippines?",
] as const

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
const SUGGESTIONS_IDLE_DELAY_MS = 5 * 1000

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
	if (previous.type !== current.type) return true
	if (current.type === "system" || current.type === "notification") return true
	try {
		const prev = new Date(previous.createdAt).getTime()
		const curr = new Date(current.createdAt).getTime()
		if (!isSameDay(new Date(prev), new Date(curr))) return true
		return curr - prev > GROUP_GAP_MS
	} catch {
		return true
	}
}

export function MessagesChatArea() {
	const pathname = usePathname()
	// Toasts are hidden below md, so a failed send is marked in the composer on phones.
	const isMobile = useIsMobile()
	const {
		selectedConversation,
		selectedId,
		thread,
		loadingMessages,
		loadingOlderMessages,
		hasOlderMessages,
		userId,
		draft,
		draftHasBlock,
		draftMasked,
		draftMaskedText,
		setDraft,
		sendMessage,
		isSending,
		sendFailed,
		retrySend,
		clearSelectedConversation,
		isPeerTyping,
		typingParticipantName,
		setTyping,
		loadOlderMessages,
		pendingSharedFiles,
		composeSourceLabel,
		clearPendingSharedFile,
		replyingTo,
		setReplyingTo,
	} = useMessagesContext()
	const scrollRef = React.useRef<HTMLDivElement>(null)
	const fileInputRef = React.useRef<HTMLInputElement>(null)
	const [pendingFile, setPendingFile] = React.useState<File | null>(null)
	const [pendingFileFailed, setPendingFileFailed] = React.useState(false)
	/** T-013 §5.3: a quote jump waiting for older pages to load. */
	const pendingJumpRef = React.useRef<{ id: string; pages: number; sawLoading: boolean } | null>(
		null
	)
	const [enterpriseFormOpen, setEnterpriseFormOpen] = React.useState(false)
	const [showSuggestedQuestions, setShowSuggestedQuestions] = React.useState(true)
	const pendingScrollRestoreRef = React.useRef<number | null>(null)

	const peerId = React.useMemo(() => {
		if (!selectedConversation || !userId) return null
		return selectedConversation.participantIds.find(id => id !== userId) ?? null
	}, [selectedConversation, userId])

	const peerProfileQuery = useDmPeerProfileQuery(peerId)
	const peerProfile = peerProfileQuery.data as DmPeerProfile | null | undefined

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
	}, [thread.length, isPeerTyping, loadingOlderMessages])

	React.useEffect(() => {
		if (!selectedConversation) return

		if (!draft.trim()) {
			setTyping(false)
			return
		}

		setTyping(true)
		const timeout = setTimeout(() => {
			setTyping(false)
		}, 1200)

		return () => {
			clearTimeout(timeout)
		}
	}, [draft, selectedConversation, setTyping])

	React.useEffect(() => {
		setShowSuggestedQuestions(true)
	}, [selectedId])

	React.useEffect(() => {
		if (draft.trim()) {
			setShowSuggestedQuestions(false)
			return
		}

		if (showSuggestedQuestions) return
		const timeout = window.setTimeout(
			() => setShowSuggestedQuestions(true),
			SUGGESTIONS_IDLE_DELAY_MS
		)
		return () => window.clearTimeout(timeout)
	}, [draft, showSuggestedQuestions])

	function handleLoadOlderMessages() {
		const container = scrollRef.current
		if (container) {
			pendingScrollRestoreRef.current = container.scrollHeight
		}
		loadOlderMessages()
	}

	async function handleSubmit() {
		setShowSuggestedQuestions(false)
		setTyping(false)
		const file = pendingFile
		if (!file) {
			void sendMessage({ file })
			return
		}
		// T-013 §4.5: keep the attachment (with its progress bar) until it has been sent.
		setPendingFileFailed(false)
		const sent = await sendMessage({ file })
		if (sent) clearPendingFile()
		else setPendingFileFailed(true)
	}

	const galleryItems = React.useMemo(() => dmGalleryItemsFromThread(thread), [thread])

	function handleJumpToMessage(messageId: string) {
		const row = findDmMessageRow(messageId, scrollRef.current ?? document)
		if (row) {
			jumpToDmMessageRow(row)
			return
		}
		if (!hasOlderMessages) {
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
		if (loadingOlderMessages) {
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
		if (hasOlderMessages && pending.pages < 20) {
			pendingJumpRef.current = { ...pending, pages: pending.pages + 1, sawLoading: false }
			handleLoadOlderMessages()
			return
		}
		pendingJumpRef.current = null
		toast.error(DM_JUMP_MISS_MESSAGE)
		// eslint-disable-next-line react-hooks/exhaustive-deps -- reacts to page loads only
	}, [thread, loadingOlderMessages, hasOlderMessages])

	function handleSuggestedQuestion(question: string) {
		setShowSuggestedQuestions(false)
		sendMessage({ content: question })
	}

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
	function handlePasteAttachment(event: React.ClipboardEvent<HTMLTextAreaElement>) {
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

	if (!selectedId || !userId) {
		return (
			<div className="flex h-full min-h-0 flex-col">
				<div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
					<div className="bg-primary/10 text-primary flex size-20 items-center justify-center rounded-3xl">
						<HugeiconsIcon icon={MessageMultiple01Icon} className="size-10" />
					</div>
					<h2 className="text-foreground text-lg font-semibold">
						{!userId ? "Sign in to view messages" : "Select a conversation"}
					</h2>
					<p className="text-muted-foreground max-w-xs text-sm">
						{!userId
							? "Your direct messages are available after signing in."
							: "Pick one from the list, or use New Message to start one."}
					</p>
				</div>
			</div>
		)
	}

	const peerName = systemSenderDisplayName(
		peerProfile?.name ??
			(selectedConversation ? getPeerName(selectedConversation, userId) : "Client")
	)
	const peerVerified =
		peerProfile?.isVerified ??
		(selectedConversation ? getPeerVerified(selectedConversation, userId) : false)
	const peerSupportTag =
		peerProfile?.supportTag ??
		(selectedConversation ? getPeerSupportTag(selectedConversation, userId) : null)
	const peerImage = peerProfile?.image ?? null
	const isQuanbyLegalChat = selectedConversation
		? isQuanbyLegalConversation(selectedConversation, userId)
		: false
	const isQChatAssistant = peerSupportTag === "Tech issues"
	const canPrepareEnterpriseForm =
		Boolean(selectedConversation) &&
		!isQuanbyLegalChat &&
		(pathname.startsWith("/sales/messages") || pathname.startsWith("/admin/messages"))

	return (
		<div className="bg-background flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
			<div className="bg-background/95 supports-[backdrop-filter]:bg-background/80 flex min-w-0 shrink-0 items-center gap-3 border-b px-4 py-3 backdrop-blur">
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="size-8 shrink-0 md:hidden"
					onClick={clearSelectedConversation}
					aria-label="Back to conversations"
				>
					<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" />
				</Button>
				<Avatar size="sm" className="shrink-0">
					<AvatarImage src={peerImage ?? undefined} />
					<AvatarFallback
						className={cn(isQuanbyLegalChat && "bg-primary font-semibold text-primary-foreground")}
					>
						{isQuanbyLegalChat ? QUANBY_LEGAL_SENDER_INITIALS : getInitials(peerName)}
					</AvatarFallback>
				</Avatar>
				<div className="min-w-0 flex-1">
					<div className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5">
						<p className="min-w-0 truncate text-sm font-medium">{peerName}</p>
						{isQuanbyLegalChat ? (
							<Badge
								variant="secondary"
								className="max-w-full shrink-0 px-1.5 py-0 text-[0.625rem]"
							>
								System
							</Badge>
						) : (
							<SupportPeerTag tag={peerSupportTag} />
						)}
						{!isQuanbyLegalChat && !peerSupportTag && peerVerified ? (
							<Badge variant="secondary" className="shrink-0 px-1.5 py-0 text-[0.625rem]">
								Verified
							</Badge>
						) : null}
					</div>
					<p className="text-muted-foreground truncate text-xs">
						{isQChatAssistant
							? `Automated answers from ${brand.shortName}`
							: isQuanbyLegalChat
								? `Automated notices from ${brand.shortName}`
								: peerSupportTag
									? peerSupportTag
									: isPeerTyping
										? `${typingParticipantName ?? peerName} is typing…`
										: "Direct message"}
					</p>
				</div>
				{canPrepareEnterpriseForm && selectedConversation ? (
					<Sheet open={enterpriseFormOpen} onOpenChange={setEnterpriseFormOpen}>
						<SheetTrigger render={<Button type="button" variant="outline" size="sm" />}>
							<HugeiconsIcon icon={Link04Icon} className="size-4" strokeWidth={2} />
							<span className="hidden sm:inline">Prepare form</span>
						</SheetTrigger>
						<SheetContent className="w-full overflow-y-auto sm:max-w-3xl" side="right">
							<SheetHeader>
								<SheetTitle>Prepare enterprise application form</SheetTitle>
								<SheetDescription>
									Prefill the form from documents shared in this QChat, then generate the customer
									link for this conversation.
								</SheetDescription>
							</SheetHeader>
							<div className="px-4 pb-6">
								<SalesPrefilledEnterpriseForm conversationId={selectedConversation.id} />
							</div>
						</SheetContent>
					</Sheet>
				) : null}
			</div>

			<div
				className="bg-muted/20 min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-3 py-4 sm:px-4"
				ref={scrollRef}
			>
				{loadingMessages ? (
					<div className="text-muted-foreground flex h-full items-center justify-center gap-2 text-sm">
						<Spinner className="size-4" />
						<span>Loading messages…</span>
					</div>
				) : (
					<DmImageGalleryProvider items={galleryItems}>
						<Chat.List>
							{hasOlderMessages ? (
								<div className="mb-2 flex justify-center">
									<Button
										type="button"
										variant="ghost"
										size="sm"
										className="text-muted-foreground bg-background/80 shadow-xs h-7 rounded-full border px-3 text-xs"
										onClick={handleLoadOlderMessages}
										disabled={loadingOlderMessages}
									>
										{loadingOlderMessages ? "Loading older messages…" : "Load older messages"}
									</Button>
								</div>
							) : null}
							{thread.length === 0 ? (
								<Chat.EmptyState
									title="No messages yet"
									description={`Send a message to start your conversation with ${peerName}.`}
									className="min-h-64"
								/>
							) : null}
							{thread.map((message, index) => {
								const previous = thread[index - 1]
								const next = thread[index + 1]
								const gapBefore = hasGroupBreak(previous, message)
								const gapAfter = !next || hasGroupBreak(message, next)
								const isFirst =
									gapBefore ||
									previous?.senderId !== message.senderId ||
									previous?.type !== message.type
								const isLast =
									gapAfter || next?.senderId !== message.senderId || next?.type !== message.type

								return (
									<React.Fragment key={message.id}>
										{gapBefore ? (
											<Chat.TimeSeparator>
												{formatGroupSeparator(previous, message)}
											</Chat.TimeSeparator>
										) : null}
										<MessageBubble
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
							{isQChatAssistant && showSuggestedQuestions && !draft.trim() && !isSending ? (
								<React.Fragment>
									<p className="text-muted-foreground mb-1 mt-3 text-center text-[0.6875rem] font-semibold">
										Suggested questions
									</p>
									{QCHAT_SUGGESTED_QUESTIONS.map(question => (
										<Chat.Bubble key={question} variant="sent" isFirst isLast className="mt-2">
											<Chat.BubbleMessage className="border-border border bg-white p-0 text-slate-900">
												<button
													type="button"
													disabled={isSending}
													onClick={() => handleSuggestedQuestion(question)}
													className="hover:bg-primary/5 block w-full cursor-pointer px-3.5 py-2 text-left text-sm leading-relaxed transition-colors disabled:cursor-not-allowed disabled:opacity-50"
												>
													{question}
												</button>
											</Chat.BubbleMessage>
										</Chat.Bubble>
									))}
								</React.Fragment>
							) : null}
							{isPeerTyping ? (
								<Chat.Bubble variant="received" isFirst isLast className="mt-2">
									<Chat.BubbleAvatar
										src={peerImage ?? undefined}
										fallback={getInitials(peerName)}
										showAvatar
									/>
									<div>
										<Chat.BubbleMessage typing />
										<Chat.BubbleTimestamp>
											{typingParticipantName ?? peerName} is typing…
										</Chat.BubbleTimestamp>
									</div>
								</Chat.Bubble>
							) : null}
						</Chat.List>
					</DmImageGalleryProvider>
				)}
			</div>

			<Separator className="shrink-0" />
			{isQuanbyLegalChat && !isQChatAssistant ? (
				<div className="bg-muted/20 text-muted-foreground shrink-0 border-t px-4 py-3 text-center text-xs">
					This is a read-only thread from {QUANBY_LEGAL_SENDER_NAME}. Document passwords and
					commission hearing invites are delivered here automatically.
				</div>
			) : (
				<form
					className="bg-background min-w-0 shrink-0 p-3"
					onSubmit={event => {
						event.preventDefault()
						void handleSubmit()
					}}
				>
					{replyingTo ? (
						<DmReplyComposerBar replyTo={replyingTo} onCancel={() => setReplyingTo(null)} />
					) : null}
					{pendingSharedFiles.length > 0 ? (
						<div className="mb-2 space-y-2">
							{composeSourceLabel ? (
								<p className="text-muted-foreground px-1 text-[0.6875rem]">
									Sharing from {composeSourceLabel}
								</p>
							) : null}
							{pendingSharedFiles.map(file => (
								<SecretaryDocumentShareCard
									key={file.fileObjectId}
									share={file}
									variant="compose"
									onRemove={() => clearPendingSharedFile(file.fileObjectId)}
								/>
							))}
						</div>
					) : null}
					{pendingFile ? (
						<DmComposerAttachment
							file={pendingFile}
							status={pendingFileFailed ? "error" : isSending ? "sending" : "idle"}
							onRemove={clearPendingFile}
						/>
					) : null}
					<div
						className={cn(
							"border-input bg-muted/30 focus-within:border-ring focus-within:ring-ring/30 focus-within:ring-3 flex min-w-0 items-end gap-2 rounded-2xl border p-2 transition-colors",
							draftHasBlock && "border-destructive ring-destructive/20 ring-3"
						)}
					>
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
							className="size-9 shrink-0 rounded-full"
							onClick={() => fileInputRef.current?.click()}
							disabled={isSending}
							aria-label="Attach image or file"
						>
							<HugeiconsIcon icon={Attachment01Icon} className="size-4" />
						</Button>
						<Textarea
							onPaste={handlePasteAttachment}
							placeholder="Type a message…"
							value={draft}
							maxLength={DM_MESSAGE_MAX_LENGTH}
							onChange={event => setDraft(event.target.value)}
							onKeyDown={event => {
								if (event.key === "Enter" && !event.shiftKey) {
									event.preventDefault()
									void handleSubmit()
								}
							}}
							className="max-h-32 min-h-9 w-0 min-w-0 flex-1 resize-none border-0 bg-transparent px-2 py-2 text-sm shadow-none focus-visible:ring-0"
							aria-invalid={draftHasBlock}
						/>
						<Button
							type="submit"
							size="icon"
							className="size-9 shrink-0 rounded-full"
							disabled={
								(!draft.trim() && !pendingFile && pendingSharedFiles.length === 0) ||
								isSending ||
								draftHasBlock ||
								draft.length > DM_MESSAGE_MAX_LENGTH
							}
							aria-label="Send message"
						>
							{isSending ? (
								<Spinner className="size-4" />
							) : (
								<HugeiconsIcon icon={Sent02Icon} className="size-4" />
							)}
						</Button>
					</div>
					<div className="mt-1 flex items-center justify-between gap-3 px-2">
						<div>
							{draftHasBlock ? (
								<p className="text-red-700 dark:text-red-300 text-xs" role="alert">
									This message can&apos;t be sent.
								</p>
							) : isMobile && sendFailed ? (
								<p role="alert" className="text-xs">
									<button
										type="button"
										onClick={() => (pendingFile ? void handleSubmit() : retrySend())}
										className="text-red-700 dark:text-red-300 underline underline-offset-2"
									>
										Not sent, tap to retry
									</button>
								</p>
							) : draftMasked && draftMaskedText !== draft ? (
								<p className="text-muted-foreground text-xs">
									Some words will be hidden before sending.
								</p>
							) : (
								// Keyboard advice: three wrapped lines under the composer on a phone,
								// about a key the phone keyboard does not surface the same way.
								<p className="text-muted-foreground hidden text-xs sm:block">
									Press Enter to send, Shift + Enter for a new line. Attach images, PDF, or DOCX
									(max 10MB).
								</p>
							)}
						</div>
						<p className="text-muted-foreground shrink-0 text-xs">
							{draft.length}/{DM_MESSAGE_MAX_LENGTH}
						</p>
					</div>
				</form>
			)}
		</div>
	)
}

function MessageBubble({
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
	// T-013 §5.3: the row a quote jumps to.
	const rowProps = {
		"id": dmMessageRowId(message.id),
		"data-message-id": message.id,
		"tabIndex": -1,
	}

	const messageActions = !message.isDeletedForEveryone ? (
		<button
			type="button"
			aria-label="Reply to message"
			onClick={() => onReply(message)}
			className={DM_REPLY_ACTION_CLASS}
		>
			<HugeiconsIcon icon={Reply} className="size-3.5" />
		</button>
	) : null

	if (message.type === "system" || message.type === "notification") {
		const passwordNotice = parseDocumentPasswordNotice(message.content)
		const hearingNotice = passwordNotice ? null : parseCommissionHearingNotice(message.content)
		return (
			<div
				{...rowProps}
				className={cn("mx-auto w-full max-w-md px-2 outline-none", isFirst ? "mt-2" : "mt-1")}
			>
				<div
					data-dm-bubble
					className="bg-muted/60 border-border/60 shadow-xs group relative rounded-xl border px-3 py-2.5"
				>
					{messageActions}
					{message.replyTo ? (
						<DmReplyQuote
							replyTo={message.replyTo}
							variant="received"
							className="mb-2"
							onJump={onJumpToMessage}
						/>
					) : null}
					<p className="text-center text-xs font-semibold text-primary">
						{systemSenderDisplayName(message.senderName)}
					</p>
					{message.isDeletedForEveryone ? (
						<p className="text-muted-foreground mt-2 text-center text-xs italic">
							Message deleted for everyone
						</p>
					) : passwordNotice ? (
						<div className="mt-2 space-y-2 text-left">
							{passwordNotice.documentName ? (
								<p className="text-foreground/90 wrap-break-word text-xs font-medium">
									{passwordNotice.documentName}
								</p>
							) : null}
							<div className="border-border/70 bg-background/70 rounded-lg border px-3 py-2">
								<p className="text-muted-foreground text-[0.625rem] font-medium uppercase tracking-wide">
									Document password
								</p>
								<p className="text-foreground mt-0.5 select-all break-all font-mono text-sm font-semibold tracking-tight">
									{passwordNotice.password}
								</p>
							</div>
							{passwordNotice.metaLines.length > 0 ? (
								<div className="text-muted-foreground space-y-0.5 text-[0.6875rem]">
									{passwordNotice.metaLines.map((line, index) => (
										<p key={index} className="wrap-break-word">
											{line}
										</p>
									))}
								</div>
							) : null}
						</div>
					) : hearingNotice ? (
						<div className="mt-2 space-y-2 text-left">
							<p className="text-foreground/90 wrap-break-word text-xs font-semibold">
								{hearingNotice.title}
							</p>
							{hearingNotice.bodyLines.length > 0 ? (
								<div className="text-muted-foreground space-y-0.5 text-[0.6875rem]">
									{hearingNotice.bodyLines.map((line, index) => (
										<p key={index} className="wrap-break-word">
											{line}
										</p>
									))}
								</div>
							) : null}
							{hearingNotice.lobbyUrl ? (
								<a
									href={hearingNotice.lobbyUrl}
									className={cn(
										buttonVariants({ size: "sm" }),
										"mt-1 inline-flex w-full justify-center"
									)}
								>
									Open hearing lobby
								</a>
							) : null}
						</div>
					) : (
						<LinkifiedText
							text={message.content}
							className="text-foreground/90 wrap-break-word mt-1 whitespace-pre-wrap text-center text-xs"
							linkClassName="text-primary"
						/>
					)}
					{isLast ? (
						<p className="text-muted-foreground mt-2 text-center text-[0.625rem]">
							{formatShortTime(message.createdAt)}
						</p>
					) : null}
				</div>
			</div>
		)
	}

	const isMe = message.senderId === currentUserId
	const variant = isMe ? "sent" : "received"
	const displaySenderName = systemSenderDisplayName(message.senderName ?? "")
	const avatarFallback =
		displaySenderName === QUANBY_LEGAL_SENDER_NAME
			? QUANBY_LEGAL_SENDER_INITIALS
			: getInitials(displaySenderName)
	const content = message.content?.trim() ?? ""
	const documentShare = parseSecretaryDocumentShare(content)
	const guestInvite = parseGuestInviteLinkMessage(content)
	const looksLikeFilenameOnly =
		Boolean(message.fileUrl) && /^[\w.\- ()[\]]+\.\w{2,8}$/i.test(content)
	const captionText = guestInvite ? guestInvite.body : content
	const showCaption =
		!message.isDeletedForEveryone &&
		Boolean(captionText) &&
		content !== "Shared a file" &&
		!looksLikeFilenameOnly &&
		!documentShare
	const attachmentName = content && content !== "Shared a file" ? content : "Attachment"
	const isEmpty =
		!message.fileUrl &&
		!showCaption &&
		!documentShare &&
		!guestInvite &&
		!message.isDeletedForEveryone
	// T-013 §5.1: the quote is the first child of the first bubble, so it has a surface.
	const quoteSlot: "deleted" | "caption" | "attachment" | "empty" | "own" | null = !message.replyTo
		? null
		: message.isDeletedForEveryone
			? "deleted"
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
		<div {...rowProps} className="outline-none">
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
					{messageActions}
					{/* T-008 §10: staff see which teammate replied in a team thread. */}
					{!isMe && isFirst && message.staffSender ? (
						<p className="text-muted-foreground px-1 text-xs">
							{message.staffSender.name} · {message.staffSender.roleLabel}
						</p>
					) : null}
					{quoteSlot === "own" ? <Chat.BubbleMessage>{quote}</Chat.BubbleMessage> : null}
					{message.isDeletedForEveryone ? (
						<Chat.BubbleMessage>
							{quoteSlot === "deleted" ? quote : null}
							<span className={dmDeletedBubbleTextClass(variant)}>
								Message deleted for everyone
							</span>
						</Chat.BubbleMessage>
					) : null}
					{showCaption ? (
						<Chat.BubbleMessage>
							{quoteSlot === "caption" ? quote : null}
							<LinkifiedText
								text={captionText}
								className="wrap-break-word whitespace-pre-wrap"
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
					{message.fileUrl && message.customerFileName ? (
						<p className="text-muted-foreground px-1 text-xs">
							Client sees: {message.customerFileName}
						</p>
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
									className={cn(
										"ml-1 inline size-3",
										message.isRead ? "text-primary" : "text-muted-foreground"
									)}
								/>
							) : null}
						</Chat.BubbleTimestamp>
					) : null}
				</div>
			</Chat.Bubble>
		</div>
	)
}
