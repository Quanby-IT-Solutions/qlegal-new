"use client"

import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

import type { UploadPartyStructure } from "../lib/document-signing-details"

interface DocumentPartyStructureStepProps {
	value: UploadPartyStructure | null
	onChange: (value: UploadPartyStructure) => void
	disabled?: boolean
}

/** First upload step: single party or multiple parties, before any file or other input. */
export function DocumentPartyStructureStep({
	value,
	onChange,
	disabled = false,
}: DocumentPartyStructureStepProps) {
	return (
		<section id={tourAnchors.uploadPartyStructure} className="space-y-3">
			<div>
				<h3 id="upload-party-structure-heading" className="text-sm font-semibold tracking-tight">
					How many parties sign this document?
				</h3>
				<p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">
					Choose this first. You can attach files and pick the notarization mode next.
				</p>
			</div>
			<RadioGroup
				aria-labelledby="upload-party-structure-heading"
				value={value ?? ""}
				onValueChange={next => onChange(next as UploadPartyStructure)}
				disabled={disabled}
				className="grid gap-3 sm:grid-cols-2"
			>
				<Label className="flex cursor-pointer items-start gap-2 rounded-md border p-3">
					<RadioGroupItem value="individual" aria-label="Single party" className="mt-0.5" />
					<span className="space-y-0.5">
						<span className="block text-sm font-medium">Single party</span>
						<span className="text-muted-foreground block text-xs font-normal">
							Only you sign the document.
						</span>
					</span>
				</Label>
				<Label className="flex cursor-pointer items-start gap-2 rounded-md border p-3">
					<RadioGroupItem value="multiple" aria-label="Multiple parties" className="mt-0.5" />
					<span className="space-y-0.5">
						<span className="block text-sm font-medium">Multiple parties</span>
						<span className="text-muted-foreground block text-xs font-normal">
							You and other parties or witnesses sign the document.
						</span>
					</span>
				</Label>
			</RadioGroup>
		</section>
	)
}
