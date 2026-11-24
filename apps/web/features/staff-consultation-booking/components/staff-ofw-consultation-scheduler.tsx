"use client"

import * as React from "react"
import { toast } from "sonner"

import { staffOfwConsultationEnpQredits } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { cn } from "@/core/lib/utils"
import {
	useCreateStaffOfwConsultationMutation,
	useStaffConsultationClientsQuery,
	useStaffConsultationOpenSlotsQuery,
	useStaffConsultationProfessionalsQuery,
} from "@/features/staff-consultation-booking/api/staff-consultations.hooks"

type PickedUser = {
	userId: string
	name: string
	email: string | null
}

function formatSlot(iso: string, timeZone: string) {
	const date = new Date(iso)
	return new Intl.DateTimeFormat("en-PH", {
		timeZone,
		weekday: "short",
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	}).format(date)
}

function SearchPicker(props: {
	label: string
	placeholder: string
	value: string
	onValueChange: (v: string) => void
	selected: PickedUser | null
	onClear: () => void
	options: PickedUser[]
	loading: boolean
	onPick: (u: PickedUser) => void
	badge?: (u: PickedUser) => string | null
}) {
	return (
		<div className="space-y-2">
			<Label>{props.label}</Label>
			{props.selected ? (
				<div className="border-border flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
					<div className="min-w-0">
						<p className="truncate text-sm font-medium">{props.selected.name}</p>
						{props.selected.email ? (
							<p className="text-muted-foreground truncate text-xs">{props.selected.email}</p>
						) : null}
					</div>
					<Button type="button" variant="ghost" size="sm" onClick={props.onClear}>
						Change
					</Button>
				</div>
			) : (
				<>
					<Input
						value={props.value}
						onChange={e => props.onValueChange(e.target.value)}
						placeholder={props.placeholder}
						autoComplete="off"
					/>
					{props.value.trim().length >= 2 ? (
						<div className="border-border max-h-48 overflow-y-auto rounded-lg border">
							{props.loading ? (
								<p className="text-muted-foreground p-3 text-sm">Searching…</p>
							) : props.options.length === 0 ? (
								<p className="text-muted-foreground p-3 text-sm">No matches</p>
							) : (
								<ul>
									{props.options.map(opt => (
										<li key={opt.userId}>
											<button
												type="button"
												className="hover:bg-muted/60 flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm"
												onClick={() => props.onPick(opt)}
											>
												<span className="min-w-0">
													<span className="block truncate font-medium">{opt.name}</span>
													{opt.email ? (
														<span className="text-muted-foreground block truncate text-xs">
															{opt.email}
														</span>
													) : null}
												</span>
												{props.badge?.(opt) ? (
													<span className="text-muted-foreground shrink-0 text-xs">
														{props.badge(opt)}
													</span>
												) : null}
											</button>
										</li>
									))}
								</ul>
							)}
						</div>
					) : null}
				</>
			)}
		</div>
	)
}

export function StaffOfwConsultationScheduler() {
	const [clientSearch, setClientSearch] = React.useState("")
	const [proSearch, setProSearch] = React.useState("")
	const [client, setClient] = React.useState<PickedUser | null>(null)
	const [pro, setPro] = React.useState<(PickedUser & { isEnp?: boolean }) | null>(null)
	const [scheduledAt, setScheduledAt] = React.useState<string | null>(null)

	const clientsQ = useStaffConsultationClientsQuery(clientSearch)
	const prosQ = useStaffConsultationProfessionalsQuery(proSearch)
	const slotsQ = useStaffConsultationOpenSlotsQuery(pro?.userId ?? null)
	const createM = useCreateStaffOfwConsultationMutation()

	const enpQredits = staffOfwConsultationEnpQredits(30)
	const timeZone = slotsQ.data?.timeZone ?? "Asia/Manila"
	const slots = slotsQ.data?.slots ?? []

	const canSubmit = Boolean(client && pro && scheduledAt && !createM.isPending)

	async function onConfirm() {
		if (!client || !pro || !scheduledAt) return
		try {
			const result = await createM.mutateAsync({
				clientUserId: client.userId,
				enpUserId: pro.userId,
				scheduledAt,
			})
			toast.success(
				`Booked OFW consultation (${result.enpQredits} Qredits for ENP, client fee waived).`
			)
			setClient(null)
			setPro(null)
			setScheduledAt(null)
			setClientSearch("")
			setProSearch("")
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not create consultation")
		}
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>OFW / International consultation</CardTitle>
				<CardDescription>
					Schedule a confirmed 30-minute remote consultation for an existing client and a
					consultation-capable ENP or lawyer. Client fee is waived; ENP is charged{" "}
					{enpQredits} Qredits (50% of the overseas rate).
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-6">
				<div className="grid gap-6 md:grid-cols-2">
					<SearchPicker
						label="Client"
						placeholder="Search client name or email"
						value={clientSearch}
						onValueChange={setClientSearch}
						selected={client}
						onClear={() => {
							setClient(null)
							setClientSearch("")
						}}
						options={clientsQ.data ?? []}
						loading={clientsQ.isFetching}
						onPick={u => {
							setClient(u)
							setClientSearch("")
						}}
					/>
					<SearchPicker
						label="ENP / Lawyer"
						placeholder="Search professional name or email"
						value={proSearch}
						onValueChange={v => {
							setProSearch(v)
							setScheduledAt(null)
						}}
						selected={pro}
						onClear={() => {
							setPro(null)
							setProSearch("")
							setScheduledAt(null)
						}}
						options={(prosQ.data ?? []).map(p => ({
							userId: p.userId,
							name: p.name,
							email: p.email,
						}))}
						loading={prosQ.isFetching}
						onPick={u => {
							const full = (prosQ.data ?? []).find(p => p.userId === u.userId)
							setPro({ ...u, isEnp: full?.isEnp })
							setProSearch("")
							setScheduledAt(null)
						}}
						badge={u => {
							const full = (prosQ.data ?? []).find(p => p.userId === u.userId)
							return full ? (full.isEnp ? "ENP" : "Lawyer") : null
						}}
					/>
				</div>

				<div className="space-y-3">
					<Label>30-minute slot</Label>
					{!pro ? (
						<p className="text-muted-foreground text-sm">Select a professional to load open slots.</p>
					) : slotsQ.isLoading ? (
						<p className="text-muted-foreground text-sm">Loading open slots…</p>
					) : slots.length === 0 ? (
						<p className="text-muted-foreground text-sm">
							No open consultation slots in the next two weeks.
						</p>
					) : (
						<div className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
							{slots.map(iso => {
								const selected = scheduledAt === iso
								return (
									<button
										key={iso}
										type="button"
										onClick={() => setScheduledAt(iso)}
										className={cn(
											"border-border rounded-lg border px-3 py-2 text-left text-sm transition-colors",
											selected
												? "border-primary bg-primary/10 text-primary"
												: "hover:bg-muted/60"
										)}
									>
										{formatSlot(iso, timeZone)}
									</button>
								)
							})}
						</div>
					)}
				</div>

				<div className="bg-muted/40 space-y-1 rounded-lg p-4 text-sm">
					<p>
						<span className="font-medium">Duration:</span> 30 minutes (remote)
					</p>
					<p>
						<span className="font-medium">Client fee:</span> Waived (₱0)
					</p>
					<p>
						<span className="font-medium">ENP Qredits:</span> {enpQredits} (overseas × 50%)
					</p>
				</div>

				<div className="flex justify-end">
					<Button type="button" disabled={!canSubmit} onClick={() => void onConfirm()}>
						{createM.isPending ? "Booking…" : "Confirm booking"}
					</Button>
				</div>
			</CardContent>
		</Card>
	)
}
