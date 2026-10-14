"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	TicketCategoryMetadata,
	type CreateMyTicketInput,
	type Ticket,
	type TicketCategory,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { RadioDropdown } from "@/core/components/radio-dropdown"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/core/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/core/components/ui/field"
import { Input } from "@/core/components/ui/input"
import { Textarea } from "@/core/components/ui/textarea"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useSubmitMyTicketMutation } from "@/features/tickets/api/tickets.hooks"

type TicketPriority = Ticket["priority"]

const CATEGORY_OPTIONS = (Object.keys(TicketCategoryMetadata) as TicketCategory[]).map(
	category => ({
		value: category,
		label: TicketCategoryMetadata[category].label,
	})
)

const PRIORITY_OPTIONS: { value: TicketPriority; label: string }[] = [
	{ value: "low", label: "Low" },
	{ value: "medium", label: "Medium" },
	{ value: "high", label: "High" },
	{ value: "urgent", label: "Urgent" },
]

interface SubmitTicketDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	children: React.ReactElement
	onSubmitted?: (ticket: Ticket) => void
}

function resolveErrorMessage(error: unknown): string {
	if (error instanceof Error && error.message.trim()) {
		return error.message
	}

	if (error && typeof error === "object") {
		const maybeError = error as { data?: { message?: unknown }; message?: unknown }
		if (typeof maybeError.data?.message === "string" && maybeError.data.message.trim()) {
			return maybeError.data.message
		}
		if (typeof maybeError.message === "string" && maybeError.message.trim()) {
			return maybeError.message
		}
	}

	return "Could not submit ticket. Please try again."
}

export function SubmitTicketDialog({
	open,
	onOpenChange,
	children,
	onSubmitted,
}: SubmitTicketDialogProps) {
	const formRef = React.useRef<HTMLFormElement | null>(null)
	const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
	const [category, setCategory] = React.useState<TicketCategory>("other")
	const [priority, setPriority] = React.useState<TicketPriority>("medium")
	const profileQ = useAuthProfileMeQuery()
	const submitTicket = useSubmitMyTicketMutation()
	const profileName = profileQ.data?.name?.trim() ?? ""
	const profileEmail = profileQ.data?.email?.trim() ?? ""
	const canSubmit = Boolean(profileName && profileEmail) && !submitTicket.isPending

	function resetFormFields() {
		formRef.current?.reset()
		setCategory("other")
		setPriority("medium")
		setErrorMessage(null)
	}

	return (
		<Dialog
			open={open}
			onOpenChange={nextOpen => {
				onOpenChange(nextOpen)
				if (!nextOpen) resetFormFields()
			}}
		>
			<DialogTrigger render={children} />
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Submit ticket</DialogTitle>
					<DialogDescription>
						Send your concern to {brand.shortName} support. Your name and email come from your
						account.
					</DialogDescription>
				</DialogHeader>
				<form
					ref={formRef}
					className="space-y-4"
					onSubmit={async event => {
						event.preventDefault()
						setErrorMessage(null)

						if (!profileName || !profileEmail) {
							setErrorMessage("Your account name and email are required.")
							return
						}

						const formData = new FormData(event.currentTarget)
						const payload: CreateMyTicketInput = {
							name: profileName,
							email: profileEmail,
							subject: String(formData.get("subject") ?? "").trim(),
							priority,
							concern: String(formData.get("concern") ?? "").trim(),
							category,
						}

						try {
							const ticket = await submitTicket.mutateAsync(payload)
							resetFormFields()
							onOpenChange(false)
							onSubmitted?.(ticket)
							toast.success("Ticket submitted.")
						} catch (error) {
							setErrorMessage(resolveErrorMessage(error))
						}
					}}
				>
					<FieldGroup>
						<div className="grid gap-4 sm:grid-cols-2">
							<Field>
								<FieldLabel htmlFor="ticket-name">Name</FieldLabel>
								<Input
									id="ticket-name"
									name="name"
									value={profileName}
									readOnly
									placeholder={profileQ.isPending ? "Loading..." : ""}
									autoComplete="name"
								/>
							</Field>
							<Field>
								<FieldLabel htmlFor="ticket-email">Email</FieldLabel>
								<Input
									id="ticket-email"
									name="email"
									type="email"
									value={profileEmail}
									readOnly
									placeholder={profileQ.isPending ? "Loading..." : ""}
									autoComplete="email"
								/>
							</Field>
						</div>
						<Field>
							<FieldLabel>Category</FieldLabel>
							<RadioDropdown
								value={category}
								onValueChange={value => setCategory(value as TicketCategory)}
								aria-label="Category"
								menuLabel="Select category"
								triggerLabel={TicketCategoryMetadata[category].label}
								triggerClassName="w-full"
								options={CATEGORY_OPTIONS}
							/>
						</Field>
						<Field>
							<FieldLabel htmlFor="ticket-subject">Subject</FieldLabel>
							<Input id="ticket-subject" name="subject" required maxLength={255} />
						</Field>
						<Field>
							<FieldLabel>Priority</FieldLabel>
							<RadioDropdown
								value={priority}
								onValueChange={value => setPriority(value as TicketPriority)}
								aria-label="Priority"
								menuLabel="Select priority"
								triggerLabel={priority.replace(/^\w/, char => char.toUpperCase())}
								triggerClassName="w-full"
								options={PRIORITY_OPTIONS}
							/>
						</Field>
						<Field>
							<FieldLabel htmlFor="ticket-concern">Concern</FieldLabel>
							<Textarea id="ticket-concern" name="concern" rows={6} required maxLength={5000} />
						</Field>
						{!profileQ.isPending && (!profileName || !profileEmail) ? (
							<p className="text-destructive text-sm" role="alert">
								Your account name and email are required.
							</p>
						) : null}
						{errorMessage ? (
							<p className="text-destructive text-sm" role="alert">
								{errorMessage}
							</p>
						) : null}
						<Button type="submit" disabled={!canSubmit}>
							{submitTicket.isPending ? "Submitting..." : "Submit ticket"}
						</Button>
					</FieldGroup>
				</form>
			</DialogContent>
		</Dialog>
	)
}
