"use client"

import * as React from "react"
import { toast } from "sonner"

import type { CreateMyTicketInput, Ticket, TicketCategory } from "@repo/contracts"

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
import { NativeSelect, NativeSelectOption } from "@/core/components/ui/native-select"
import { Textarea } from "@/core/components/ui/textarea"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useSubmitMyTicketMutation } from "@/features/tickets/api/tickets.hooks"

type TicketPriority = Ticket["priority"]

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
	const profileQ = useAuthProfileMeQuery()
	const submitTicket = useSubmitMyTicketMutation()
	const profileName = profileQ.data?.name?.trim() ?? ""
	const profileEmail = profileQ.data?.email?.trim() ?? ""
	const canSubmit = Boolean(profileName && profileEmail) && !submitTicket.isPending

	return (
		<Dialog
			open={open}
			onOpenChange={nextOpen => {
				onOpenChange(nextOpen)
				if (!nextOpen) setErrorMessage(null)
			}}
		>
			<DialogTrigger render={children} />
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Submit ticket</DialogTitle>
					<DialogDescription>
						Send your concern to QLegal support. Your name and email come from your account.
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
							priority: String(formData.get("priority") ?? "medium") as TicketPriority,
							concern: String(formData.get("concern") ?? "").trim(),
							category: String(formData.get("category") ?? "other") as TicketCategory,
						}

						try {
							const ticket = await submitTicket.mutateAsync(payload)
							formRef.current?.reset()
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
							<FieldLabel htmlFor="ticket-category">Category</FieldLabel>
							<NativeSelect
								id="ticket-category"
								name="category"
								className="w-full"
								defaultValue="other"
								required
							>
								<NativeSelectOption value="auth">Authentication</NativeSelectOption>
								<NativeSelectOption value="appointment">Appointment</NativeSelectOption>
								<NativeSelectOption value="document">Document</NativeSelectOption>
								<NativeSelectOption value="payment">Payment</NativeSelectOption>
								<NativeSelectOption value="kyc">KYC</NativeSelectOption>
								<NativeSelectOption value="technical">Technical</NativeSelectOption>
								<NativeSelectOption value="account">Account</NativeSelectOption>
								<NativeSelectOption value="messaging">Messaging</NativeSelectOption>
								<NativeSelectOption value="legal">Legal</NativeSelectOption>
								<NativeSelectOption value="other">Other</NativeSelectOption>
							</NativeSelect>
						</Field>
						<Field>
							<FieldLabel htmlFor="ticket-subject">Subject</FieldLabel>
							<Input id="ticket-subject" name="subject" required maxLength={255} />
						</Field>
						<Field>
							<FieldLabel htmlFor="ticket-priority">Priority</FieldLabel>
							<NativeSelect
								id="ticket-priority"
								name="priority"
								className="w-full"
								defaultValue="medium"
							>
								<NativeSelectOption value="low">Low</NativeSelectOption>
								<NativeSelectOption value="medium">Medium</NativeSelectOption>
								<NativeSelectOption value="high">High</NativeSelectOption>
								<NativeSelectOption value="urgent">Urgent</NativeSelectOption>
							</NativeSelect>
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
