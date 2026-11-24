"use client"

import * as React from "react"
import { monthDateKeys, startOfMonth } from "@cla404/full-calendar-availability"

import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { EnpAvailabilityCalendarCard } from "@/features/profile/components/enp-availability-calendar-card"
import {
	useSecretaryAssignedEnpsQuery,
	useSecretaryEnpAvailabilityQuery,
	useUpdateSecretaryEnpAvailabilityMutation,
} from "@/features/secretary/api/secretary.hooks"

export function SecretaryAvailabilityContent() {
	const enpsQ = useSecretaryAssignedEnpsQuery()
	const enps = enpsQ.data ?? []
	const [enpUserId, setEnpUserId] = React.useState<string | null>(null)
	const selectedId = enpUserId ?? enps[0]?.id ?? ""
	const selected = enps.find(enp => enp.id === selectedId)
	const [monthRange, setMonthRange] = React.useState(() => monthDateKeys(startOfMonth(new Date())))
	const availabilityQ = useSecretaryEnpAvailabilityQuery({
		enpUserId: selectedId,
		fromDate: monthRange.fromDate,
		toDate: monthRange.toDate,
	})
	const saveMutation = useUpdateSecretaryEnpAvailabilityMutation(selectedId)

	return (
		<div className="space-y-4">
			<div className="max-w-md">
				<label htmlFor="secretary-availability-enp" className="text-muted-foreground text-xs">
					ENP in your organization
				</label>
				<Select
					value={selectedId || undefined}
					onValueChange={value => setEnpUserId(value ?? "")}
					disabled={enpsQ.isPending || enps.length === 0}
				>
					<SelectTrigger id="secretary-availability-enp" className="mt-2 w-full">
						<SelectValue>
							{(value: string | null) => {
								if (!value) {
									return enpsQ.isPending ? "Loading ENPs…" : "No ENPs in this organization"
								}
								return enps.find(enp => enp.id === value)?.name ?? value
							}}
						</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{enps.map(enp => (
							<SelectItem key={enp.id} value={enp.id}>
								{enp.name}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>

			{selected ? (
				<EnpAvailabilityCalendarCard
					key={selected.id}
					title={`${selected.name}'s availability`}
					description="One calendar for both services. Click a day to set Notarization and Consultation hours separately."
					purposes={["notarization", "consultation"]}
					source={{
						data: availabilityQ.data,
						isPending: availabilityQ.isPending,
						isSaving: saveMutation.isPending,
						save: input => saveMutation.mutateAsync(input),
						onMonthRangeChange: setMonthRange,
					}}
				/>
			) : null}
		</div>
	)
}
