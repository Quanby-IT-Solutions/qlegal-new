"use client"

import * as React from "react"
import { toast } from "sonner"

import { MEETING_ADDRESS_MAX_LENGTH } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"
import {
	useEnpSavedAddressesQuery,
	useRemoveEnpSavedAddressMutation,
} from "@/features/enp-saved-addresses/api/enp-saved-addresses.hooks"

const NEW_ADDRESS = "__new__"

/**
 * Where an in-person (IEN) session happens. Offers the notary's saved addresses — the most
 * recently used one preselected — and a free-text field for a new place.
 *
 * Remount (via `key`) each time the quote dialog opens so the choice starts fresh.
 */
export function MeetingAddressField({
	onChange,
	disabled,
}: {
	onChange: (address: string) => void
	disabled?: boolean
}) {
	const savedQ = useEnpSavedAddressesQuery()
	const removeAddress = useRemoveEnpSavedAddressMutation()
	const saved = savedQ.data ?? []
	const [choice, setChoice] = React.useState<string | null>(null)
	const [newAddress, setNewAddress] = React.useState("")

	const effectiveChoice =
		choice && (choice === NEW_ADDRESS || saved.some(a => a.id === choice))
			? choice
			: (saved[0]?.id ?? NEW_ADDRESS)
	const resolved =
		effectiveChoice === NEW_ADDRESS
			? newAddress.trim()
			: (saved.find(a => a.id === effectiveChoice)?.address ?? "")

	React.useEffect(() => {
		onChange(resolved)
	}, [resolved, onChange])

	function remove(id: string) {
		removeAddress.mutate(id, {
			onError: err => {
				toast.error(err instanceof Error ? err.message : "Could not remove the address")
			},
		})
	}

	return (
		<section className="space-y-2">
			<Label htmlFor="rq-meeting-address">Meeting address</Label>
			<p className="text-muted-foreground text-xs">
				Where you and the client will meet for this in-person session.
			</p>

			{saved.length > 0 ? (
				<ul className="space-y-1.5" aria-label="Saved addresses">
					{saved.map(a => {
						const selected = effectiveChoice === a.id
						return (
							<li key={a.id} className="flex items-start gap-2">
								<button
									type="button"
									aria-pressed={selected}
									disabled={disabled}
									onClick={() => setChoice(a.id)}
									className={cn(
										"flex-1 rounded-lg border px-3 py-2 text-left text-sm transition-colors",
										selected
											? "border-primary bg-primary/5 font-medium"
											: "border-border hover:bg-muted/50"
									)}
								>
									{a.address}
								</button>
								<Button
									type="button"
									size="icon-sm"
									variant="ghost"
									disabled={disabled || removeAddress.isPending}
									onClick={() => remove(a.id)}
									aria-label={`Remove saved address ${a.address}`}
									title="Remove from saved addresses"
								>
									×
								</Button>
							</li>
						)
					})}
					<li>
						<button
							type="button"
							aria-pressed={effectiveChoice === NEW_ADDRESS}
							disabled={disabled}
							onClick={() => setChoice(NEW_ADDRESS)}
							className={cn(
								"w-full rounded-lg border border-dashed px-3 py-2 text-left text-sm transition-colors",
								effectiveChoice === NEW_ADDRESS
									? "border-primary bg-primary/5 font-medium"
									: "border-border hover:bg-muted/50"
							)}
						>
							Use a new address
						</button>
					</li>
				</ul>
			) : null}

			{effectiveChoice === NEW_ADDRESS ? (
				<Textarea
					id="rq-meeting-address"
					value={newAddress}
					onChange={e => setNewAddress(e.target.value)}
					rows={2}
					maxLength={MEETING_ADDRESS_MAX_LENGTH}
					disabled={disabled}
					placeholder="e.g. Unit 5B, 123 Ayala Ave, Makati City"
					className="min-h-16 resize-none"
				/>
			) : null}
			{effectiveChoice === NEW_ADDRESS ? (
				<p className="text-muted-foreground text-xs">
					Saved automatically so you can pick it on your next quote.
				</p>
			) : null}
		</section>
	)
}
