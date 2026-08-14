"use client"

import * as React from "react"
import {
	Attachment01Icon,
	Building02Icon,
	Calendar03Icon,
	Download04Icon,
	Edit02Icon,
	File01Icon,
	FolderLibraryIcon,
	Loading03Icon,
	Location01Icon,
	Message01FreeIcons,
	Tag01Icon,
	Upload04Icon,
	UserIcon,
	ViewIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { cn } from "@/core/lib/utils"
import {
	useTicketingAttachmentsQuery,
	useTicketingCommentsQuery,
	useTicketingTicketQuery,
	useUploadTicketingAttachmentsMutation,
} from "@/features/ticketing/api/ticketing.hooks"
import {
	TicketingPriorityBadge,
	TicketingStatusBadge,
} from "@/features/ticketing/components/ticketing-badges"
import { TicketingConversation } from "@/features/ticketing/components/ticketing-conversation"
import {
	formatTicketingDate,
	formatTicketingFileSize,
	ticketAttachmentHref,
	ticketingErrorMessage,
	ticketingLabel,
	type TicketingTicket,
} from "@/features/ticketing/lib/ticketing"

function DetailItem({
	icon,
	label,
	children,
}: {
	icon: typeof Tag01Icon
	label: string
	children: React.ReactNode
}) {
	return (
		<div className="flex gap-3 py-2.5">
			<HugeiconsIcon
				icon={icon}
				className="text-muted-foreground mt-0.5 size-4 shrink-0"
				strokeWidth={2}
			/>
			<div className="min-w-0">
				<dt className="text-muted-foreground text-xs">{label}</dt>
				<dd className="mt-0.5 text-sm font-medium break-words">{children}</dd>
			</div>
		</div>
	)
}

function DetailsSkeleton() {
	return (
		<div className="grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
			<div className="space-y-4">
				<div className="bg-muted/60 h-36 animate-pulse rounded-xl" />
				<div className="bg-muted/60 h-44 animate-pulse rounded-xl" />
				<div className="bg-muted/60 h-52 animate-pulse rounded-xl" />
			</div>
			<div className="space-y-4">
				<div className="bg-muted/60 h-64 animate-pulse rounded-xl" />
				<div className="bg-muted/60 h-40 animate-pulse rounded-xl" />
			</div>
		</div>
	)
}

export function TicketingDetailsDialog({
	ticket,
	open,
	onOpenChange,
	onEdit,
}: {
	ticket: TicketingTicket | null
	open: boolean
	onOpenChange: (open: boolean) => void
	onEdit: (ticket: TicketingTicket) => void
}) {
	const ticketId = ticket?.id ?? null
	const details = useTicketingTicketQuery(ticketId, open)
	const comments = useTicketingCommentsQuery(ticketId, open)
	const attachments = useTicketingAttachmentsQuery(ticketId, open)
	const uploadAttachments = useUploadTicketingAttachmentsMutation()
	const current = details.data?.ticket ?? ticket

	async function refresh() {
		await Promise.all([details.refetch(), comments.refetch(), attachments.refetch()])
	}

	async function handleAttachmentUpload(event: React.ChangeEvent<HTMLInputElement>) {
		if (!current || uploadAttachments.isPending) return
		const input = event.currentTarget
		const files = Array.from(input.files ?? [])
		if (files.length === 0) return

		try {
			const result = await uploadAttachments.mutateAsync({
				ticketId: current.id,
				attachments: files,
			})
			input.value = ""
			await attachments.refetch()
			if (result.attachmentFailures.length > 0) {
				const firstFailure = result.attachmentFailures[0]
				toast.warning(
					`${result.attachmentFailures.length} ${result.attachmentFailures.length === 1 ? "attachment" : "attachments"} failed to upload.${firstFailure ? ` ${firstFailure.message}` : ""}`
				)
			} else {
				toast.success(
					`${files.length} ${files.length === 1 ? "attachment" : "attachments"} uploaded`
				)
			}
		} catch (error) {
			toast.error(ticketingErrorMessage(error, "The attachments could not be uploaded."))
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex max-h-[calc(100svh-1rem)] max-w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-h-[calc(100svh-2rem)] sm:max-w-6xl">
				{current ? (
					<DialogHeader className="shrink-0 border-b px-4 py-4 pr-12 sm:px-6">
						<div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
							<div className="min-w-0">
								<div className="text-muted-foreground mb-2 flex flex-wrap items-center gap-2 text-sm">
									<span className="bg-muted rounded-md px-2 py-1 font-mono text-xs font-medium">
										TKT-{current.ticketNumber}
									</span>
									<span>Created {formatTicketingDate(current.createdAt)}</span>
								</div>
								<DialogTitle className="max-w-3xl text-lg break-words sm:text-xl">
									{current.title}
								</DialogTitle>
								<DialogDescription>
									Requested by{" "}
									{details.data?.requester?.name ?? current.requesterName ?? "Ticketing requester"}
								</DialogDescription>
							</div>
							<div className="flex shrink-0 flex-wrap items-center gap-2">
								<TicketingStatusBadge status={current.status} />
								<TicketingPriorityBadge priority={current.priority} />
								<Button
									type="button"
									variant="outline"
									onClick={() => {
										onOpenChange(false)
										onEdit(current)
									}}
								>
									<HugeiconsIcon icon={Edit02Icon} className="size-4" strokeWidth={2} />
									Edit
								</Button>
							</div>
						</div>
					</DialogHeader>
				) : null}

				{details.isError || comments.isError || attachments.isError ? (
					<div className="p-5">
						<div className="border-destructive/30 bg-destructive/5 text-destructive rounded-xl border p-4 text-sm">
							{details.error instanceof Error
								? details.error.message
								: comments.error instanceof Error
									? comments.error.message
									: attachments.error instanceof Error
										? attachments.error.message
										: "Ticket details could not be loaded."}
						</div>
					</div>
				) : details.data && current ? (
					<div className="min-h-0 overflow-y-auto px-4 py-5 sm:px-6">
						<div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
							<div className="space-y-6">
								<Card>
									<CardHeader className="border-b">
										<CardTitle className="flex items-center gap-2">
											<HugeiconsIcon
												icon={File01Icon}
												className="text-primary size-4"
												strokeWidth={2}
											/>
											Description
										</CardTitle>
									</CardHeader>
									<CardContent>
										<p className="text-foreground/85 text-sm leading-7 break-words whitespace-pre-wrap">
											{current.description}
										</p>
									</CardContent>
								</Card>

								<Card>
									<CardHeader className="border-b">
										<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
											<div>
												<CardTitle className="flex items-center gap-2">
													<HugeiconsIcon
														icon={Attachment01Icon}
														className="text-primary size-4"
														strokeWidth={2}
													/>
													Attachments
													<span className="text-muted-foreground ml-1 text-xs font-normal">
														({attachments.data?.attachments.length ?? 0})
													</span>
												</CardTitle>
												<CardDescription>
													Supporting files provided with this request.
												</CardDescription>
											</div>
											<label className="relative shrink-0">
												<Input
													type="file"
													multiple
													className="sr-only"
													disabled={uploadAttachments.isPending}
													onChange={handleAttachmentUpload}
												/>
												<span
													className={cn(
														buttonVariants({ variant: "outline", size: "sm" }),
														uploadAttachments.isPending && "pointer-events-none opacity-50"
													)}
												>
													<HugeiconsIcon
														icon={uploadAttachments.isPending ? Loading03Icon : Upload04Icon}
														className={
															uploadAttachments.isPending ? "size-4 animate-spin" : "size-4"
														}
														strokeWidth={2}
													/>
													{uploadAttachments.isPending ? "Uploading…" : "Add files"}
												</span>
											</label>
										</div>
									</CardHeader>
									<CardContent>
										{(attachments.data?.attachments.length ?? 0) > 0 ? (
											<div className="grid gap-3 sm:grid-cols-2">
												{attachments.data?.attachments.map(attachment => {
													const href = ticketAttachmentHref(current.id, attachment.id)
													return (
														<div
															key={attachment.id}
															className="flex min-w-0 items-center gap-3 rounded-xl border p-3"
														>
															<span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
																<HugeiconsIcon
																	icon={File01Icon}
																	className="size-4"
																	strokeWidth={2}
																/>
															</span>
															<span className="min-w-0 flex-1">
																<span className="block truncate text-sm font-medium">
																	{attachment.filename}
																</span>
																<span className="text-muted-foreground text-xs">
																	{formatTicketingFileSize(attachment.size)}
																</span>
															</span>
															<div className="flex shrink-0 gap-1">
																<a
																	href={href}
																	target="_blank"
																	rel="noreferrer"
																	aria-label={`View ${attachment.filename}`}
																	className={cn(
																		buttonVariants({ variant: "ghost", size: "icon-xs" })
																	)}
																>
																	<HugeiconsIcon
																		icon={ViewIcon}
																		className="size-3.5"
																		strokeWidth={2}
																	/>
																</a>
																<a
																	href={href}
																	download
																	aria-label={`Download ${attachment.filename}`}
																	className={cn(
																		buttonVariants({ variant: "ghost", size: "icon-xs" })
																	)}
																>
																	<HugeiconsIcon
																		icon={Download04Icon}
																		className="size-3.5"
																		strokeWidth={2}
																	/>
																</a>
															</div>
														</div>
													)
												})}
											</div>
										) : (
											<div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-10 text-center">
												<HugeiconsIcon
													icon={Attachment01Icon}
													className="text-muted-foreground/60 mb-3 size-7"
													strokeWidth={2}
												/>
												<p className="text-sm font-medium">No attachments</p>
												<p className="text-muted-foreground mt-1 text-xs">
													No supporting files were added to this ticket.
												</p>
											</div>
										)}
									</CardContent>
								</Card>

								<Card>
									<CardHeader className="border-b">
										<CardTitle className="flex items-center gap-2">
											<HugeiconsIcon
												icon={Message01FreeIcons}
												className="text-primary size-4"
												strokeWidth={2}
											/>
											Conversation
											<span className="text-muted-foreground ml-1 text-xs font-normal">
												({comments.data?.comments.length ?? 0})
											</span>
										</CardTitle>
										<CardDescription>
											Keep updates and decisions together with the ticket.
										</CardDescription>
									</CardHeader>
									<CardContent>
										<TicketingConversation
											ticketId={current.id}
											comments={comments.data?.comments ?? []}
											onRefresh={refresh}
										/>
									</CardContent>
								</Card>
							</div>

							<aside className="space-y-6">
								<Card>
									<CardHeader className="border-b">
										<CardTitle>Ticket details</CardTitle>
									</CardHeader>
									<CardContent>
										<dl className="divide-y">
											<DetailItem icon={FolderLibraryIcon} label="Project">
												{details.data.project.code} - {details.data.project.title}
											</DetailItem>
											<DetailItem icon={Tag01Icon} label="Category">
												{current.category}
											</DetailItem>
											<DetailItem icon={UserIcon} label="Requester">
												{details.data.requester?.name ??
													current.requesterName ??
													"Ticketing requester"}
											</DetailItem>
											<DetailItem icon={UserIcon} label="Assignee">
												{details.data.assignee?.name ??
													current.assigneeName ??
													(current.assigneeId ? "Assigned" : "Unassigned")}
											</DetailItem>
											<DetailItem icon={Building02Icon} label="Department">
												{current.department || "—"}
											</DetailItem>
											<DetailItem icon={Location01Icon} label="Location">
												{current.location || "—"}
											</DetailItem>
											<DetailItem icon={Calendar03Icon} label="Due date">
												{current.dueDate ? formatTicketingDate(current.dueDate) : "No due date"}
											</DetailItem>
										</dl>
									</CardContent>
								</Card>

								<Card>
									<CardHeader className="border-b">
										<CardTitle>Status history</CardTitle>
										<CardDescription>
											{details.data.history?.length ?? 0} recorded events
										</CardDescription>
									</CardHeader>
									<CardContent className="max-h-80 overflow-y-auto overscroll-contain pr-3">
										{(details.data.history?.length ?? 0) > 0 ? (
											<ol>
												{details.data.history?.map((entry, index, history) => (
													<li key={entry.id} className="relative flex gap-3 pb-5 last:pb-0">
														{index < history.length - 1 ? (
															<span className="bg-border absolute top-3 left-[5px] h-[calc(100%-0.25rem)] w-px" />
														) : null}
														<span className="border-primary bg-background relative mt-1.5 size-3 shrink-0 rounded-full border-2" />
														<div className="min-w-0">
															<p className="text-sm font-medium">
																{entry.fromStatus
																	? `${ticketingLabel(entry.fromStatus)} to ${ticketingLabel(entry.toStatus)}`
																	: `Created as ${ticketingLabel(entry.toStatus)}`}
															</p>
															<p className="text-muted-foreground mt-1 text-xs leading-5">
																{entry.changedByName ?? entry.changedBy ?? "System"} ·{" "}
																{formatTicketingDate(entry.createdAt, {
																	month: "short",
																	day: "numeric",
																	year: "numeric",
																	hour: "numeric",
																	minute: "2-digit",
																})}
															</p>
														</div>
													</li>
												))}
											</ol>
										) : (
											<p className="text-muted-foreground text-sm">No status changes recorded.</p>
										)}
									</CardContent>
								</Card>
							</aside>
						</div>
					</div>
				) : (
					<div className="flex min-h-96 flex-col">
						<div className="text-muted-foreground flex items-center gap-2 border-b px-5 py-3 text-sm">
							<HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin" strokeWidth={2} />
							Loading details
						</div>
						<DetailsSkeleton />
					</div>
				)}
			</DialogContent>
		</Dialog>
	)
}
