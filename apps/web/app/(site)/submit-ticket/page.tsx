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
	const submitTicketMutation = useMutation({
		mutationFn: async (input: SubmitTicketInput) =>
			(orpcClient as unknown as TicketApiClient).ticket.submit(input),
	})

	return (
		<form
			onSubmit={async event => {
				event.preventDefault()
				const formData = new FormData(event.currentTarget)
				const payload: SubmitTicketInput = {
					name: String(formData.get("name") ?? "").trim(),
					email: String(formData.get("email") ?? "").trim(),
					subject: String(formData.get("subject") ?? "").trim(),
					priority: (String(formData.get("priority") ?? "medium") as TicketPriority) ?? "medium",
					concern: String(formData.get("concern") ?? "").trim(),
				}

				setState("submitting")
				try {
					await submitTicketMutation.mutateAsync(payload)
					setState("success")
					event.currentTarget.reset()
				} catch {
					setState("error")
				}
			}}
			className="space-y-4"
		>
			<FieldGroup>
				<Field>
					<FieldLabel htmlFor="name">Name</FieldLabel>
					<Input id="name" name="name" placeholder="Jane Doe" required />
				</Field>
				<Field>
					<FieldLabel htmlFor="email">Email</FieldLabel>
					<Input id="email" name="email" type="email" placeholder="you@example.com" required />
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
				</FieldDescription>
				<Button type="submit" disabled={state === "submitting"} className="w-full">
					{state === "submitting" ? "Submitting..." : "Submit Ticket"}
				</Button>
				{state === "success" && (
					<p role="status" className="text-sm text-emerald-600">
						Ticket submitted. Our support team will review it shortly.
					</p>
				)}
				{state === "error" && (
					<p role="status" className="text-destructive text-sm">
						Something went wrong. Please try again.
					</p>
				)}
			</FieldGroup>
		</form>
	)
}
