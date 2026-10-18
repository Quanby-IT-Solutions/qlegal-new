"use client"

import * as React from "react"
import { toast } from "sonner"

import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { useUpdateAuthProfileMutation } from "@/features/onboarding/api/profile-onboarding.hooks"

import { EditableCard } from "./editable-card"

const BIONOTE_MAX_LENGTH = 2000

export function EnpBionoteCard({ saved }: { saved: string }) {
	const updateProfile = useUpdateAuthProfileMutation()
	const [draft, setDraft] = React.useState(saved)

	React.useEffect(() => {
		setDraft(saved)
	}, [saved])

	async function save(): Promise<boolean> {
		try {
			await updateProfile.mutateAsync({ bionote: draft.trim() })
			toast.success("Bionote saved")
			return true
		} catch {
			toast.error("Could not save bionote")
			return false
		}
	}

	return (
		<EditableCard
			title="Bionote"
			onSave={save}
			onCancel={() => setDraft(saved)}
		>
			{editing =>
				editing ? (
					<div className="space-y-2">
						<Label htmlFor="enp-bionote">Short professional biography</Label>
						<Textarea
							id="enp-bionote"
							name="bionote"
							rows={6}
							maxLength={BIONOTE_MAX_LENGTH}
							value={draft}
							onChange={event => setDraft(event.target.value)}
							className="min-h-40 resize-y"
							aria-describedby="enp-bionote-hint"
							placeholder="Graduated from [law school] in [year] and was admitted to the Philippine Bar in [year]. Practice areas include [areas of law]."
						/>
						<p id="enp-bionote-hint" className="text-muted-foreground text-xs leading-relaxed">
							Include your law school, graduation year, year of Bar admission, and practice areas.
							Keep it brief and write in the third person.
						</p>
					</div>
				) : draft.trim() ? (
					<p className="text-sm leading-relaxed whitespace-pre-wrap">{draft.trim()}</p>
				) : (
					<p className="text-muted-foreground text-sm">
						No bionote yet. Click Edit to introduce yourself to clients.
					</p>
				)
			}
		</EditableCard>
	)
}
