"use client"

import * as React from "react"
import { Add01Icon, File01Icon, Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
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
import {
	useCreateTicketingTicketMutation,
	useUpdateTicketingTicketMutation,
	useUploadTicketingAttachmentsMutation,
} from "@/features/ticketing/api/ticketing.hooks"
import {
	formatTicketingFileSize,
	TICKETING_PRIORITY_OPTIONS,
	TICKETING_PROJECT,
	ticketingErrorMessage,
	type TicketingPriority,
	type TicketingTicket,
} from "@/features/ticketing/lib/ticketing"

function optionalValue(formData: FormData, name: string) {
	const value = String(formData.get(name) ?? "").trim()
	return value || undefined
}

export function TicketingTicketDialog({
	open,
	onOpenChange,
	ticket,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	ticket?: TicketingTicket | null
}) {
	const createTicket = useCreateTicketingTicketMutation()
	const updateTicket = useUpdateTicketingTicketMutation()
	const uploadAttachments = useUploadTicketingAttachmentsMutation()
	const [priority, setPriority] = React.useState<TicketingPriority>(ticket?.priority ?? "normal")
	const [files, setFiles] = React.useState<File[]>([])
	const [formError, setFormError] = React.useState<string | null>(null)
	const isEditing = Boolean(ticket)
	const isPending = createTicket.isPending || updateTicket.isPending || uploadAttachments.isPending

	React.useEffect(() => {
		if (!open) return
		setPriority(ticket?.priority ?? "normal")
		setFiles([])
		setFormError(null)
	}, [open, ticket])

	async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault()
		if (isPending) return

		const formData = new FormData(event.currentTarget)
		const title = String(formData.get("title") ?? "").trim()
		const description = String(formData.get("description") ?? "").trim()
		const category = String(formData.get("category") ?? "").trim()
		const department = optionalValue(formData, "department")
		const location = optionalValue(formData, "location")
		const dueDate = optionalValue(formData, "dueDate")

		if (title.length < 3 || title.length > 160) {
			setFormError("Title must contain 3 to 160 characters.")
			return
		}
		if (!description || description.length > 5000) {
			setFormError("Description is required and must not exceed 5,000 characters.")
			return
		}
		if (category.length < 2 || category.length > 80) {
			setFormError("Category must contain 2 to 80 characters.")
			return
		}
		if (files.some(file => file.size <= 0)) {
			setFormError("Attachments must contain a non-empty file.")
			return
		}

		setFormError(null)
		try {
			if (ticket) {
				await updateTicket.mutateAsync({
					ticketId: ticket.id,
					title,
					description,
					priority,
					category,
					department: department ?? "",
					location: location ?? "",
					dueDate: dueDate ?? "",
				})
				const attachmentResult =
					files.length > 0
						? await uploadAttachments.mutateAsync({
								ticketId: ticket.id,
								attachments: files,
							})
						: { attachmentFailures: [] }

				if (attachmentResult.attachmentFailures.length > 0) {
					const firstFailure = attachmentResult.attachmentFailures[0]
					toast.warning(
						`Ticket #${ticket.ticketNumber} updated, but ${attachmentResult.attachmentFailures.length} ${attachmentResult.attachmentFailures.length === 1 ? "attachment" : "attachments"} failed to upload.${firstFailure ? ` ${firstFailure.message}` : ""}`
					)
				} else if (files.length > 0) {
					toast.success(
						`Ticket #${ticket.ticketNumber} updated and ${files.length} ${files.length === 1 ? "attachment" : "attachments"} uploaded`
					)
				} else {
					toast.success(`Ticket #${ticket.ticketNumber} updated`)
				}
			} else {
				const result = await createTicket.mutateAsync({
					title,
					description,
					priority,
					category,
					...(department ? { department } : {}),
					...(location ? { location } : {}),
					...(dueDate ? { dueDate } : {}),
					attachments: files,
				})
				if (result.attachmentFailures.length > 0) {
					const firstFailure = result.attachmentFailures[0]
					toast.warning(
						`Ticket #${result.ticket.ticketNumber} created, but ${result.attachmentFailures.length} ${result.attachmentFailures.length === 1 ? "attachment" : "attachments"} failed to upload.${firstFailure ? ` ${firstFailure.message}` : ""}`
					)
				} else {
					toast.success(`Ticket #${result.ticket.ticketNumber} created`)
				}
			}
			onOpenChange(false)
		} catch (error) {
			setFormError(
				ticketingErrorMessage(
					error,
					isEditing ? "The ticket could not be updated." : "The ticket could not be created."
				)
			)
		}
	}

	return (
		<Dialog open={open} onOpenChange={nextOpen => !isPending && onOpenChange(nextOpen)}>
			<DialogContent
				showCloseButton={!isPending}
				className="flex max-h-[calc(100svh-1rem)] max-w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-h-[calc(100svh-2rem)] sm:max-w-3xl"
			>
				<DialogHeader className="shrink-0 border-b px-5 py-5 pr-12 sm:px-6">
					<DialogTitle className="text-lg">
						{ticket
							? `Edit ticket #${ticket.ticketNumber}`
							: `Create a ${TICKETING_PROJECT.code} ticket`}
					</DialogTitle>
					<DialogDescription>
						{ticket
							? "Update the request details below."
							: `This request will be filed under ${TICKETING_PROJECT.title}.`}
					</DialogDescription>
				</DialogHeader>

				<form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
					<div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
						{formError ? (
							<div
								className="border-destructive/30 bg-destructive/5 text-destructive rounded-lg border px-3 py-2 text-sm"
								role="alert"
							>
								{formError}
							</div>
						) : null}

						<div className="space-y-2">
							<Label htmlFor="ticketing-title">
								Title <span className="text-destructive">*</span>
							</Label>
							<Input
								autoFocus
								id="ticketing-title"
								name="title"
								minLength={3}
								maxLength={160}
								defaultValue={ticket?.title}
								placeholder="Briefly summarize the issue"
								disabled={isPending}
								required
							/>
						</div>

						<div className="space-y-2">
							<Label htmlFor="ticketing-description">
								Description <span className="text-destructive">*</span>
							</Label>
							<Textarea
								id="ticketing-description"
								name="description"
								className="min-h-32 resize-y"
								maxLength={5000}
								defaultValue={ticket?.description}
								placeholder="What happened, what did you expect, and what have you already tried?"
								disabled={isPending}
								required
							/>
							<p className="text-muted-foreground text-xs">
								Include enough detail for the support team to reproduce the issue.
							</p>
						</div>

						<div className="grid gap-4 sm:grid-cols-2">
							<div className="space-y-2">
								<Label>Project</Label>
								<div className="bg-muted/40 flex h-8 items-center justify-between gap-3 rounded-lg border px-2.5 text-sm">
									<span className="truncate font-medium">{TICKETING_PROJECT.title}</span>
									<span className="text-muted-foreground shrink-0 font-mono text-xs">
										{TICKETING_PROJECT.code}
									</span>
								</div>
							</div>
							<div className="space-y-2">
								<Label htmlFor="ticketing-priority">Priority</Label>
								<Select
									value={priority}
									disabled={isPending}
									onValueChange={value => value && setPriority(value as TicketingPriority)}
								>
									<SelectTrigger id="ticketing-priority" className="w-full">
										{priority.charAt(0).toUpperCase() + priority.slice(1)}
									</SelectTrigger>
									<SelectContent side="bottom" align="start" alignItemWithTrigger={false}>
										{TICKETING_PRIORITY_OPTIONS.map(option => (
											<SelectItem key={option.value} value={option.value}>
												{option.label}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
						</div>

						<div className="grid gap-4 sm:grid-cols-2">
							<div className="space-y-2">
								<Label htmlFor="ticketing-category">
									Category <span className="text-destructive">*</span>
								</Label>
								<Input
									id="ticketing-category"
									name="category"
									minLength={2}
									maxLength={80}
									defaultValue={ticket?.category}
									placeholder="Software, access, hardware…"
									disabled={isPending}
									required
								/>
							</div>
							<div className="space-y-2">
								<Label htmlFor="ticketing-due-date">Due date</Label>
								<Input
									id="ticketing-due-date"
									name="dueDate"
									type="date"
									defaultValue={ticket?.dueDate?.slice(0, 10)}
									disabled={isPending}
								/>
							</div>
						</div>

						<div className="grid gap-4 sm:grid-cols-2">
							<div className="space-y-2">
								<Label htmlFor="ticketing-department">Department</Label>
								<Input
									id="ticketing-department"
									name="department"
									maxLength={80}
									defaultValue={ticket?.department ?? ""}
									placeholder="Optional"
									disabled={isPending}
								/>
							</div>
							<div className="space-y-2">
								<Label htmlFor="ticketing-location">Location</Label>
								<Input
									id="ticketing-location"
									name="location"
									maxLength={120}
									defaultValue={ticket?.location ?? ""}
									placeholder="Optional"
									disabled={isPending}
								/>
							</div>
						</div>

						<div className="space-y-2">
							<Label htmlFor="ticketing-attachments" className="gap-2">
								<HugeiconsIcon icon={File01Icon} className="size-4" strokeWidth={2} />
								{ticket ? "Add attachments" : "Attachments"}
							</Label>
							<Input
								id="ticketing-attachments"
								type="file"
								multiple
								className="h-auto min-h-8 py-1"
								disabled={isPending}
								onChange={event => setFiles(Array.from(event.target.files ?? []))}
							/>
							<p className="text-muted-foreground text-xs">
								{ticket
									? "Optional. Selected files will be added; existing attachments remain unchanged."
									: "Optional. Files are validated by the Ticketing service."}
							</p>
							{files.length > 0 ? (
								<ul className="space-y-1 rounded-lg border p-2 text-xs">
									{files.map(file => (
										<li
											key={`${file.name}-${file.lastModified}`}
											className="flex min-w-0 justify-between gap-3"
										>
											<span className="truncate">{file.name}</span>
											<span className="text-muted-foreground shrink-0">
												{formatTicketingFileSize(file.size)}
											</span>
										</li>
									))}
								</ul>
							) : null}
						</div>
					</div>

					<DialogFooter className="mx-0 mb-0 shrink-0 rounded-b-xl px-5 py-4 sm:px-6">
						<Button
							type="button"
							variant="outline"
							disabled={isPending}
							onClick={() => onOpenChange(false)}
						>
							Cancel
						</Button>
						<Button type="submit" disabled={isPending}>
							<HugeiconsIcon
								icon={isPending ? Loading03Icon : Add01Icon}
								className={isPending ? "size-4 animate-spin" : "size-4"}
								strokeWidth={2}
							/>
							{isPending ? "Saving…" : ticket ? "Save changes" : "Create ticket"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
