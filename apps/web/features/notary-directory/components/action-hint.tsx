"use client"

import * as React from "react"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/components/ui/tooltip"

/** What each Transactions action does, shown as a tooltip or menu hint. */
export const ACTION_HINTS = {
	bookNotarization: "Find an Electronic Notary Public and pick a time slot to notarize a document.",
	bookConsultation: "Browse licensed lawyers and book a paid online legal consultation.",
	notarialRequest: "Request a certified true copy of an electronically notarized document.",
	uploadDocument:
		"Upload your document for notarization; an available ENP reviews it and sends a quote.",
	uploadForClient:
		"Upload a document on behalf of a client, complete the details and send them a quote.",
	uploadForYourself: "Send your own document to another notary for notarization.",
	principalSigning: "Open the documents waiting for your signature as a principal.",
	upload: "Upload a document or open signing actions.",
} as const

/** Wraps one button (or link) so hovering or focusing it shows `hint`. */
export function ActionHint({ hint, children }: { hint: string; children: React.ReactElement }) {
	return (
		<Tooltip>
			<TooltipTrigger render={children} />
			<TooltipContent className="max-w-64 text-center">{hint}</TooltipContent>
		</Tooltip>
	)
}

/** A menu item's title with its one-line description underneath. */
export function ActionHintLabel({ title, hint }: { title: React.ReactNode; hint: string }) {
	return (
		<span className="flex min-w-0 flex-col">
			<span className="font-medium">{title}</span>
			<span className="text-muted-foreground text-xs leading-snug whitespace-normal group-hover/dropdown-menu-item:text-current">
				{hint}
			</span>
		</span>
	)
}
