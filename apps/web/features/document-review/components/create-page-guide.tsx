"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"

const guides = {
	transaction: [
		{
			title: "Choose your service and notary",
			description:
				"Check your selected notary and request details. If your booking already selected a notary or service, those details may be locked.",
		},
		{
			title: "Attach your documents",
			description:
				"Upload the files for your request, then select Next. For a consultation, documents may be optional.",
		},
		{
			title: "Complete document details",
			description:
				"Use the document preview to check each file. Complete the document type, purpose, signing status, and signer information shown in the form.",
		},
		{
			title: "Review and submit",
			description:
				"Complete the required confirmations and appointment details, then submit your request. If something required is missing, the form will take you to it.",
		},
	],
	appointment: [
		{
			title: "Select your client",
			description:
				"Choose the client you are uploading for and attach their documents in the left panel.",
		},
		{
			title: "Set request details",
			description:
				"Complete the session mode and any optional title or note in the right panel, then select Next.",
		},
		{
			title: "Check each document",
			description:
				"Review the preview beside the form. Complete each document’s type, purpose, signing status, and signer information.",
		},
		{
			title: "Review the quote",
			description:
				"Continue to the quote, review the fees and required confirmations, then send it to the client. Missing required information will be highlighted for you.",
		},
	],
	secretary: [
		{
			title: "Choose the ENP and client",
			description:
				"Select an assigned ENP and the firm client you are uploading for in the left panel.",
		},
		{
			title: "Attach files and set details",
			description:
				"Upload the client’s documents. Check the session mode and optional title and note, then select Next.",
		},
		{
			title: "Complete document details",
			description:
				"Use the preview to review each file, then complete the document type, purpose, signing status, and signer information.",
		},
		{
			title: "Create the request",
			description:
				"Select Create request when you are ready. The form scrolls to missing required fields. The request appears in Needs quote for the ENP to review and quote.",
		},
	],
}
export function CreatePageGuide({ kind }: { kind: keyof typeof guides }) {
	const [open, setOpen] = React.useState(false)
	const [step, setStep] = React.useState(0)
	const key = "create-page-guide-v1:" + kind
	React.useEffect(() => {
		try {
			if (localStorage.getItem(key) !== "dismissed") {
				setStep(0)
				setOpen(true)
			}
		} catch {
			setOpen(true)
		}
	}, [key])
	function dismiss() {
		setOpen(false)
		try {
			localStorage.setItem(key, "dismissed")
		} catch {}
	}
	const steps = guides[kind]
	const current = steps[step]!
	return (
		<>
			<Button
				type="button"
				variant="outline"
				size="sm"
				className="shrink-0"
				aria-haspopup="dialog"
				onClick={() => {
					setStep(0)
					setOpen(true)
				}}
			>
				Guide
			</Button>
			<Dialog
				open={open}
				onOpenChange={value => {
					if (!value) dismiss()
				}}
			>
				<DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
					<DialogHeader>
						<p className="text-primary text-xs font-medium">
							Getting started · {step + 1} of {steps.length}
						</p>
						<DialogTitle>{current.title}</DialogTitle>
						<DialogDescription className="pt-2 text-sm leading-6">
							{current.description}
						</DialogDescription>
					</DialogHeader>
					<div className="flex gap-2" aria-hidden="true">
						{steps.map((_, i) => (
							<span
								key={i}
								className={"h-1 flex-1 rounded-full " + (i <= step ? "bg-primary" : "bg-muted")}
							/>
						))}
					</div>
					<div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
						<Button type="button" variant="ghost" size="sm" onClick={dismiss}>
							Skip guide
						</Button>
						<div className="flex gap-2">
							{step > 0 ? (
								<Button type="button" variant="outline" size="sm" onClick={() => setStep(step - 1)}>
									Back
								</Button>
							) : null}
							<Button
								type="button"
								size="sm"
								onClick={() => {
									if (step === steps.length - 1) dismiss()
									else setStep(step + 1)
								}}
							>
								{step === steps.length - 1 ? "Done" : "Next"}
							</Button>
						</div>
					</div>
				</DialogContent>
			</Dialog>
		</>
	)
}
