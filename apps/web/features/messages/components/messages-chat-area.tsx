"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
	ArrowLeft01Icon,
	Attachment01Icon,
	Cancel01Icon,
	Delete02Icon,
	Link04Icon,
	Mail01Icon,
	MessageMultiple01Icon,
	MoreHorizontalCircle01Icon,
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
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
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
import { DmMessageAttachment } from "@/features/messages/components/dm-message-attachment"
import { SecretaryDocumentShareCard } from "@/features/messages/components/secretary-document-share-card"
import { SupportPeerTag } from "@/features/messages/components/support-peer-tag"
import { useMessagesContext } from "@/features/messages/context/messages-context"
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
	"Are consumed QRedits refundable if a session is cancelled?",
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
		clearSelectedConversation,
		isPeerTyping,
		typingParticipantName,
		setTyping,
		loadOlderMessages,
		pendingSharedFiles,
		composeSourceLabel,
		clearPendingSharedFile,
		isSuperAdmin,
		deleteMessage,
	} = useMessagesContext()
	const scrollRef = React.useRef<HTMLDivElement>(null)
	const fileInputRef = React.useRef<HTMLInputElement>(null)
	const [pendingFile, setPendingFile] = React.useState<File | null>(null)
	const [enterpriseFormOpen, setEnterpriseFormOpen] = React.useState(false)
	const [showSuggestedQuestions, setShowSuggestedQuestions] = React.useState(true)
	const [pendingDelete, setPendingDelete] = React.useState<Message | null>(null)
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

	function handleSubmit() {
		setShowSuggestedQuestions(false)
		setTyping(false)
		const file = pendingFile
		sendMessage({ file })
		setPendingFile(null)
		if (fileInputRef.current) fileInputRef.current.value = ""
	}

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
		setPendingFile(file)
	}

	function handleDeleteMessage(message: Message, _scope: "me") {
		setPendingDelete(message)
	}

	async function confirmDeleteMessage() {
		if (!pendingDelete) return
		try {
			await deleteMessage(pendingDelete.id, "me")
			setPendingDelete(null)
		} catch {
			toast.error("Could not delete the message. Please try again.")
		}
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
		setPendingFile(file)
	}

	function clearPendingFile() {
		setPendingFile(null)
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
							: "Choose a conversation from the list to open the chat thread."}
					</p>
				</div>
				{userId ? (
					<div className="m-4 rounded-xl border border-sky-200 bg-sky-50 p-4 dark:border-sky-900 dark:bg-sky-950/40">
						<div className="flex items-start gap-3">
							<div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-700 dark:bg-sky-900 dark:text-sky-200">
								<HugeiconsIcon icon={Mail01Icon} className="size-4" />
							</div>
							<div className="min-w-0 text-left">
								<p className="text-sm font-semibold">Need to send a new message?</p>
								<p className="text-muted-foreground mt-1 text-xs leading-relaxed">
									Click the &quot;New Message&quot; button to start a conversation with an ENP,
									lawyer, or our support team.
								</p>
							</div>
						</div>
					</div>
				) : null}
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
		<div className="bg-background flex min-h-0 flex-1 flex-col overflow-hidden">
			<div className="bg-background/95 supports-[backdrop-filter]:bg-background/80 flex shrink-0 items-center gap-3 border-b px-4 py-3 backdrop-blur">
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="size-8 md:hidden"
					onClick={clearSelectedConversation}
					aria-label="Back to conversations"
				>
					<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" />
				</Button>
				<Avatar size="sm">
					<AvatarImage src={peerImage ?? undefined} />
					<AvatarFallback
						className={cn(isQuanbyLegalChat && "bg-[#0346b4] font-semibold text-white")}
					>
						{isQuanbyLegalChat ? QUANBY_LEGAL_SENDER_INITIALS : getInitials(peerName)}
					</AvatarFallback>
				</Avatar>
				<div className="min-w-0 flex-1">
					<div className="flex items-center gap-1">
						<p className="truncate text-sm font-medium">{peerName}</p>
						{isQuanbyLegalChat ? (
							<Badge variant="secondary" className="px-1.5 py-0 text-[0.625rem]">
								System
							</Badge>
						) : (
							<SupportPeerTag tag={peerSupportTag} />
						)}
						{!isQuanbyLegalChat && !peerSupportTag && peerVerified ? (
							<Badge variant="secondary" className="px-1.5 py-0 text-[0.625rem]">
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
					<Chat.List>
						{hasOlderMessages ? (
							<div className="mb-2 flex justify-center">
								<Button
									type="button"
									variant="ghost"
									size="sm"
									className="text-muted-foreground bg-background/80 h-7 rounded-full border px-3 text-xs shadow-xs"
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
										canManage={isSuperAdmin}
										onDelete={handleDeleteMessage}
									/>
								</React.Fragment>
							)
						})}
						{isQChatAssistant && showSuggestedQuestions && !draft.trim() && !isSending ? (
							<React.Fragment>
								<p className="text-muted-foreground mt-3 mb-1 text-center text-[0.6875rem] font-semibold">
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
					className="bg-background shrink-0 p-3"
					onSubmit={event => {
						event.preventDefault()
						handleSubmit()
					}}
				>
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
						<div className="mb-2 flex items-center gap-2 rounded-xl border px-3 py-2">
							<p className="min-w-0 flex-1 truncate text-xs font-medium">{pendingFile.name}</p>
							<p className="text-muted-foreground shrink-0 text-[0.625rem]">
								{(pendingFile.size / 1024).toFixed(0)} KB
							</p>
							<Button
								type="button"
								size="icon"
								variant="ghost"
								className="size-7 shrink-0"
								onClick={clearPendingFile}
								aria-label="Remove attachment"
							>
								<HugeiconsIcon icon={Cancel01Icon} className="size-3.5" />
							</Button>
						</div>
					) : null}
					<div
						className={cn(
							"border-input bg-muted/30 focus-within:border-ring focus-within:ring-ring/30 flex items-end gap-2 rounded-2xl border p-2 transition-colors focus-within:ring-3",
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
									handleSubmit()
								}
							}}
							className="max-h-32 min-h-9 flex-1 resize-none border-0 bg-transparent px-2 py-2 text-sm shadow-none focus-visible:ring-0"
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
								<p className="text-destructive text-xs" role="alert">
									This message can&apos;t be sent.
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
			<AlertDialog
				open={Boolean(pendingDelete)}
				onOpenChange={open => !open && setPendingDelete(null)}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Remove this message?</AlertDialogTitle>
						<AlertDialogDescription>
							This removes the message from your view only. Other participants will still be able to
							see it.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction variant="destructive" onClick={() => void confirmDeleteMessage()}>
							Remove message
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	)
}

function MessageBubble({
	message,
	currentUserId,
	isFirst,
	isLast,
	peerImage,
	canManage,
	onDelete,
}: {
	message: Message
	currentUserId: string
	isFirst: boolean
	isLast: boolean
	peerImage: string | null
	canManage: boolean
	onDelete: (message: Message, scope: "me") => void
}) {
	const pathname = usePathname()
	const ticketHref =
		message.ticketId && message.ticketCode
			? ((pathname.startsWith("/admin")
					? `/admin/tickets/${message.ticketId}`
					: `/submit-ticket?ticketId=${message.ticketId}`) as Route)
			: null
	const ticketLink = ticketHref ? (
		<Link
			href={ticketHref}
			className="bg-background/15 hover:bg-background/25 inline-flex max-w-full rounded px-1.5 py-0.5 text-[0.625rem] font-semibold tracking-wide underline-offset-2 hover:underline"
		>
			{message.ticketCode}
		</Link>
	) : null
	const messageActions =
		canManage && !message.isDeletedForEveryone ? (
			<DropdownMenu>
				<DropdownMenuTrigger
					render={
						<button
							type="button"
							aria-label="Message actions"
							className="text-muted-foreground hover:bg-muted absolute -top-2 -right-2 z-10 flex size-6 items-center justify-center rounded-full border bg-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100"
						>
							<HugeiconsIcon icon={MoreHorizontalCircle01Icon} className="size-3.5" />
						</button>
					}
				/>
				<DropdownMenuContent align="end" className="w-48">
					<DropdownMenuItem variant="destructive" onClick={() => onDelete(message, "me")}>
						<HugeiconsIcon icon={Delete02Icon} className="size-4" />
						Delete message
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
		) : null

	if (message.type === "system" || message.type === "notification") {
		const passwordNotice = parseDocumentPasswordNotice(message.content)
		const hearingNotice = passwordNotice ? null : parseCommissionHearingNotice(message.content)
		return (
			<div className={cn("mx-auto w-full max-w-md px-2", isFirst ? "mt-2" : "mt-1")}>
				<div className="bg-muted/60 border-border/60 group relative rounded-xl border px-3 py-2.5 shadow-xs">
					{messageActions}
					<p className="text-center text-xs font-semibold text-[#0346b4] dark:text-[#f3b11c]">
						{systemSenderDisplayName(message.senderName)}
					</p>
					{ticketLink ? <div className="mt-2 text-center">{ticketLink}</div> : null}
					{message.isDeletedForEveryone ? (
						<p className="text-muted-foreground mt-2 text-center text-xs italic">
							Message deleted for everyone
						</p>
					) : passwordNotice ? (
						<div className="mt-2 space-y-2 text-left">
							{passwordNotice.documentName ? (
								<p className="text-foreground/90 text-xs font-medium wrap-break-word">
									{passwordNotice.documentName}
								</p>
							) : null}
							<div className="border-border/70 bg-background/70 rounded-lg border px-3 py-2">
								<p className="text-muted-foreground text-[0.625rem] font-medium tracking-wide uppercase">
									Document password
								</p>
								<p className="text-foreground mt-0.5 font-mono text-sm font-semibold tracking-tight break-all select-all">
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
							<p className="text-foreground/90 text-xs font-semibold wrap-break-word">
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
							className="text-foreground/90 mt-1 text-center text-xs wrap-break-word whitespace-pre-wrap"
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
	const looksLikeFilenameOnly =
		Boolean(message.fileUrl) && /^[\w.\- ()[\]]+\.\w{2,8}$/i.test(content)
	const showCaption =
		!message.isDeletedForEveryone &&
		Boolean(content) &&
		content !== "Shared a file" &&
		!looksLikeFilenameOnly &&
		!documentShare
	const attachmentName = content && content !== "Shared a file" ? content : "Attachment"
	return (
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
				{ticketLink}
				{message.isDeletedForEveryone ? (
					<Chat.BubbleMessage>
						<span className="text-muted-foreground text-xs italic">
							Message deleted for everyone
						</span>
					</Chat.BubbleMessage>
				) : null}
				{showCaption ? (
					<Chat.BubbleMessage>
						<LinkifiedText
							text={content}
							className="wrap-break-word whitespace-pre-wrap"
							linkClassName={isMe ? "decoration-primary-foreground/70" : "text-primary"}
						/>
					</Chat.BubbleMessage>
				) : null}
				{documentShare ? (
					<SecretaryDocumentShareCard
						share={documentShare}
						fileUrl={message.fileUrl}
						variant={variant}
					/>
				) : message.fileUrl ? (
					<Chat.BubbleMessage>
						<DmMessageAttachment
							fileUrl={message.fileUrl}
							fileName={attachmentName}
							variant={variant}
						/>
					</Chat.BubbleMessage>
				) : null}
				{!message.fileUrl && !showCaption && !documentShare && !message.isDeletedForEveryone ? (
					<Chat.BubbleMessage>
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
	)
}
