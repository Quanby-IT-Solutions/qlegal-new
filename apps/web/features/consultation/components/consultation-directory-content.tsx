"use client"

import * as React from "react"
import { Search01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { NotaryDirectoryEntry } from "@repo/contracts"

import { ErrorState } from "@/core/components/shared-states"
import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Skeleton } from "@/core/components/ui/skeleton"
import { useNotaryDirectoryQuery } from "@/features/appointments/api/appointments.hooks"

import {
	ConsultationBookingDialog,
	type ConsultationBookingSelection,
} from "./consultation-booking-dialog"
import { ConsultationLawyerCard, lawyerDisplayName } from "./consultation-lawyer-card"
import type { ConsultationSlotSelection } from "./consultation-schedule-grid"

const ANY = "any"

type SortOption = "recommended" | "rating" | "name"

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
	{ value: "recommended", label: "Recommended" },
	{ value: "rating", label: "Highest rated" },
	{ value: "name", label: "Name (A–Z)" },
]

function uniqueSorted(values: Iterable<string>): string[] {
	return [...new Set([...values].map(v => v.trim()).filter(Boolean))].toSorted((a, b) =>
		a.localeCompare(b)
	)
}

function compareLawyers(sort: SortOption) {
	return (a: NotaryDirectoryEntry, b: NotaryDirectoryEntry) => {
		if (sort === "name") return lawyerDisplayName(a).localeCompare(lawyerDisplayName(b))
		if (sort === "rating") return b.rating - a.rating || b.reviewCount - a.reviewCount
		return Number(b.isOnline) - Number(a.isOnline) || b.rating - a.rating
	}
}

export function ConsultationDirectoryContent({ isLoggedIn }: { isLoggedIn: boolean }) {
	const directoryQuery = useNotaryDirectoryQuery({ listing: "lawyers" })
	const [search, setSearch] = React.useState("")
	const [practiceArea, setPracticeArea] = React.useState(ANY)
	const [region, setRegion] = React.useState(ANY)
	const [sort, setSort] = React.useState<SortOption>("recommended")
	const [selection, setSelection] = React.useState<ConsultationBookingSelection | null>(null)

	const lawyers = React.useMemo(() => directoryQuery.data ?? [], [directoryQuery.data])

	const practiceAreaOptions = React.useMemo(
		() => uniqueSorted(lawyers.flatMap(l => l.legalSpecializations ?? [])),
		[lawyers]
	)
	const regionOptions = React.useMemo(
		() => uniqueSorted(lawyers.flatMap(l => [l.province, l.city])),
		[lawyers]
	)

	const filtered = React.useMemo(() => {
		const q = search.trim().toLowerCase()
		return lawyers
			.filter(lawyer => {
				if (practiceArea !== ANY && !(lawyer.legalSpecializations ?? []).includes(practiceArea)) {
					return false
				}
				if (region !== ANY && lawyer.province !== region && lawyer.city !== region) {
					return false
				}
				if (!q) return true
				return [
					lawyerDisplayName(lawyer),
					lawyer.city,
					lawyer.province,
					...(lawyer.legalSpecializations ?? []),
				].some(value => value?.toLowerCase().includes(q))
			})
			.toSorted(compareLawyers(sort))
	}, [lawyers, search, practiceArea, region, sort])

	const hasFilters = search.trim() !== "" || practiceArea !== ANY || region !== ANY

	function clearFilters() {
		setSearch("")
		setPracticeArea(ANY)
		setRegion(ANY)
	}

	function handleSelectSlot(lawyer: NotaryDirectoryEntry, slot: ConsultationSlotSelection) {
		setSelection({ ...slot, enpId: lawyer.id, enpDisplayName: lawyerDisplayName(lawyer) })
	}

	return (
		<div className="mx-auto w-full max-w-6xl space-y-6 px-4 pt-28 pb-16 sm:px-6 lg:px-8">
			<div className="space-y-2 text-center">
				<h1 className="text-foreground text-2xl font-semibold tracking-tight sm:text-3xl">
					Find Lawyers and Attorneys in the Philippines
				</h1>
				<p className="text-muted-foreground text-sm sm:text-base">
					Pick a lawyer and an open time slot to book a remote consultation.
				</p>
			</div>

			<div className="mx-auto grid max-w-4xl gap-3 sm:grid-cols-2 lg:grid-cols-4">
				<div className="relative sm:col-span-2 lg:col-span-1">
					<HugeiconsIcon
						icon={Search01Icon}
						strokeWidth={1.75}
						className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
						aria-hidden
					/>
					<Input
						value={search}
						onChange={event => setSearch(event.target.value)}
						placeholder="Search lawyers…"
						aria-label="Search lawyers"
						className="bg-background h-10 rounded-full pl-9"
					/>
				</div>
				<Select value={practiceArea} onValueChange={value => setPracticeArea(value ?? ANY)}>
					<SelectTrigger
						aria-label="What do you need help with?"
						className="bg-background h-10 w-full rounded-full"
					>
						<SelectValue>{(value: string) => (value === ANY ? "What do you need help with?" : value)}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={ANY}>What do you need help with?</SelectItem>
						{practiceAreaOptions.map(option => (
							<SelectItem key={option} value={option}>
								{option}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<Select value={region} onValueChange={value => setRegion(value ?? ANY)}>
					<SelectTrigger aria-label="Region" className="bg-background h-10 w-full rounded-full">
						<SelectValue>{(value: string) => (value === ANY ? "All regions" : value)}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={ANY}>All regions</SelectItem>
						{regionOptions.map(option => (
							<SelectItem key={option} value={option}>
								{option}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<Select
					value={sort}
					onValueChange={value => setSort((value as SortOption | null) ?? "recommended")}
				>
					<SelectTrigger aria-label="Sort by" className="bg-background h-10 w-full rounded-full">
						<SelectValue>{(value: SortOption) => SORT_OPTIONS.find(option => option.value === value)?.label ?? "Sort by"}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{SORT_OPTIONS.map(option => (
							<SelectItem key={option.value} value={option.value}>
								{option.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>

			{directoryQuery.isPending ? (
				<div className="space-y-4">
					{Array.from({ length: 3 }, (_, index) => (
						<Skeleton key={index} className="h-56 rounded-2xl" />
					))}
				</div>
			) : directoryQuery.isError ? (
				<ErrorState
					message="Could not load lawyers right now."
					onRetry={() => void directoryQuery.refetch()}
				/>
			) : (
				<>
					<div className="text-muted-foreground space-y-1 text-center text-sm">
						<p>
							We&apos;ve found <span className="text-foreground font-semibold">{filtered.length}</span>{" "}
							lawyer{filtered.length === 1 ? "" : "s"} available for online consultation.
						</p>
						<p className="text-xs">Times are shown in each lawyer&apos;s timezone.</p>
					</div>

					{filtered.length === 0 ? (
						<div className="text-muted-foreground rounded-2xl border border-dashed p-10 text-center text-sm">
							{lawyers.length === 0
								? "No lawyers are available for consultation right now."
								: "No lawyers match your filters."}
							{hasFilters ? (
								<Button type="button" variant="link" size="sm" onClick={clearFilters}>
									Clear filters
								</Button>
							) : null}
						</div>
					) : (
						<div className="space-y-4">
							{filtered.map(lawyer => (
								<ConsultationLawyerCard
									key={lawyer.id}
									lawyer={lawyer}
									onSelectSlot={handleSelectSlot}
								/>
							))}
						</div>
					)}
				</>
			)}

			<ConsultationBookingDialog
				selection={selection}
				isLoggedIn={isLoggedIn}
				onOpenChange={open => {
					if (!open) setSelection(null)
				}}
			/>
		</div>
	)
}
