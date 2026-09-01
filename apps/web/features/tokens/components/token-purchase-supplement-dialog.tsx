"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Label } from "@/core/components/ui/label"

import {
	TOKEN_PURCHASE_SUPPLEMENT_EFFECTIVE_DATE,
	TOKEN_PURCHASE_SUPPLEMENT_INTRO,
	TOKEN_PURCHASE_SUPPLEMENT_SECTIONS,
	TOKEN_PURCHASE_SUPPLEMENT_TITLE,
} from "../lib/token-purchase-supplement"

function SupplementSectionBody({ body }: { body: string }) {
	const bulletIndex = body.indexOf("●")
	if (bulletIndex === -1) {
		return <p className="text-muted-foreground text-sm leading-relaxed">{body}</p>
	}

	const preamble = body.slice(0, bulletIndex).trim()
	const items = body
		.slice(bulletIndex)
		.split("●")
		.map(part => part.trim())
		.filter(Boolean)

	return (
		<div className="space-y-2">
			{preamble ? (
				<p className="text-muted-foreground text-sm leading-relaxed">{preamble}</p>
			) : null}
			<ul className="text-muted-foreground list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
				{items.map(item => (
					<li key={item}>{item}</li>
				))}
			</ul>
		</div>
	)
}

/** First-purchase gate: full supplement text + acknowledgement before the buy dialog. */
export function TokenPurchaseSupplementDialog({
	open,
	onOpenChange,
	onContinue,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	onContinue: () => void
}) {
	const [checked, setChecked] = React.useState(false)

	React.useEffect(() => {
		if (!open) setChecked(false)
	}, [open])

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex max-h-[min(92vh,900px)] max-w-[min(96vw,48rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
				<DialogHeader className="border-border shrink-0 border-b px-4 py-3 pr-12">
					<DialogTitle className="text-base">Electronic Notary Public Supplement</DialogTitle>
					<DialogDescription className="text-xs">
						Effective date: {TOKEN_PURCHASE_SUPPLEMENT_EFFECTIVE_DATE}. Read and acknowledge before
						your first Qredit purchase.
					</DialogDescription>
				</DialogHeader>
				<div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
					<div className="space-y-5">
						<p className="text-sm leading-relaxed">{TOKEN_PURCHASE_SUPPLEMENT_INTRO}</p>
						{TOKEN_PURCHASE_SUPPLEMENT_SECTIONS.map(section => (
							<section key={section.heading} className="space-y-2">
								<h3 className="text-sm font-semibold">{section.heading}</h3>
								<SupplementSectionBody body={section.body} />
							</section>
						))}
					</div>
				</div>
				<div className="border-border shrink-0 space-y-3 border-t px-4 py-4">
					<div className="flex items-start gap-2.5">
						<Checkbox
							id="token-purchase-supplement-ack"
							checked={checked}
							onCheckedChange={value => setChecked(value === true)}
							className="mt-0.5"
						/>
						<Label
							htmlFor="token-purchase-supplement-ack"
							className="text-sm leading-snug font-normal"
						>
							I have read and acknowledge the {TOKEN_PURCHASE_SUPPLEMENT_TITLE}.
						</Label>
					</div>
					<DialogFooter className="gap-2 sm:justify-end">
						<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
							Cancel
						</Button>
						<Button
							type="button"
							disabled={!checked}
							onClick={() => {
								onContinue()
								onOpenChange(false)
							}}
						>
							Continue to purchase
						</Button>
					</DialogFooter>
				</div>
			</DialogContent>
		</Dialog>
	)
}
