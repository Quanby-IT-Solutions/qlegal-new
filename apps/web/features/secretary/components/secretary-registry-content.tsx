"use client"

import * as React from "react"

import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { RegistryContent } from "@/features/registry/components/registry-content"
import { useSecretaryAssignedEnpsQuery } from "@/features/secretary/api/secretary.hooks"

export function SecretaryRegistryContent() {
	const enpsQ = useSecretaryAssignedEnpsQuery()
	const enps = enpsQ.data ?? []
	const [enpUserId, setEnpUserId] = React.useState<string | null>(null)
	const selectedId = enpUserId ?? enps[0]?.id ?? ""
	const selected = enps.find(enp => enp.id === selectedId)

	return (
		<div className="w-full min-w-0 space-y-4">
			<div className="max-w-md">
				<label htmlFor="secretary-registry-enp" className="text-muted-foreground text-xs">
					ENP notarial book
				</label>
				<Select
					value={selectedId || undefined}
					onValueChange={value => setEnpUserId(value ?? "")}
					disabled={enpsQ.isPending || enps.length === 0}
				>
					<SelectTrigger id="secretary-registry-enp" className="mt-2 w-full">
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
				<RegistryContent key={selected.id} actingEnpUserId={selected.id} />
			) : enpsQ.isPending ? (
				<p className="text-muted-foreground text-sm">Loading ENPs…</p>
			) : (
				<p className="text-muted-foreground text-sm">
					No ENPs in your organization. Ask your firm admin to invite notaries first.
				</p>
			)}
		</div>
	)
}
