"use client"

import * as React from "react"
import { toast } from "sonner"

import { ENP_SERVICES, normalizeEnpServices, type EnpService } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Label } from "@/core/components/ui/label"
import { useUpdateAuthProfileMutation } from "@/features/onboarding/api/profile-onboarding.hooks"

import { EditableCard } from "./editable-card"

/**
 * What this ENP or lawyer offers.
 *
 * The platform inferred it: a commission meant notarization, enterprise tier meant
 * consultations. A commissioned notary who does not want consultation bookings had no way
 * to say so, and nothing recorded the answer either way — so this is the first place it is
 * asked rather than assumed.
 */
export function EnpServicesProvidedCard({ saved }: { saved: readonly string[] }) {
	const updateProfile = useUpdateAuthProfileMutation()
	const [selected, setSelected] = React.useState<EnpService[]>(() =>
		normalizeEnpServices([...saved])
	)

	const savedKey = normalizeEnpServices([...saved]).join(" ")
	React.useEffect(() => {
		setSelected(savedKey ? (savedKey.split(" ") as EnpService[]) : [])
	}, [savedKey])

	function toggle(service: EnpService, checked: boolean) {
		setSelected(previous =>
			normalizeEnpServices(
				checked ? [...previous, service] : previous.filter(item => item !== service)
			)
		)
	}

	async function save(): Promise<boolean> {
		try {
			await updateProfile.mutateAsync({ servicesProvided: selected })
			toast.success("Services provided saved")
			return true
		} catch {
			toast.error("Could not save services provided")
			return false
		}
	}

	return (
		<EditableCard
			title="Services provided"
			onSave={save}
			onCancel={() => setSelected(normalizeEnpServices([...saved]))}
		>
			{editing =>
				editing ? (
					<div className="space-y-4">
						<p className="text-muted-foreground text-xs leading-relaxed">
							Tick what you offer. Clients see this on your directory profile.
						</p>
						<div className="space-y-2.5">
							{ENP_SERVICES.map(service => {
								const id = `enp-service-${service.value}`
								return (
									<div key={service.value} className="flex items-start gap-2.5">
										<Checkbox
											id={id}
											className="mt-0.5"
											checked={selected.includes(service.value)}
											onCheckedChange={checked => toggle(service.value, checked === true)}
											aria-label={service.label}
										/>
										<Label htmlFor={id} className="cursor-pointer text-sm leading-5 font-normal">
											{service.label}
										</Label>
									</div>
								)
							})}
						</div>
					</div>
				) : selected.length > 0 ? (
					<div className="flex flex-wrap gap-1.5">
						{ENP_SERVICES.filter(service => selected.includes(service.value)).map(service => (
							<Badge key={service.value} variant="secondary" className="text-xs font-normal">
								{service.label}
							</Badge>
						))}
					</div>
				) : (
					<p className="text-muted-foreground text-sm">
						Not set yet. Click Edit to choose what you offer.
					</p>
				)
			}
		</EditableCard>
	)
}
