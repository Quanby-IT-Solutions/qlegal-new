"use client"

import * as React from "react"
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { CopyRequestVerificationFormDialog } from "@/features/legal-templates/components/copy-request-verification-form-dialog"

export function CopyRequestVerificationLanding({ onBack }: { onBack: () => void }) {
	const [formOpen, setFormOpen] = React.useState(false)

	return (
		<div className="mx-auto max-w-2xl space-y-6">
			<div className="flex flex-wrap items-center gap-3">
				<Button type="button" variant="ghost" size="sm" onClick={onBack}>
					<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" />
					Back to templates
				</Button>
			</div>

			<header className="space-y-2">
				<h1 className="text-xl font-semibold tracking-tight">Copy Request</h1>
				<p className="text-muted-foreground text-sm leading-relaxed">
					Prepare a request letter to the Office of the Electronic Notary Administrator for
					verification of an electronic notarial commission and/or electronic notarization under
					A.M. No. 24-10-14-SC.
				</p>
			</header>

			<div className="bg-card space-y-4 rounded-xl border p-5">
				<p className="text-muted-foreground text-sm leading-relaxed">
					Use the form to fill in the requesting party, ENP, notarization details, purpose, and
					contact information. The letter preview updates as you type.
				</p>
				<Button type="button" onClick={() => setFormOpen(true)}>
					Fill out Form
				</Button>
			</div>

			<CopyRequestVerificationFormDialog open={formOpen} onOpenChange={setFormOpen} />
		</div>
	)
}
