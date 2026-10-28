"use client"

import * as React from "react"

import { ErrorState, LoadingState } from "@/core/components/shared-states"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Slider } from "@/core/components/ui/slider"
import {
	useNotaryDirectoryQuery,
	type NotaryDirectoryEntry,
} from "@/features/appointments/api/appointments.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { RenReviewRequestForm } from "@/features/document-review/components/ren-review-request-form"

import { PROVINCES, type NotaryProfile } from "../lib/fixtures"
import { NotaryCard } from "./notary-card"
import { NotaryProfileSheet } from "./notary-profile-sheet"

const MAX_SLIDER_FEE = 1000
const FEE_STEP = 50
const ANY_PROVINCE = "any"

function mapDirectoryEntryToNotary(entry: NotaryDirectoryEntry): NotaryProfile {
	return {
		id: entry.id,
		firstName: entry.firstName,
		lastName: entry.lastName,
		email: entry.email,
		phone: "Hidden until booking",
		avatarUrl: entry.avatarUrl,
		npn: "Registered ENP",
		commissionArea: entry.province || entry.city || "Philippines",
		city: entry.city,
		province: entry.province,
		specializations: entry.specializations,
		legalSpecializations: entry.legalSpecializations ?? [],
		rating: entry.rating,
		reviewCount: entry.reviewCount,
		baseFee: entry.baseFee,
		availableModes: entry.availableModes.map(mode => (mode === "in_person" ? "in-person" : mode)),
		bio: "Registered ENP listed in the verified notary directory.",
		paymentCancellationPolicy: entry.paymentCancellationPolicy,
		yearsExperience: 0,
		isAvailable: entry.isOnline,
	}
}

export function NotaryDirectoryContent() {
	const [province, setProvince] = React.useState(ANY_PROVINCE)
	const [maxFee, setMaxFee] = React.useState(MAX_SLIDER_FEE)
	const profileQ = useAuthProfileMeQuery()
	const firmName = profileQ.data?.firmBranding?.name ?? null

	const [profileNotary, setProfileNotary] = React.useState<NotaryProfile | null>(null)
	const [profileOpen, setProfileOpen] = React.useState(false)
	const [bookingNotary, setBookingNotary] = React.useState<NotaryProfile | null>(null)
	const directoryQuery = useNotaryDirectoryQuery({
		maxBaseFee: maxFee < MAX_SLIDER_FEE ? maxFee : undefined,
	})

	const notaries = React.useMemo(
		() =>
			(directoryQuery.data ?? [])
				.filter(entry => {
					if (province === ANY_PROVINCE) return true
					return entry.province === province
				})
				.map(mapDirectoryEntryToNotary),
		[directoryQuery.data, province]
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
		setProvince(ANY_PROVINCE)
		setMaxFee(MAX_SLIDER_FEE)
	}

	const maxFeeLabel = maxFee >= MAX_SLIDER_FEE ? "Any" : `₱${maxFee.toLocaleString()}`

	return (
		<>
			<div className="space-y-4">
				<div className="bg-muted/40 rounded-lg border p-4">
					<div className="grid gap-4 sm:grid-cols-[minmax(11rem,12rem)_minmax(12rem,1fr)_auto] sm:items-end">
						<div className="space-y-1.5">
							<Label className="text-xs" htmlFor="notary-province-filter">
								Province / City
							</Label>
							<Select value={province} onValueChange={value => setProvince(value ?? ANY_PROVINCE)}>
								<SelectTrigger id="notary-province-filter" className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value={ANY_PROVINCE}>Any</SelectItem>
									{PROVINCES.map(p => (
										<SelectItem key={p} value={p}>
											{p}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>

						<div className="space-y-1.5">
							<Label className="text-xs" htmlFor="notary-max-fee-filter">
								Max Fee: {maxFeeLabel}
							</Label>
							<div className="flex h-8 items-center px-1">
								<Slider
									id="notary-max-fee-filter"
									min={0}
									max={MAX_SLIDER_FEE}
									step={FEE_STEP}
									value={[maxFee]}
									onValueChange={value => {
										const next = Array.isArray(value) ? value[0] : value
										setMaxFee(next ?? MAX_SLIDER_FEE)
									}}
									className="w-full"
								/>
							</div>
						</div>

						<Button variant="ghost" size="sm" className="h-8 self-end" onClick={clearFilters}>
							Clear Filters
						</Button>
					</div>
				</div>

				{directoryQuery.isPending ? (
					<LoadingState message="Loading registered ENPs..." />
				) : directoryQuery.isError ? (
					<ErrorState
						message="Could not fetch registered ENPs right now. Please try again."
						onRetry={() => void directoryQuery.refetch()}
					/>
				) : (
					<>
						<p className="text-muted-foreground text-sm">
							{notaries.length} registered ENP{notaries.length !== 1 ? "s" : ""} found
							{firmName ? ` at ${firmName}` : ""}
						</p>

						{notaries.length === 0 ? (
							<div className="text-muted-foreground rounded-lg border border-dashed p-12 text-center text-sm">
								No registered ENPs match your filters. Try adjusting your search criteria.
							</div>
						) : (
							<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
								{notaries.map(n => (
									<NotaryCard
										key={n.id}
										notary={n}
										onViewProfile={openProfile}
										onRequestAppointment={startBooking}
									/>
								))}
							</div>
						)}
					</>
				)}
			</div>

			{/* Profile sheet */}
			<NotaryProfileSheet
				notary={profileNotary}
				open={profileOpen}
				onOpenChange={setProfileOpen}
				onRequestAppointment={startBooking}
			/>

			<Dialog
				open={bookingNotary !== null}
				onOpenChange={open => !open && setBookingNotary(null)}
				disablePointerDismissal
			>
				<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
					<DialogHeader>
						<DialogTitle>Send document for review</DialogTitle>
						<DialogDescription>
							Choose remote (REN), in-person (IEN), or hybrid notarization, upload your document,
							and send it to the notary for validation.
						</DialogDescription>
					</DialogHeader>
					{bookingNotary && (
						<RenReviewRequestForm
							notary={bookingNotary}
							onCancel={() => setBookingNotary(null)}
							onSubmitted={() => setBookingNotary(null)}
						/>
					)}
				</DialogContent>
			</Dialog>
		</>
	)
}
