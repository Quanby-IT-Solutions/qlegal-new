"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Search01Icon, UserMultiple02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { ErrorState, LoadingState } from "@/core/components/shared-states"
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
import { useIsMobile } from "@/core/hooks/use-mobile"
import { getDirectoryLocation, getDirectoryLocationOptions } from "@/core/lib/directory-location"
import {
	selectAppointmentList,
	useAppointmentsQuery,
	useNotaryDirectoryQuery,
} from "@/features/appointments/api/appointments.hooks"
import { DocumentReviewLayoutToggle } from "@/features/document-review/components/document-review-layout-toggle"
import type { DocumentReviewLayout } from "@/features/document-review/lib/document-review-layout"
import { writeEnpClientInviteTarget } from "@/features/enp-client-invite/lib/enp-client-invite-target"
import { formatFullDateLabel } from "@/features/profile/lib/enp-sample-schedule"

import { findUnratedAppointmentForEnp } from "../lib/client-notary-ratings"
import {
	mapDirectoryEntryToFindNotary,
	readFindNotaryLayout,
	writeFindNotaryLayout,
	type FindNotaryLayout,
	type FindNotarySample,
} from "../lib/find-notary-sample"
import {
	buildSampleEndedAppointments,
	mergeSampleEndedSessionRefs,
	toSampleEndedSessionRefs,
} from "../lib/sample-ended-sessions"
import { FindNotaryCard } from "./find-notary-card"
import {
	FindNotaryProfileDialog,
	type FindNotaryDialogMode,
	type FindNotarySelectedSlot,
} from "./find-notary-profile-dialog"
import { RateNotaryDialog } from "./rate-notary-dialog"

const ANY_AREA = "any"
const ANY_MODE = "any"
const ANY_HISTORY = "any"

type SessionModeFilter = "any" | "remote" | "in_person" | "hybrid"
type HistoryFilter = "any" | "recent"

const SESSION_MODE_OPTIONS: { value: SessionModeFilter; label: string }[] = [
	{ value: ANY_MODE, label: "Any mode" },
	{ value: "remote", label: "Remote" },
	{ value: "in_person", label: "In-person" },
	{ value: "hybrid", label: "Hybrid" },
]

const HISTORY_OPTIONS: { value: HistoryFilter; label: string }[] = [
	{ value: ANY_HISTORY, label: "All lawyers" },
	{ value: "recent", label: "Recent sessions" },
]

export function FindNotaryContent() {
	const router = useRouter()
	const isMobile = useIsMobile()
	const [layout, setLayout] = React.useState<FindNotaryLayout>("grid")
	const [searchQuery, setSearchQuery] = React.useState("")
	const [areaFilter, setAreaFilter] = React.useState(ANY_AREA)
	const [modeFilter, setModeFilter] = React.useState<SessionModeFilter>(ANY_MODE)
	const [historyFilter, setHistoryFilter] = React.useState<HistoryFilter>(ANY_HISTORY)
	const [dialogNotary, setDialogNotary] = React.useState<FindNotarySample | null>(null)
	const [dialogMode, setDialogMode] = React.useState<FindNotaryDialogMode>("view")
	const [rateTarget, setRateTarget] = React.useState<{
		appointmentId: string
		enpId: string
		enpName: string
	} | null>(null)
	const [ratingTick, setRatingTick] = React.useState(0)

	// Same list as the public consultation directory: commissioned ENPs and lawyers.
	// `listing: "lawyers"` hides anyone who can already notarize, which is why this page was empty.
	const directoryQuery = useNotaryDirectoryQuery({ purpose: "consultation" })
	const endedAppointmentsQuery = useAppointmentsQuery({ status: "ended", page: 1, limit: 100 })

	React.useEffect(() => {
		setLayout(readFindNotaryLayout())
	}, [])

	const notaries = React.useMemo(
		() => (directoryQuery.data ?? []).map(mapDirectoryEntryToFindNotary),
		[directoryQuery.data]
	)

	const endedAppointments = React.useMemo(() => {
		const list = selectAppointmentList(endedAppointmentsQuery.data)
		const real = (list?.items ?? []).map(item => ({
			id: item.id,
			enpId: item.enpId,
			enpName: item.enpName,
			scheduledAt: item.scheduledAt,
		}))
		const samples = toSampleEndedSessionRefs(buildSampleEndedAppointments(notaries))
		return mergeSampleEndedSessionRefs(real, samples)
	}, [endedAppointmentsQuery.data, notaries])

	const recentEnpIds = React.useMemo(() => {
		return new Set(endedAppointments.map(item => item.enpId))
	}, [endedAppointments])

	const unratedAppointmentByEnp = React.useMemo(() => {
		void ratingTick
		const map = new Map<string, string>()
		for (const enpId of recentEnpIds) {
			const appointmentId = findUnratedAppointmentForEnp(enpId, endedAppointments)
			if (appointmentId) map.set(enpId, appointmentId)
		}
		return map
	}, [recentEnpIds, endedAppointments, ratingTick])

	const areaOptions = React.useMemo(() => getDirectoryLocationOptions(notaries), [notaries])
	const selectedAreaLabel =
		areaOptions.find(option => option.value === areaFilter)?.label ?? "All locations"

	const filteredNotaries = React.useMemo(() => {
		const q = searchQuery.trim().toLowerCase()
		const searchedLocation = getDirectoryLocation({ city: searchQuery })

		return notaries.filter(notary => {
			if (historyFilter === "recent" && !recentEnpIds.has(notary.id)) {
				return false
			}

			if (areaFilter !== ANY_AREA && getDirectoryLocation(notary)?.value !== areaFilter) {
				return false
			}

			if (modeFilter !== ANY_MODE && !notary.availableModes.includes(modeFilter)) {
				return false
			}

			if (!q) return true
			if (searchedLocation && getDirectoryLocation(notary)?.value === searchedLocation.value) {
				return true
			}

			return (
				notary.displayName.toLowerCase().includes(q) ||
				notary.city.toLowerCase().includes(q) ||
				notary.province.toLowerCase().includes(q) ||
				notary.commissionArea.toLowerCase().includes(q) ||
				notary.bio.toLowerCase().includes(q) ||
				notary.availabilityLabel.toLowerCase().includes(q)
			)
		})
	}, [notaries, searchQuery, areaFilter, modeFilter, historyFilter, recentEnpIds])

	const hasActiveFilters =
		searchQuery.trim().length > 0 ||
		areaFilter !== ANY_AREA ||
		modeFilter !== ANY_MODE ||
		historyFilter !== ANY_HISTORY

	const renderLayout: FindNotaryLayout = isMobile ? "list" : layout

	function handleLayoutChange(next: DocumentReviewLayout) {
		const mapped: FindNotaryLayout = next === "list" ? "list" : "grid"
		setLayout(mapped)
		writeFindNotaryLayout(mapped)
	}

	function clearFilters() {
		setSearchQuery("")
		setAreaFilter(ANY_AREA)
		setModeFilter(ANY_MODE)
		setHistoryFilter(ANY_HISTORY)
	}

	function openViewProfile(notary: FindNotarySample) {
		setDialogMode("view")
		setDialogNotary(notary)
	}

	function openBooking(notary: FindNotarySample) {
		setDialogMode("book")
		setDialogNotary(notary)
	}

	function openRate(notary: FindNotarySample) {
		const appointmentId = unratedAppointmentByEnp.get(notary.id)
		if (!appointmentId) {
			toast.message("No unrated finished session with this lawyer.")
			return
		}
		setRateTarget({
			appointmentId,
			enpId: notary.id,
			enpName: notary.displayName,
		})
	}

	function confirmBook(
		notary: FindNotarySample,
		slot: FindNotarySelectedSlot | null,
		durationMinutes: number
	) {
		if (!slot?.scheduledAtIso) {
			toast.error("Select an available time slot to book.")
			return
		}

		const target = {
			enpId: notary.id,
			enpDisplayName: notary.displayName,
		}
		writeEnpClientInviteTarget(target)

		const params = new URLSearchParams({
			service: "consultation",
			view: "uploads",
			enpId: target.enpId,
			enpName: target.enpDisplayName,
			upload: "1",
			scheduledAt: slot.scheduledAtIso,
			/** Find a Lawyer → consultation + REN only. */
			purpose: "consultation",
			mode: "remote",
			durationMinutes: String(durationMinutes),
		})
		toast.success(`Continuing with ${notary.displayName}`, {
			description: `${formatFullDateLabel(slot.date)} · ${slot.time} — remote video consultation.`,
		})
		router.push(`/book-appointments?${params.toString()}`)
	}

	return (
		<div className="space-y-4">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
				<div className="space-y-1">
					<h2 className="text-foreground flex items-center gap-2 text-lg font-semibold tracking-tight">
						<HugeiconsIcon
							icon={UserMultiple02Icon}
							strokeWidth={1.75}
							className="text-primary size-5"
							aria-hidden
						/>
						Featured Lawyers
					</h2>
					<p className="text-muted-foreground text-sm">
						Trusted lawyers available for consultation — book a remote session.
					</p>
				</div>
				<div className="flex items-center gap-2 self-end">
					{!directoryQuery.isPending && !directoryQuery.isError ? (
						<p className="text-muted-foreground hidden text-xs sm:block">
							{filteredNotaries.length}
							{hasActiveFilters ? ` of ${notaries.length}` : ""} lawyer
							{filteredNotaries.length === 1 ? "" : "s"}
						</p>
					) : null}
					<div className="hidden sm:block">
						<DocumentReviewLayoutToggle layout={layout} onChange={handleLayoutChange} />
					</div>
				</div>
			</div>

			<div className="bg-muted/40 space-y-3 rounded-lg border p-4">
				<div className="relative">
					<HugeiconsIcon
						icon={Search01Icon}
						strokeWidth={1.75}
						className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
						aria-hidden
					/>
					<Input
						value={searchQuery}
						onChange={event => setSearchQuery(event.target.value)}
						placeholder="Search by name, city, or area..."
						aria-label="Search lawyers"
						className="bg-background pl-9"
					/>
				</div>

				<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
					<div className="space-y-1.5">
						<Label className="text-xs" htmlFor="find-notary-area-filter">
							Location
						</Label>
						<Select value={areaFilter} onValueChange={value => setAreaFilter(value ?? ANY_AREA)}>
							<SelectTrigger
								id="find-notary-area-filter"
								className="bg-background w-full min-w-0"
								title={selectedAreaLabel}
							>
								<SelectValue className="min-w-0 truncate">{selectedAreaLabel}</SelectValue>
							</SelectTrigger>
							<SelectContent alignItemWithTrigger={false} className="max-h-80">
								<SelectItem value={ANY_AREA}>All locations</SelectItem>
								{areaOptions.map(area => (
									<SelectItem key={area.value} value={area.value}>
										<span className="min-w-0 whitespace-normal">{area.label}</span>
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>

					<div className="space-y-1.5">
						<Label className="text-xs" htmlFor="find-notary-mode-filter">
							Session mode
						</Label>
						<Select
							value={modeFilter}
							onValueChange={value =>
								setModeFilter((value as SessionModeFilter | null) ?? ANY_MODE)
							}
						>
							<SelectTrigger id="find-notary-mode-filter" className="bg-background w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{SESSION_MODE_OPTIONS.map(option => (
									<SelectItem key={option.value} value={option.value}>
										{option.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>

					<div className="space-y-1.5">
						<Label className="text-xs" htmlFor="find-notary-history-filter">
							History
						</Label>
						<Select
							value={historyFilter}
							onValueChange={value =>
								setHistoryFilter((value as HistoryFilter | null) ?? ANY_HISTORY)
							}
						>
							<SelectTrigger id="find-notary-history-filter" className="bg-background w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{HISTORY_OPTIONS.map(option => (
									<SelectItem key={option.value} value={option.value}>
										{option.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>

					<Button
						type="button"
						variant="ghost"
						size="sm"
						className="h-8 self-end"
						disabled={!hasActiveFilters}
						onClick={clearFilters}
					>
						Clear filters
					</Button>
				</div>
			</div>

			{directoryQuery.isPending ? (
				<LoadingState message="Loading lawyers..." />
			) : directoryQuery.isError ? (
				<ErrorState
					message="Could not load lawyers right now."
					onRetry={() => void directoryQuery.refetch()}
				/>
			) : notaries.length === 0 ? (
				<div className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">
					No lawyers are available right now.
				</div>
			) : filteredNotaries.length === 0 ? (
				<div className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">
					{historyFilter === "recent"
						? "No finished consultation sessions match this list yet."
						: "No lawyers match your search or filters."}{" "}
					<button
						type="button"
						className="text-primary underline-offset-2 hover:underline"
						onClick={clearFilters}
					>
						Clear filters
					</button>
				</div>
			) : (
				<div
					className={
						renderLayout === "grid"
							? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
							: "flex flex-col gap-3"
					}
				>
					{filteredNotaries.map(notary => {
						const isRecent = recentEnpIds.has(notary.id)
						const canRate = unratedAppointmentByEnp.has(notary.id)

						return (
							<FindNotaryCard
								key={notary.id}
								notary={notary}
								layout={renderLayout}
								isRecent={isRecent}
								canRate={canRate}
								onViewProfile={openViewProfile}
								onBook={openBooking}
								onRate={openRate}
							/>
						)
					})}
				</div>
			)}

			<FindNotaryProfileDialog
				notary={dialogNotary}
				mode={dialogMode}
				open={dialogNotary !== null}
				onOpenChange={open => {
					if (!open) setDialogNotary(null)
				}}
				onModeChange={setDialogMode}
				onConfirmBook={confirmBook}
			/>

			{rateTarget ? (
				<RateNotaryDialog
					open
					onOpenChange={open => {
						if (!open) setRateTarget(null)
					}}
					appointmentId={rateTarget.appointmentId}
					enpId={rateTarget.enpId}
					enpName={rateTarget.enpName}
					onRated={() => setRatingTick(tick => tick + 1)}
				/>
			) : null}
		</div>
	)
}
