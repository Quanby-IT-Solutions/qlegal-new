"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	NOTARIAL_ACT_RATE_MAX_PHP,
	type Appointment,
	type NotarialActRates,
} from "@repo/contracts"

import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"
import { resolveEnpNotarialActOptions } from "@/features/appointments/lib/resolve-enp-notarial-act-options"
import { useUpdateAuthProfileMutation } from "@/features/onboarding/api/profile-onboarding.hooks"

import { EditableCard } from "./editable-card"

type NotarialAct = Appointment["notarizationType"]

function formatPhpLabel(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

function ratesToDrafts(rates: NotarialActRates): Record<string, string> {
	const out: Record<string, string> = {}
	for (const [act, value] of Object.entries(rates)) {
		if (typeof value === "number") out[act] = String(value)
	}
	return out
}

export function EnpNotarialActRatesCard({
	saved,
	offeredActs,
}: {
	saved: NotarialActRates
	offeredActs: NotarialAct[] | null | undefined
}) {
	const updateProfile = useUpdateAuthProfileMutation()
	const acts = React.useMemo(() => resolveEnpNotarialActOptions(offeredActs), [offeredActs])
	const [drafts, setDrafts] = React.useState<Record<string, string>>(() => ratesToDrafts(saved))

	const savedKey = JSON.stringify(saved)
	React.useEffect(() => {
		setDrafts(ratesToDrafts(JSON.parse(savedKey) as NotarialActRates))
	}, [savedKey])

	async function save(): Promise<boolean> {
		const next: NotarialActRates = {}
		for (const act of acts) {
			const raw = (drafts[act] ?? "").trim().replace(/,/g, "")
			if (!raw) continue
			const amount = Number(raw)
			if (!Number.isInteger(amount) || amount < 0 || amount > NOTARIAL_ACT_RATE_MAX_PHP) {
				toast.error(`Enter a whole-peso amount for ${NOTARIZATION_TYPE_LABELS[act]}.`)
				return false
			}
			next[act] = amount
		}
		try {
			await updateProfile.mutateAsync({ notarialActRates: next })
			toast.success("Notarial act rates saved")
			return true
		} catch {
			toast.error("Could not save notarial act rates")
			return false
		}
	}

	const savedActs = acts.filter(act => typeof saved[act] === "number")

	return (
		<EditableCard
			title="Notarial act rates"
			onSave={save}
			onCancel={() => setDrafts(ratesToDrafts(saved))}
		>
			{editing =>
				editing ? (
					<div className="space-y-4">
						<p className="text-muted-foreground text-xs leading-relaxed">
							Your default fee per notarial act, in whole pesos. It fills in the fee when you send a
							quote; a document type price takes priority. Leave blank to enter the fee each time.
						</p>
						<div className="grid gap-3 sm:grid-cols-2">
							{acts.map(act => (
								<div key={act} className="space-y-1.5">
									<Label htmlFor={`act-rate-${act}`}>{NOTARIZATION_TYPE_LABELS[act]}</Label>
									<Input
										id={`act-rate-${act}`}
										type="number"
										min={0}
										step={1}
										inputMode="numeric"
										placeholder="e.g. 500"
										value={drafts[act] ?? ""}
										onChange={e => setDrafts(prev => ({ ...prev, [act]: e.target.value }))}
									/>
								</div>
							))}
						</div>
					</div>
				) : savedActs.length > 0 ? (
					<ul className="divide-y rounded-lg border">
						{savedActs.map(act => (
							<li key={act} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
								<span>{NOTARIZATION_TYPE_LABELS[act]}</span>
								<span className="font-medium tabular-nums">{formatPhpLabel(saved[act] ?? 0)}</span>
							</li>
						))}
					</ul>
				) : (
					<p className="text-muted-foreground text-sm">
						No rates yet. Click Edit to set a default fee for each notarial act you offer.
					</p>
				)
			}
		</EditableCard>
	)
}
