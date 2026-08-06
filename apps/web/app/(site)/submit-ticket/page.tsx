"use client"

import { useState } from "react"
import { useMutation } from "@tanstack/react-query"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/core/components/ui/field"
import { Input } from "@/core/components/ui/input"
import { Textarea } from "@/core/components/ui/textarea"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { orpcClient } from "@/services/orpc/client"

type FormState = "idle" | "submitting" | "success" | "error"
type TicketPriority = "low" | "medium" | "high" | "urgent"

interface SubmitTicketInput {
	name: string
	email: string
	subject: string
	priority: TicketPriority
	concern: string
}

interface TicketApiClient {
	ticket: {
		submit: (input: SubmitTicketInput) => Promise<unknown>
	}
}

function resolveErrorMessage(error: unknown): string {
	if (error instanceof Error && error.message.trim()) {
		return error.message
	}

	if (error && typeof error === "object") {
		const err = error as { message?: unknown; data?: { message?: unknown } }
		if (typeof err.data?.message === "string" && err.data.message.trim()) {
			return err.data.message
		}
		if (typeof err.message === "string" && err.message.trim()) {
			return err.message
		}
	}

	return "Something went wrong. Please try again."
}

export default function SubmitTicketPage() {
	return (
		<section className="mx-auto flex w-full max-w-2xl flex-col gap-6">
			<Card>
				<CardHeader>
					<CardTitle>Submit a support ticket</CardTitle>
					<CardDescription>
						Send your concern directly to our support queue. This form submits through the QLegal
						tickets API.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<SubmitTicketForm />
				</CardContent>
			</Card>
		</section>
	)
}

function SubmitTicketForm() {
	const [state, setState] = useState<FormState>("idle")
	const [errorMessage, setErrorMessage] = useState<string | null>(null)
	const profileQ = useAuthProfileMeQuery()
	const profileName = profileQ.data?.name?.trim() ?? ""
	const profileEmail = profileQ.data?.email?.trim() ?? ""
	const canSubmit = Boolean(profileName && profileEmail)

	const submitTicketMutation = useMutation({
		mutationFn: async (input: SubmitTicketInput) =>
			(orpcClient as unknown as TicketApiClient).ticket.submit(input),
	})

	return (
		<form
			onSubmit={async event => {
				event.preventDefault()
				const form = event.currentTarget
				setErrorMessage(null)

				if (!canSubmit) {
					setState("error")
					setErrorMessage("We could not load your account name/email. Please refresh and try again.")
					return
				}

				const formData = new FormData(form)
				const payload: SubmitTicketInput = {
					name: profileName,
					email: profileEmail,
					subject: String(formData.get("subject") ?? "").trim(),
					priority: (String(formData.get("priority") ?? "medium") as TicketPriority) ?? "medium",
					concern: String(formData.get("concern") ?? "").trim(),
				}

				setState("submitting")
				try {
					await submitTicketMutation.mutateAsync(payload)
					setState("success")
					form.reset()
				} catch (error) {
					setState("error")
					setErrorMessage(resolveErrorMessage(error))
				}
			}}
			className="space-y-4"
		>
			<FieldGroup>
				<Field>
					<FieldLabel htmlFor="name">Name</FieldLabel>
					<Input
						id="name"
						name="name"
						value={profileName}
						readOnly
						placeholder={profileQ.isPending ? "Loading your name..." : ""}
						autoComplete="name"
					/>
				</Field>
				<Field>
					<FieldLabel htmlFor="email">Email</FieldLabel>
					<Input
						id="email"
						name="email"
						type="email"
						value={profileEmail}
						readOnly
						placeholder={profileQ.isPending ? "Loading your email..." : ""}
						autoComplete="email"
					/>
				</Field>
				<Field>
					<FieldLabel htmlFor="subject">Subject</FieldLabel>
					<Input id="subject" name="subject" placeholder="How can we help?" required />
				</Field>
				<Field>
					<FieldLabel htmlFor="priority">Priority</FieldLabel>
					<select
						id="priority"
						name="priority"
						className="border-input focus-visible:ring-ring ring-offset-background placeholder:text-muted-foreground inline-flex h-10 w-full rounded-md border bg-transparent px-3 py-2 text-sm transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
						defaultValue="medium"
					>
						<option value="low">Low</option>
						<option value="medium">Medium</option>
						<option value="high">High</option>
						<option value="urgent">Urgent</option>
					</select>
				</Field>
				<Field>
					<FieldLabel htmlFor="concern">Concern</FieldLabel>
					<Textarea
						id="concern"
						name="concern"
						rows={5}
						placeholder="Describe what is happening…"
						required
					/>
				</Field>
				<FieldDescription className="text-muted-foreground text-xs">
					Tickets are queued through the backend support module and reviewed by the operations team.
					Name and email are auto-filled from your account.
				</FieldDescription>
				<Button
					type="submit"
					disabled={state === "submitting" || profileQ.isPending || !canSubmit}
					className="w-full"
				>
					{state === "submitting" ? "Submitting..." : "Submit Ticket"}
				</Button>
				{!profileQ.isPending && !canSubmit && (
					<p role="status" className="text-destructive text-sm">
						We could not load your account name/email. Refresh the page and try again.
					</p>
				)}
				{state === "success" && (
					<p role="status" className="text-sm text-emerald-600">
						Ticket submitted. Our support team will review it shortly.
					</p>
				)}
				{errorMessage && (
					<p role="status" className="text-destructive text-sm">
						{errorMessage}
					</p>
				)}
			</FieldGroup>
		</form>
	)
}
