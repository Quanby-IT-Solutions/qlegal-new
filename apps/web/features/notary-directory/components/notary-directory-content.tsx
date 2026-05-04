"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Slider } from "@/core/components/ui/slider"

import type { NotarizationType, NotaryProfile } from "../lib/fixtures"
import { filterNotaries, NOTARIZATION_TYPES, PROVINCES } from "../lib/fixtures"
import { AppointmentRequestForm } from "./appointment-request-form"
import { NotaryCard } from "./notary-card"
import { NotaryProfileSheet } from "./notary-profile-sheet"

const MAX_SLIDER_FEE = 1000
const FEE_STEP = 50

export function NotaryDirectoryContent() {
	const [province, setProvince] = React.useState("")
	const [notarizationType, setNotarizationType] = React.useState<NotarizationType | "">("")
	const [maxFee, setMaxFee] = React.useState(MAX_SLIDER_FEE)

	const [profileNotary, setProfileNotary] = React.useState<NotaryProfile | null>(null)
	const [profileOpen, setProfileOpen] = React.useState(false)
	const [bookingNotary, setBookingNotary] = React.useState<NotaryProfile | null>(null)

	const notaries = React.useMemo(
		() =>
			filterNotaries({
				province: province || undefined,
				notarizationType: notarizationType || undefined,
				maxFee: maxFee < MAX_SLIDER_FEE ? maxFee : undefined,
			}),
		[province, notarizationType, maxFee]
	)

	function openProfile(notary: NotaryProfile) {
		setProfileNotary(notary)
		setProfileOpen(true)
	}

	function startBooking(notary: NotaryProfile) {
		setBookingNotary(notary)
		setProfileOpen(false)
	}

	function clearFilters() {
		setProvince("")
		setNotarizationType("")
		setMaxFee(MAX_SLIDER_FEE)
	}

	if (bookingNotary) {
		return (
			<div className="mx-auto max-w-2xl">
				<AppointmentRequestForm
					notary={bookingNotary}
					onCancel={() => setBookingNotary(null)}
					onSubmitted={() => setBookingNotary(null)}
				/>
			</div>
		)
	}

	return (
		<>
			{/* Filters */}
			<div className="bg-muted/40 rounded-lg border p-4">
				<div className="flex flex-wrap items-end gap-4">
					<div className="w-44 space-y-1.5">
						<Label className="text-xs">Province / City</Label>
						<Select value={province || undefined} onValueChange={(v) => setProvince(v ?? "")}>
							<SelectTrigger className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{PROVINCES.map((p) => (
									<SelectItem key={p} value={p}>
										{p}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>

					<div className="w-48 space-y-1.5">
						<Label className="text-xs">Notarization Type</Label>
						<Select
							value={notarizationType || undefined}
							onValueChange={(v) => {
								if (v) setNotarizationType(v as NotarizationType)
							}}
						>
							<SelectTrigger className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{NOTARIZATION_TYPES.map((t) => (
									<SelectItem key={t.value} value={t.value}>
										{t.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>

					<div className="w-56 space-y-1.5">
						<Label className="text-xs">
							Max Fee: {maxFee >= MAX_SLIDER_FEE ? "Any" : `₱${maxFee.toLocaleString()}`}
						</Label>
						<Slider
							min={0}
							max={MAX_SLIDER_FEE}
							step={FEE_STEP}
							value={[maxFee]}
							onValueChange={(v) => {
								const arr = Array.isArray(v) ? v : [v]
								setMaxFee(arr[0] ?? MAX_SLIDER_FEE)
							}}
						/>
					</div>

					<Button variant="ghost" size="sm" onClick={clearFilters}>
						Clear Filters
					</Button>
				</div>
			</div>

			{/* Results count */}
			<p className="text-muted-foreground text-sm">
				{notaries.length} notary public{notaries.length !== 1 ? "s" : ""} found
			</p>

			{/* Grid */}
			{notaries.length === 0 ? (
				<div className="text-muted-foreground rounded-lg border border-dashed p-12 text-center text-sm">
					No notaries match your filters. Try adjusting your search criteria.
				</div>
			) : (
				<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
					{notaries.map((n) => (
						<NotaryCard
							key={n.id}
							notary={n}
							onViewProfile={openProfile}
							onRequestAppointment={startBooking}
						/>
					))}
				</div>
			)}

			{/* Profile sheet */}
			<NotaryProfileSheet
				notary={profileNotary}
				open={profileOpen}
				onOpenChange={setProfileOpen}
				onRequestAppointment={startBooking}
			/>
		</>
	)
}
