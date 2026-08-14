"use client"

import * as React from "react"
import {
	Add01Icon,
	Attachment01Icon,
	Delete02Icon,
	Download04Icon,
	Edit02Icon,
	File01Icon,
	Message01FreeIcons,
	MoreHorizontalCircle01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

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
import { Avatar, AvatarFallback } from "@/core/components/ui/avatar"
import { Button } from "@/core/components/ui/button"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import {
	useCreateTicketingCommentMutation,
	useDeleteTicketingCommentMutation,
	useTicketingCommentAttachmentsQuery,
	useUpdateTicketingCommentMutation,
} from "@/features/ticketing/api/ticketing.hooks"
import {
	commentAttachmentHref,
	formatTicketingDate,
	formatTicketingFileSize,
	ticketingErrorMessage,
	type TicketingComment,
} from "@/features/ticketing/lib/ticketing"

type CommentNode = TicketingComment & { replies: CommentNode[] }

function initials(name: string) {
	return name
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map(part => part[0])
		.join("")
		.toUpperCase()
}

function buildCommentTree(comments: TicketingComment[]) {
	const nodes = new Map(
		comments.map(comment => [comment.id, { ...comment, replies: [] as CommentNode[] }])
	)
	const roots: CommentNode[] = []

	for (const comment of comments) {
		const node = nodes.get(comment.id)
		const parent = comment.parentCommentId ? nodes.get(comment.parentCommentId) : undefined
		if (!node) continue
		if (!parent || parent.id === node.id) {
			roots.push(node)
			continue
		}

		const seen = new Set([node.id])
		let ancestor: CommentNode | undefined = parent
		let cyclic = false
		while (ancestor) {
			if (seen.has(ancestor.id)) {
				cyclic = true
				break
			}
			seen.add(ancestor.id)
			ancestor = ancestor.parentCommentId ? nodes.get(ancestor.parentCommentId) : undefined
		}
		if (cyclic) roots.push(node)
		else parent.replies.push(node)
	}

	return roots
}

function CommentAttachments({ ticketId, commentId }: { ticketId: string; commentId: string }) {
	const attachments = useTicketingCommentAttachmentsQuery(ticketId, commentId)
	const items = attachments.data?.attachments ?? []

	if (items.length === 0) return null

	return (
		<div className="mt-3 flex flex-wrap gap-2">
			{items.map(attachment => (
				<a
					key={attachment.id}
					href={commentAttachmentHref(ticketId, commentId, attachment.id)}
					target="_blank"
					rel="noreferrer"
					className="bg-background hover:bg-muted/50 group flex min-w-0 items-center gap-2 rounded-lg border py-1.5 pr-2 pl-2.5 text-xs transition-colors"
				>
					<HugeiconsIcon
						icon={File01Icon}
						className="text-primary size-3.5 shrink-0"
						strokeWidth={2}
					/>
					<span className="block max-w-52 truncate font-medium">{attachment.filename}</span>
					<span className="text-muted-foreground shrink-0">
						{formatTicketingFileSize(attachment.size)}
					</span>
					<HugeiconsIcon
						icon={Download04Icon}
						className="text-muted-foreground group-hover:text-primary size-3.5 shrink-0"
						strokeWidth={2}
					/>
				</a>
			))}
		</div>
	)
}

function CommentComposer({
	ticketId,
	parent,
	onCancel,
	onRefresh,
}: {
	ticketId: string
	parent?: TicketingComment
	onCancel: () => void
	onRefresh: () => Promise<void>
}) {
	const createComment = useCreateTicketingCommentMutation()
	const [body, setBody] = React.useState("")
	const [files, setFiles] = React.useState<File[]>([])
	const [error, setError] = React.useState<string | null>(null)
	const textareaId = React.useId()

	async function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault()
		const normalized = body.trim()
		if (!normalized) {
			setError("Enter a comment before posting.")
			return
		}
		if (normalized.length > 3000) {
			setError("Keep the comment to 3,000 characters or fewer.")
			return
		}
		if (files.some(file => file.size <= 0)) {
			setError("Attachments must contain a non-empty file.")
			return
		}

		try {
			const result = await createComment.mutateAsync({
				ticketId,
				body: normalized,
				...(parent ? { parentCommentId: parent.id } : {}),
				attachments: files,
			})
			setBody("")
			setFiles([])
			onCancel()
			await onRefresh()
			if (result.attachmentFailures.length > 0) {
				const firstFailure = result.attachmentFailures[0]
				toast.warning(
					`${parent ? "Reply" : "Comment"} posted, but ${result.attachmentFailures.length} ${result.attachmentFailures.length === 1 ? "attachment" : "attachments"} failed to upload.${firstFailure ? ` ${firstFailure.message}` : ""}`
				)
			} else {
				toast.success(parent ? "Reply posted" : "Comment posted")
			}
		} catch (submitError) {
			setError(ticketingErrorMessage(submitError, "The comment could not be posted."))
		}
	}

	return (
		<form onSubmit={submit} className="bg-background space-y-3 rounded-xl border p-3 shadow-sm">
			<div className="space-y-2">
				<Label htmlFor={textareaId}>
					{parent ? `Reply to ${parent.authorName}` : "Add a comment"}
				</Label>
				<Textarea
					autoFocus
					id={textareaId}
					value={body}
					onChange={event => {
						setBody(event.target.value)
						setError(null)
					}}
					maxLength={3000}
					className="min-h-24 resize-y"
					placeholder={
						parent ? `Reply to ${parent.authorName}…` : "Share an update or ask a question…"
					}
					disabled={createComment.isPending}
					required
				/>
				<p className="text-muted-foreground text-xs">
					Everyone with ticket access can see this message.
				</p>
			</div>
			<div className="space-y-2">
				<Label htmlFor={`${textareaId}-attachments`} className="text-xs">
					<HugeiconsIcon icon={Attachment01Icon} className="size-3.5" strokeWidth={2} />
					Attachments
				</Label>
				<Input
					id={`${textareaId}-attachments`}
					type="file"
					multiple
					className="h-auto min-h-8 py-1"
					disabled={createComment.isPending}
					onChange={event => setFiles(Array.from(event.target.files ?? []))}
				/>
				{files.length > 0 ? (
					<p className="text-muted-foreground text-xs">{files.map(file => file.name).join(", ")}</p>
				) : null}
			</div>
			{error ? (
				<p className="text-destructive text-sm" role="alert">
					{error}
				</p>
			) : null}
			<div className="flex justify-end gap-2">
				<Button
					type="button"
					variant="outline"
					onClick={onCancel}
					disabled={createComment.isPending}
				>
					Cancel
				</Button>
				<Button type="submit" disabled={createComment.isPending}>
					<HugeiconsIcon icon={Add01Icon} className="size-4" strokeWidth={2} />
					{createComment.isPending ? "Posting…" : parent ? "Post reply" : "Post comment"}
				</Button>
			</div>
		</form>
	)
}

function EditCommentForm({
	ticketId,
	comment,
	onCancel,
	onRefresh,
}: {
	ticketId: string
	comment: TicketingComment
	onCancel: () => void
	onRefresh: () => Promise<void>
}) {
	const updateComment = useUpdateTicketingCommentMutation()
	const [body, setBody] = React.useState(comment.body)

	return (
		<form
			className="mt-3 space-y-3"
			onSubmit={event => {
				event.preventDefault()
				void updateComment
					.mutateAsync({ ticketId, commentId: comment.id, body: body.trim() })
					.then(async () => {
						onCancel()
						await onRefresh()
						toast.success("Comment updated")
					})
					.catch(error =>
						toast.error(ticketingErrorMessage(error, "The comment could not be updated."))
					)
			}}
		>
			<Label className="sr-only" htmlFor={`edit-comment-${comment.id}`}>
				Edit comment
			</Label>
			<Textarea
				autoFocus
				id={`edit-comment-${comment.id}`}
				value={body}
				onChange={event => setBody(event.target.value)}
				className="bg-background min-h-24 resize-y"
				maxLength={3000}
				disabled={updateComment.isPending}
				required
			/>
			<div className="flex justify-end gap-2">
				<Button
					type="button"
					variant="outline"
					onClick={onCancel}
					disabled={updateComment.isPending}
				>
					Cancel
				</Button>
				<Button type="submit" disabled={updateComment.isPending || !body.trim()}>
					{updateComment.isPending ? "Saving…" : "Save changes"}
				</Button>
			</div>
		</form>
	)
}

function CommentBranch({
	ticketId,
	comment,
	activeReplyId,
	onReply,
	onCancelReply,
	onRefresh,
}: {
	ticketId: string
	comment: CommentNode
	activeReplyId: string | null
	onReply: (comment: TicketingComment) => void
	onCancelReply: () => void
	onRefresh: () => Promise<void>
}) {
	const deleteComment = useDeleteTicketingCommentMutation()
	const [editing, setEditing] = React.useState(false)
	const [deleteOpen, setDeleteOpen] = React.useState(false)

	return (
		<div className="min-w-0 space-y-3" role="listitem">
			<article className="flex min-w-0 gap-3">
				<Avatar size="sm" className="mt-1">
					<AvatarFallback>{initials(comment.authorName)}</AvatarFallback>
				</Avatar>
				<div className="bg-muted/35 min-w-0 flex-1 rounded-xl rounded-tl-sm border px-4 py-3">
					<div className="flex flex-wrap items-start justify-between gap-2">
						<p className="text-sm font-medium">{comment.authorName}</p>
						<div className="flex items-center gap-1">
							<time className="text-muted-foreground text-xs" dateTime={comment.createdAt}>
								{formatTicketingDate(comment.createdAt, {
									month: "short",
									day: "numeric",
									year: "numeric",
									hour: "numeric",
									minute: "2-digit",
								})}
							</time>
							{comment.canManage ? (
								<DropdownMenu>
									<DropdownMenuTrigger
										render={
											<Button
												type="button"
												variant="ghost"
												size="icon-xs"
												aria-label={`Actions for comment by ${comment.authorName}`}
											/>
										}
									>
										<HugeiconsIcon
											icon={MoreHorizontalCircle01Icon}
											className="size-3.5"
											strokeWidth={2}
										/>
									</DropdownMenuTrigger>
									<DropdownMenuContent align="end" side="bottom" className="w-32">
										<DropdownMenuItem
											onClick={() => {
												onCancelReply()
												setEditing(true)
											}}
										>
											<HugeiconsIcon icon={Edit02Icon} className="size-3.5" strokeWidth={2} />
											Edit
										</DropdownMenuItem>
										<DropdownMenuItem variant="destructive" onClick={() => setDeleteOpen(true)}>
											<HugeiconsIcon icon={Delete02Icon} className="size-3.5" strokeWidth={2} />
											Delete
										</DropdownMenuItem>
									</DropdownMenuContent>
								</DropdownMenu>
							) : null}
						</div>
					</div>
					{editing ? (
						<EditCommentForm
							ticketId={ticketId}
							comment={comment}
							onCancel={() => setEditing(false)}
							onRefresh={onRefresh}
						/>
					) : (
						<>
							<p className="mt-2 text-sm leading-6 break-words whitespace-pre-wrap">
								{comment.body}
							</p>
							<CommentAttachments ticketId={ticketId} commentId={comment.id} />
							<div className="mt-2 flex justify-end">
								<Button
									type="button"
									size="xs"
									variant="ghost"
									onClick={() =>
										activeReplyId === comment.id ? onCancelReply() : onReply(comment)
									}
								>
									<HugeiconsIcon icon={Message01FreeIcons} className="size-3" strokeWidth={2} />
									Reply
								</Button>
							</div>
						</>
					)}
				</div>
			</article>

			{activeReplyId === comment.id ? (
				<div className="ml-9">
					<CommentComposer
						ticketId={ticketId}
						parent={comment}
						onCancel={onCancelReply}
						onRefresh={onRefresh}
					/>
				</div>
			) : null}

			{comment.replies.length > 0 ? (
				<div className="border-border/80 ml-3 space-y-3 border-l pl-3 sm:ml-8 sm:pl-5" role="list">
					{comment.replies.map(reply => (
						<CommentBranch
							key={reply.id}
							ticketId={ticketId}
							comment={reply}
							activeReplyId={activeReplyId}
							onReply={onReply}
							onCancelReply={onCancelReply}
							onRefresh={onRefresh}
						/>
					))}
				</div>
			) : null}

			<AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
				<AlertDialogContent size="sm">
					<AlertDialogHeader>
						<AlertDialogTitle>Delete this comment?</AlertDialogTitle>
						<AlertDialogDescription>
							Its replies and attachments will also be removed. This cannot be undone.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={deleteComment.isPending}>Cancel</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							disabled={deleteComment.isPending}
							onClick={() => {
								void deleteComment
									.mutateAsync({ ticketId, commentId: comment.id })
									.then(async () => {
										setDeleteOpen(false)
										await onRefresh()
										toast.success("Comment deleted")
									})
									.catch(error =>
										toast.error(ticketingErrorMessage(error, "The comment could not be deleted."))
									)
							}}
						>
							{deleteComment.isPending ? "Deleting…" : "Delete"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	)
}

export function TicketingConversation({
	ticketId,
	comments,
	onRefresh,
}: {
	ticketId: string
	comments: TicketingComment[]
	onRefresh: () => Promise<void>
}) {
	const [commentOpen, setCommentOpen] = React.useState(false)
	const [replyTarget, setReplyTarget] = React.useState<TicketingComment | null>(null)
	const tree = React.useMemo(() => buildCommentTree(comments), [comments])

	return (
		<div className="space-y-5">
			<div className="flex justify-end">
				<Button type="button" onClick={() => setCommentOpen(open => !open)}>
					<HugeiconsIcon icon={Add01Icon} className="size-4" strokeWidth={2} />
					Add comment
				</Button>
			</div>
			{commentOpen ? (
				<CommentComposer
					ticketId={ticketId}
					onCancel={() => setCommentOpen(false)}
					onRefresh={onRefresh}
				/>
			) : null}
			{comments.length === 0 ? (
				<div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-10 text-center">
					<HugeiconsIcon
						icon={Message01FreeIcons}
						className="text-muted-foreground/60 mb-3 size-7"
						strokeWidth={2}
					/>
					<p className="text-sm font-medium">No comments yet</p>
					<p className="text-muted-foreground mt-1 max-w-sm text-xs">
						Add the first comment to share an update or ask a question.
					</p>
				</div>
			) : (
				<div className="space-y-5" role="list">
					{tree.map(comment => (
						<CommentBranch
							key={comment.id}
							ticketId={ticketId}
							comment={comment}
							activeReplyId={replyTarget?.id ?? null}
							onReply={setReplyTarget}
							onCancelReply={() => setReplyTarget(null)}
							onRefresh={onRefresh}
						/>
					))}
				</div>
			)}
		</div>
	)
}
