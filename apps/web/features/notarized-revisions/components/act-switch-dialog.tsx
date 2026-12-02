"use client"

import * as React from "react"

import type { CertificateActType, CertificateEditorState } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"

import { actLabel } from "../lib/certificate"

/** T-015b design §5: "Change act type to {New act}?" Nothing changes until Confirm. */
export function ActSwitchDialog({
	state,
	from,
	to,
	hasCustomWording,
	signingDate,
	edstUnpaid,
	onCancel,
	onConfirm,
}: {
	state: CertificateEditorState
	from: CertificateActType
	to: CertificateActType | null
	hasCustomWording: boolean
	signingDate: string
	edstUnpaid: boolean
	onCancel: () => void
	onConfirm: (keepWording: boolean) => void
}) {
	const [wording, setWording] = React.useState<"standard" | "keep">("standard")
	const [full, setFull] = React.useState(false)
	React.useEffect(() => {
		if (to) {
			setWording("standard")
			setFull(false)
		}
	}, [to])
	if (!to) return null
	const before = state.clauseTemplatePreview[from]
	const after = state.clauseTemplatePreview[to]
	const record = state.registryActType ?? state.originalActType
	const clip = (text: string | undefined) =>
		!text ? "" : full || text.length <= 220 ? text : `${text.slice(0, 220).trimEnd()}…`

	return (
		<Dialog open onOpenChange={open => !open && onCancel()}>
			<DialogContent className="bg-card max-h-[90vh] overflow-y-auto sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>Change act type to {actLabel(to)}?</DialogTitle>
					<DialogDescription>Nothing changes until you confirm.</DialogDescription>
				</DialogHeader>
				<div className="grid gap-3 text-sm sm:grid-cols-2">
					<div className="space-y-1 rounded-md border p-3">
						<p className="text-muted-foreground text-xs">Before</p>
						<p className="font-medium">{before?.title ?? actLabel(from)}</p>
						<p className="text-muted-foreground">
							{hasCustomWording ? "Custom wording" : clip(before?.text)}
						</p>
					</div>
					<div className="space-y-1 rounded-md border p-3">
						<p className="text-muted-foreground text-xs">After</p>
						<p className="font-medium">{after?.title ?? actLabel(to)}</p>
						<p className="text-muted-foreground">{clip(after?.text)}</p>
					</div>
				</div>
				<button
					type="button"
					className="text-foreground self-start text-xs underline underline-offset-2"
					onClick={() => setFull(value => !value)}
				>
					{full ? "Show less" : "Show full wording"}
				</button>
				<div className="space-y-1 text-sm">
					<p className="font-medium">What changes automatically</p>
					<ul className="text-muted-foreground list-disc space-y-0.5 pl-5">
						<li>The certificate title and standard wording switch to {actLabel(to)}.</li>
						{to === "ACKNOWLEDGMENT" ? <li>The page-count line is added.</li> : null}
						{from === "ACKNOWLEDGMENT" ? <li>The page-count line is removed.</li> : null}
						<li>The signing date stays {signingDate}.</li>
					</ul>
				</div>
				<div className="space-y-1 rounded-md bg-amber-500/12 p-3 text-sm">
					<p className="text-foreground font-medium">Official records are not updated</p>
					<p className="text-muted-foreground">
						The Notarial Book and Supreme Court record will still say {actLabel(record)}.
					</p>
					{after?.edstExpected && edstUnpaid ? (
						<p className="text-muted-foreground">
							{actLabel(to)}s usually require eDST; this document shows eDST: Not paid.
						</p>
					) : null}
				</div>
				{hasCustomWording ? (
					<RadioGroup
						value={wording}
						onValueChange={value => setWording(value as "standard" | "keep")}
						aria-label="Notarial wording"
						className="gap-3"
					>
						<div className="flex items-start gap-2">
							<RadioGroupItem id="act-switch-standard" value="standard" />
							<Label htmlFor="act-switch-standard" className="leading-snug font-normal">
								Use the standard {actLabel(to)} wording
							</Label>
						</div>
						<div className="flex items-start gap-2">
							<RadioGroupItem id="act-switch-keep" value="keep" />
							<Label htmlFor="act-switch-keep" className="leading-snug font-normal">
								Keep my custom wording. You&apos;ll need to edit it so it suits a {actLabel(to)}{" "}
								before publishing.
							</Label>
						</div>
					</RadioGroup>
				) : null}
				<DialogFooter>
					<Button type="button" variant="outline" onClick={onCancel}>
						Cancel
					</Button>
					<Button type="button" onClick={() => onConfirm(hasCustomWording && wording === "keep")}>
						Change to {actLabel(to)}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
