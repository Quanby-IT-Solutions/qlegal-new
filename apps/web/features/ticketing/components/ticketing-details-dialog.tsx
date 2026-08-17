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
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"
import {
	useTicketingAttachmentsQuery,
	useTicketingCommentsQuery,
	useTicketingTicketQuery,
	useUpdateTicketingTicketMutation,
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
	TICKETING_PRIORITY_OPTIONS,
	ticketingErrorMessage,
	ticketingLabel,
	type TicketingPriority,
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
		<div className="grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3 py-2.5">
			<dt className="col-span-2 grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3">
				<HugeiconsIcon
					icon={icon}
					className="text-muted-foreground mt-0.5 size-4 shrink-0"
					strokeWidth={2}
				/>
				<span className="text-muted-foreground text-xs">{label}</span>
			</dt>
			<dd className="col-start-2 mt-0.5 min-w-0 text-sm font-medium break-words">{children}</dd>
		</div>
	)
}

function DetailEditItem({
	icon,
	label,
	htmlFor,
	children,
}: {
	icon: typeof Tag01Icon
	label: string
	htmlFor: string
	children: React.ReactNode
}) {
	return (
		<div className="grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3 py-2.5">
			<dt className="col-span-2 grid grid-cols-[1rem_minmax(0,1fr)] items-center gap-x-3">
				<HugeiconsIcon
					icon={icon}
					className="text-muted-foreground size-4 shrink-0"
					strokeWidth={2}
				/>
				<Label htmlFor={htmlFor} className="text-muted-foreground text-xs">
					{label}
				</Label>
			</dt>
			<dd className="col-start-2 mt-1 min-w-0">{children}</dd>
		</div>
	)
}

interface TicketingDetailsEditValues {
	title: string
	description: string
	priority: TicketingPriority
	category: string
	department: string
	location: string
	dueDate: string
}

function ticketingDetailsEditValues(ticket: TicketingTicket | null): TicketingDetailsEditValues {
	return {
		title: ticket?.title ?? "",
		description: ticket?.description ?? "",
		priority: ticket?.priority ?? "normal",
		category: ticket?.category ?? "",
		department: ticket?.department ?? "",
		location: ticket?.location ?? "",
		dueDate: ticket?.dueDate?.slice(0, 10) ?? "",
	}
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
	initialEditing = false,
	onOpenChange,
	onSimpleEdit,
}: {
	ticket: TicketingTicket | null
	open: boolean
	initialEditing?: boolean
	onOpenChange: (open: boolean) => void
	onSimpleEdit: (ticket: TicketingTicket) => void
}) {
	const ticketId = ticket?.id ?? null
	const details = useTicketingTicketQuery(ticketId, open)
	const comments = useTicketingCommentsQuery(ticketId, open)
	const attachments = useTicketingAttachmentsQuery(ticketId, open)
	const updateTicket = useUpdateTicketingTicketMutation()
	const uploadAttachments = useUploadTicketingAttachmentsMutation()
	const editResolutionId = React.useRef(0)
	const [isEditing, setIsEditing] = React.useState(initialEditing)
	const [isResolvingEdit, setIsResolvingEdit] = React.useState(false)
	const [editError, setEditError] = React.useState<string | null>(null)
	const [editValues, setEditValues] = React.useState(() => ticketingDetailsEditValues(ticket))
	const current = details.data?.ticket ?? ticket
	const isBusy = updateTicket.isPending || uploadAttachments.isPending
	const attachmentActionsDisabled = isBusy || isResolvingEdit
	const editFormId = `ticketing-details-edit-${ticketId ?? "ticket"}`

	async function refresh() {
		await Promise.all([details.refetch(), comments.refetch(), attachments.refetch()])
	}

	async function handleStartEditing() {
		if (!current || isResolvingEdit || isBusy) return
		const requestId = ++editResolutionId.current
		setIsResolvingEdit(true)
		setEditError(null)

		try {
			const [latestComments, latestDetails] = await Promise.all([
				comments.refetch(),
				details.refetch(),
			])
			if (requestId !== editResolutionId.current) return
			if (latestComments.error) throw latestComments.error
			if (latestDetails.error) throw latestDetails.error
			if (!latestComments.data) throw new Error("The latest comments could not be loaded.")
			if (!latestDetails.data) throw new Error("The latest ticket could not be loaded.")
			const latestTicket = latestDetails.data.ticket

			if (latestComments.data.comments.length === 0) {
				editResolutionId.current += 1
				onSimpleEdit(latestTicket)
				return
			}

			setEditValues(ticketingDetailsEditValues(latestTicket))
			setIsEditing(true)
		} catch (error) {
			if (requestId !== editResolutionId.current) return
			toast.error(ticketingErrorMessage(error, "The latest ticket data could not be loaded."))
		} finally {
			if (requestId === editResolutionId.current) setIsResolvingEdit(false)
		}
	}

	function handleCancelEditing() {
		setEditValues(ticketingDetailsEditValues(current))
		setEditError(null)
		setIsEditing(false)
	}

	async function handleSaveEditing() {
		if (!current || isBusy) return

		const title = editValues.title.trim()
		const description = editValues.description.trim()
		const category = editValues.category.trim()
		const department = editValues.department.trim()
		const location = editValues.location.trim()

		if (title.length < 3 || title.length > 160) {
			setEditError("Title must contain 3 to 160 characters.")
			return
		}
		if (!description || description.length > 5000) {
			setEditError("Description is required and must not exceed 5,000 characters.")
			return
		}
		if (category.length < 2 || category.length > 80) {
			setEditError("Category must contain 2 to 80 characters.")
			return
		}

		setEditError(null)
		try {
			const result = await updateTicket.mutateAsync({
				ticketId: current.id,
				title,
				description,
				priority: editValues.priority,
				category,
				department,
				location,
				dueDate: editValues.dueDate,
			})
			setEditValues(ticketingDetailsEditValues(result.ticket))
			setIsEditing(false)
			toast.success(`Ticket #${current.ticketNumber} updated`)
		} catch (error) {
			setEditError(ticketingErrorMessage(error, "The ticket could not be updated."))
		}
	}

	async function handleAttachmentUpload(event: React.ChangeEvent<HTMLInputElement>) {
		if (!current || attachmentActionsDisabled) return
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
		<Dialog
			open={open}
			onOpenChange={nextOpen => {
				if (isBusy) return
				if (!nextOpen) editResolutionId.current += 1
				onOpenChange(nextOpen)
			}}
		>
			<DialogContent
				showCloseButton={!isBusy}
				className="flex max-h-[calc(100svh-1rem)] max-w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-h-[calc(100svh-2rem)] sm:max-w-6xl"
			>
				{isEditing ? (
					<form
						id={editFormId}
						onSubmit={event => {
							event.preventDefault()
							void handleSaveEditing()
						}}
					/>
				) : null}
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
								<DialogTitle
									className={cn("max-w-3xl text-lg break-words sm:text-xl", isEditing && "sr-only")}
								>
									{isEditing ? `Edit ticket #${current.ticketNumber}` : current.title}
								</DialogTitle>
								{isEditing ? (
									<>
										<Label htmlFor="ticketing-details-title" className="sr-only">
											Title
										</Label>
										<Input
											autoFocus
											id="ticketing-details-title"
											form={editFormId}
											value={editValues.title}
											minLength={3}
											maxLength={160}
											disabled={isBusy}
											className="max-w-3xl text-base font-semibold"
											required
											onChange={event =>
												setEditValues(values => ({ ...values, title: event.target.value }))
											}
										/>
									</>
								) : null}
								<DialogDescription>
									Requested by{" "}
									{details.data?.requester?.name ?? current.requesterName ?? "Ticketing requester"}
								</DialogDescription>
							</div>
							<div className="flex shrink-0 flex-wrap items-center gap-2">
								<TicketingStatusBadge status={current.status} />
								{isEditing ? (
									<>
										<Label htmlFor="ticketing-details-priority" className="sr-only">
											Priority
										</Label>
										<Select
											value={editValues.priority}
											disabled={isBusy}
											onValueChange={value =>
												value &&
												setEditValues(values => ({
													...values,
													priority: value as TicketingPriority,
												}))
											}
										>
											<SelectTrigger id="ticketing-details-priority" className="w-32">
												{ticketingLabel(editValues.priority)}
											</SelectTrigger>
											<SelectContent side="bottom" align="end" alignItemWithTrigger={false}>
												{TICKETING_PRIORITY_OPTIONS.map(option => (
													<SelectItem key={option.value} value={option.value}>
														{option.label}
													</SelectItem>
												))}
											</SelectContent>
										</Select>
									</>
								) : (
									<>
										<TicketingPriorityBadge priority={current.priority} />
										<Button
											type="button"
											variant="outline"
											disabled={isResolvingEdit || isBusy}
											onClick={() => void handleStartEditing()}
										>
											<HugeiconsIcon
												icon={isResolvingEdit ? Loading03Icon : Edit02Icon}
												className={isResolvingEdit ? "size-4 animate-spin" : "size-4"}
												strokeWidth={2}
											/>
											{isResolvingEdit ? "Checking…" : "Edit"}
										</Button>
									</>
								)}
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
					<div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
						{editError ? (
							<div
								className="border-destructive/30 bg-destructive/5 text-destructive mb-5 rounded-lg border px-3 py-2 text-sm"
								role="alert"
							>
								{editError}
							</div>
						) : null}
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
										{isEditing ? (
											<>
												<Label htmlFor="ticketing-details-description" className="sr-only">
													Description
												</Label>
												<Textarea
													id="ticketing-details-description"
													form={editFormId}
													value={editValues.description}
													maxLength={5000}
													disabled={isBusy}
													className="min-h-36 resize-y"
													required
													onChange={event =>
														setEditValues(values => ({
															...values,
															description: event.target.value,
														}))
													}
												/>
											</>
										) : (
											<p className="text-foreground/85 text-sm leading-7 break-words whitespace-pre-wrap">
												{current.description}
											</p>
										)}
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
													disabled={attachmentActionsDisabled}
													onChange={handleAttachmentUpload}
												/>
												<span
													className={cn(
														buttonVariants({ variant: "outline", size: "sm" }),
														attachmentActionsDisabled && "pointer-events-none opacity-50"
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
											{isEditing ? (
												<DetailEditItem
													icon={Tag01Icon}
													label="Category"
													htmlFor="ticketing-details-category"
												>
													<Input
														id="ticketing-details-category"
														form={editFormId}
														value={editValues.category}
														minLength={2}
														maxLength={80}
														disabled={isBusy}
														required
														onChange={event =>
															setEditValues(values => ({
																...values,
																category: event.target.value,
															}))
														}
													/>
												</DetailEditItem>
											) : (
												<DetailItem icon={Tag01Icon} label="Category">
													{current.category}
												</DetailItem>
											)}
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
											{isEditing ? (
												<DetailEditItem
													icon={Building02Icon}
													label="Department"
													htmlFor="ticketing-details-department"
												>
													<Input
														id="ticketing-details-department"
														form={editFormId}
														value={editValues.department}
														maxLength={80}
														disabled={isBusy}
														placeholder="Optional"
														onChange={event =>
															setEditValues(values => ({
																...values,
																department: event.target.value,
															}))
														}
													/>
												</DetailEditItem>
											) : (
												<DetailItem icon={Building02Icon} label="Department">
													{current.department || "—"}
												</DetailItem>
											)}
											{isEditing ? (
												<DetailEditItem
													icon={Location01Icon}
													label="Location"
													htmlFor="ticketing-details-location"
												>
													<Input
														id="ticketing-details-location"
														form={editFormId}
														value={editValues.location}
														maxLength={120}
														disabled={isBusy}
														placeholder="Optional"
														onChange={event =>
															setEditValues(values => ({
																...values,
																location: event.target.value,
															}))
														}
													/>
												</DetailEditItem>
											) : (
												<DetailItem icon={Location01Icon} label="Location">
													{current.location || "—"}
												</DetailItem>
											)}
											{isEditing ? (
												<DetailEditItem
													icon={Calendar03Icon}
													label="Due date"
													htmlFor="ticketing-details-due-date"
												>
													<Input
														id="ticketing-details-due-date"
														form={editFormId}
														type="date"
														value={editValues.dueDate}
														disabled={isBusy}
														onChange={event =>
															setEditValues(values => ({
																...values,
																dueDate: event.target.value,
															}))
														}
													/>
												</DetailEditItem>
											) : (
												<DetailItem icon={Calendar03Icon} label="Due date">
													{current.dueDate ? formatTicketingDate(current.dueDate) : "No due date"}
												</DetailItem>
											)}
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

				{isEditing && details.data && current ? (
					<DialogFooter className="mx-0 mb-0 shrink-0 rounded-none border-t px-4 py-4 sm:px-6">
						<p className="text-muted-foreground mr-auto hidden text-xs sm:block">
							Attachments and the conversation remain available while you edit.
						</p>
						<Button type="button" variant="outline" disabled={isBusy} onClick={handleCancelEditing}>
							Cancel
						</Button>
						<Button type="submit" form={editFormId} disabled={isBusy}>
							<HugeiconsIcon
								icon={isBusy ? Loading03Icon : Edit02Icon}
								className={isBusy ? "size-4 animate-spin" : "size-4"}
								strokeWidth={2}
							/>
							{isBusy ? "Saving…" : "Save changes"}
						</Button>
					</DialogFooter>
				) : null}
			</DialogContent>
		</Dialog>
	)
}
