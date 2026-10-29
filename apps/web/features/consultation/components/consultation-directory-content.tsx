"use client"

import * as React from "react"
import type { Route } from "next"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { InformationCircleIcon, Search01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { NotaryDirectoryEntry } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { ErrorState } from "@/core/components/shared-states"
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
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	formatDirectoryLocation,
	getDirectoryLocation,
	getDirectoryLocationOptions,
} from "@/core/lib/directory-location"
import { cn } from "@/core/lib/utils"
import { useNotaryDirectoryQuery } from "@/features/appointments/api/appointments.hooks"
import { AppointmentsListPagination } from "@/features/appointments/components/appointments-list-pagination"
import type { BookingPurpose } from "@/features/consultation/lib/consultation-booking"

import {
	ConsultationBookingDialog,
	type ConsultationBookingSelection,
} from "./consultation-booking-dialog"
import { ConsultationChatDialog, type ConsultationChatPeer } from "./consultation-chat-dialog"
import {
	ConsultationLawyerCard,
	lawyerDisplayName,
	type ConsultationProfessionalKind,
} from "./consultation-lawyer-card"
import type { ConsultationSlotSelection } from "./consultation-schedule-grid"

const ANY = "any"
const DIRECTORY_PAGE_SIZE_OPTIONS = [5, 10, 20, 50]

type SortOption = "recommended" | "rating" | "name"
type KindFilter = typeof ANY | ConsultationProfessionalKind

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
	{ value: "recommended", label: "Recommended" },
	{ value: "rating", label: "Highest rated" },
	{ value: "name", label: "Name (A–Z)" },
]

const KIND_OPTIONS: { value: KindFilter; label: string }[] = [
	{ value: ANY, label: "All" },
	{ value: "lawyer", label: "Lawyers" },
	{ value: "enp", label: "ENPs" },
]

const TRIGGER_CLASS = "bg-background h-10 w-full min-w-0 rounded-lg px-3"
const VALUE_CLASS = "min-w-0 truncate"

function uniqueSorted(values: Iterable<string>): string[] {
	return [...new Set([...values].map(v => v.trim()).filter(Boolean))].toSorted((a, b) =>
		a.localeCompare(b)
	)
}

function matchesSpecialization(entry: NotaryDirectoryEntry, value: string): boolean {
	if (value === ANY) return true
	return (entry.legalSpecializations ?? []).some(item => item.trim() === value)
}

function FilterField({
	id,
	label,
	className,
	children,
}: {
	id: string
	label: string
	className?: string
	children: React.ReactNode
}) {
	return (
		<div className={className}>
			<Label htmlFor={id} className="text-muted-foreground mb-1.5 text-xs font-medium">
				{label}
			</Label>
			{children}
		</div>
	)
}

function compareLawyers(sort: SortOption) {
	return (a: NotaryDirectoryEntry, b: NotaryDirectoryEntry) => {
		if (sort === "name") return lawyerDisplayName(a).localeCompare(lawyerDisplayName(b))
		if (sort === "rating") return b.rating - a.rating || b.reviewCount - a.reviewCount
		return Number(b.isOnline) - Number(a.isOnline) || b.rating - a.rating
	}
}

export function ConsultationDirectoryContent({
	isLoggedIn,
	purpose = "consultation",
	embedded = false,
}: {
	isLoggedIn: boolean
	purpose?: BookingPurpose
	/** Dashboard transactions tab: drop the public-page spacing and page title size. */
	embedded?: boolean
}) {
	const isNotarization = purpose === "notarization"
	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const chatParam = searchParams.get("chat")?.trim() ?? ""
	const allQuery = useNotaryDirectoryQuery({ purpose })
	const lawyersQuery = useNotaryDirectoryQuery({ listing: "lawyers", purpose })
	const [search, setSearch] = React.useState("")
	const [specialization, setSpecialization] = React.useState(ANY)
	const [kind, setKind] = React.useState<KindFilter>(ANY)
	const [region, setRegion] = React.useState(ANY)
	const [sort, setSort] = React.useState<SortOption>("recommended")
	const [page, setPage] = React.useState(1)
	const [pageSize, setPageSize] = React.useState(5)
	const [selection, setSelection] = React.useState<ConsultationBookingSelection | null>(null)
	const [chatPeer, setChatPeer] = React.useState<ConsultationChatPeer | null>(null)

	const lawyers = React.useMemo(() => allQuery.data ?? [], [allQuery.data])
	const lawyerIds = React.useMemo(
		() => new Set((lawyersQuery.data ?? []).map(entry => entry.id)),
		[lawyersQuery.data]
	)
	const kindOf = React.useCallback(
		(entry: NotaryDirectoryEntry): ConsultationProfessionalKind =>
			lawyerIds.has(entry.id) ? "lawyer" : "enp",
		[lawyerIds]
	)

	const specializationOptions = React.useMemo(
		() => uniqueSorted(lawyers.flatMap(l => l.legalSpecializations ?? [])),
		[lawyers]
	)
	const regionOptions = React.useMemo(() => getDirectoryLocationOptions(lawyers), [lawyers])
	const selectedRegionLabel =
		regionOptions.find(option => option.value === region)?.label ?? "All locations"

	const filtered = React.useMemo(() => {
		const q = search.trim().toLowerCase()
		const searchedLocation = getDirectoryLocation({ city: search })
		return lawyers
			.filter(lawyer => {
				const lawyerKind = kindOf(lawyer)
				if (isNotarization && lawyerKind !== "enp") return false
				if (!isNotarization && kind !== ANY && lawyerKind !== kind) return false
				if (!matchesSpecialization(lawyer, specialization)) return false
				if (region !== ANY && getDirectoryLocation(lawyer)?.value !== region) {
					return false
				}
				if (!q) return true
				if (searchedLocation && getDirectoryLocation(lawyer)?.value === searchedLocation.value) {
					return true
				}
				return [
					lawyerDisplayName(lawyer),
					lawyer.city,
					lawyer.province,
					formatDirectoryLocation(lawyer),
					...(lawyer.legalSpecializations ?? []),
				].some(value => value?.toLowerCase().includes(q))
			})
			.toSorted(compareLawyers(sort))
	}, [lawyers, kindOf, search, kind, specialization, region, sort, isNotarization])
	const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
	const currentPage = Math.min(page, totalPages)
	const paginatedLawyers = React.useMemo(() => {
		const start = (currentPage - 1) * pageSize
		return filtered.slice(start, start + pageSize)
	}, [filtered, currentPage, pageSize])

	/**
	 * `?chat=<id>` is where sign-in sends someone who pressed "Chat with me" as a
	 * guest. Reopen the modal on the professional they picked, then drop the param
	 * so a reload or a back-navigation does not reopen it.
	 */
	const consumedChatParamRef = React.useRef("")
	React.useEffect(() => {
		if (!chatParam || !isLoggedIn) return
		if (consumedChatParamRef.current === chatParam) return
		if (allQuery.isPending || lawyersQuery.isPending) return

		consumedChatParamRef.current = chatParam
		const entry = lawyers.find(professional => professional.id === chatParam)
		setChatPeer({
			id: chatParam,
			name: entry ? lawyerDisplayName(entry) : "Profile",
			kind: entry ? kindOf(entry) : "enp",
		})

		const next = new URLSearchParams(searchParams.toString())
		next.delete("chat")
		const query = next.toString()
		router.replace((query ? `${pathname}?${query}` : pathname) as Route, { scroll: false })
	}, [
		allQuery.isPending,
		chatParam,
		isLoggedIn,
		kindOf,
		lawyers,
		lawyersQuery.isPending,
		pathname,
		router,
		searchParams,
	])

	React.useEffect(() => {
		setPage(1)
	}, [search, specialization, kind, region, sort])
	React.useEffect(() => {
		if (page > totalPages) setPage(totalPages)
	}, [page, totalPages])

	const hasFilters =
		search.trim() !== "" ||
		specialization !== ANY ||
		(!isNotarization && kind !== ANY) ||
		region !== ANY
	const isPending = allQuery.isPending || lawyersQuery.isPending
	const isError = allQuery.isError || lawyersQuery.isError

	function clearFilters() {
		setSearch("")
		setSpecialization(ANY)
		setKind(ANY)
		setRegion(ANY)
	}

	function handleSelectSlot(lawyer: NotaryDirectoryEntry, slot: ConsultationSlotSelection) {
		setSelection({ ...slot, enpId: lawyer.id, enpDisplayName: lawyerDisplayName(lawyer) })
	}

	const Title = embedded ? "h2" : "h1"

	return (
		<div
			className={
				embedded
					? "w-full space-y-6"
					: "mx-auto w-full max-w-6xl space-y-6 px-4 pt-28 pb-16 sm:px-6 lg:px-8"
			}
		>
			<div className={embedded ? "space-y-1" : "space-y-2 text-center"}>
				<Title
					className={
						embedded
							? "text-foreground text-xl font-semibold tracking-tight"
							: "text-foreground text-2xl font-semibold tracking-tight sm:text-3xl"
					}
				>
					{isNotarization
						? "Find an ENP in the Philippines"
						: "Book a consultation in the Philippines"}
				</Title>
				<p className="text-muted-foreground text-sm sm:text-base">
					{isNotarization
						? "Select an electronic notary and choose an available time slot to schedule your remote notarization."
						: "Browse verified lawyers, choose your preferred legal professional, and book an available time slot for a convenient online consultation."}
				</p>
			</div>

			<aside
				aria-labelledby="consultation-notice-title"
				className={cn(
					"mx-auto flex w-full max-w-5xl items-start gap-3 rounded-2xl border p-4 text-left sm:gap-4 sm:p-5",
					isNotarization
						? "border-yellow-300 bg-yellow-50 text-yellow-900 dark:border-yellow-700/60 dark:bg-yellow-950/30 dark:text-yellow-200"
						: "border-green-300 bg-green-50 text-green-900 dark:border-green-700/60 dark:bg-green-950/30 dark:text-green-200"
				)}
			>
				<div
					className={cn(
						"flex size-9 shrink-0 items-center justify-center rounded-xl shadow-sm ring-1 sm:size-10",
						isNotarization
							? "bg-yellow-100 text-yellow-800 ring-yellow-300/60 dark:bg-yellow-900/40 dark:text-yellow-300 dark:ring-yellow-700/60"
							: "bg-green-100 text-green-800 ring-green-300/60 dark:bg-green-900/40 dark:text-green-300 dark:ring-green-700/60"
					)}
				>
					<HugeiconsIcon
						icon={InformationCircleIcon}
						strokeWidth={1.75}
						className="size-5"
						aria-hidden
					/>
				</div>
				<div className="min-w-0 space-y-1">
					<h2 id="consultation-notice-title" className="text-sm font-semibold">
						{isNotarization ? "Important Notice" : "Online Legal Consultation—Anywhere, Anytime!"}
					</h2>
					<p className="text-sm leading-relaxed">
						{isNotarization
							? "Electronic notarization is currently available nationwide within the Philippines. Please wait for the official announcement from the Supreme Court of the Philippines regarding its availability for transactions abroad. Thank you for your understanding."
							: `Access legal consultation from anywhere in the Philippines or abroad. Choose from the lawyers listed below and connect with a legal professional for convenient online consultation through ${brand.name}.`}
					</p>
				</div>
			</aside>

			<div className="bg-card border-border/70 mx-auto max-w-5xl space-y-4 rounded-2xl border p-4 shadow-sm sm:p-5">
				<div className="relative">
					<HugeiconsIcon
						icon={Search01Icon}
						strokeWidth={1.75}
						className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
						aria-hidden
					/>
					<Input
						value={search}
						onChange={event => setSearch(event.target.value)}
						placeholder="Search by name, city, or area of law…"
						aria-label={isNotarization ? "Search ENPs" : "Search lawyers and ENPs"}
						className="bg-background h-11 rounded-lg pl-10"
					/>
				</div>

				{!isNotarization ? (
					<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
						<p id="consultation-kind-label" className="text-muted-foreground text-xs font-medium">
							Professional
						</p>
						<div
							role="group"
							aria-labelledby="consultation-kind-label"
							className="bg-muted inline-flex w-full rounded-lg p-1 sm:w-auto"
						>
							{KIND_OPTIONS.map(option => {
								const selected = kind === option.value
								return (
									<button
										key={option.value}
										type="button"
										aria-pressed={selected}
										onClick={() => setKind(option.value)}
										className={cn(
											"h-9 min-w-0 flex-1 rounded-md px-3 text-sm font-medium transition-colors sm:flex-none sm:px-4",
											selected
												? "bg-background text-foreground shadow-sm"
												: "text-muted-foreground hover:text-foreground"
										)}
									>
										{option.label}
									</button>
								)
							})}
						</div>
					</div>
				) : null}

				<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
					<FilterField id="consultation-specialization" label="Specialization">
						<Select value={specialization} onValueChange={value => setSpecialization(value ?? ANY)}>
							<SelectTrigger id="consultation-specialization" className={TRIGGER_CLASS}>
								<SelectValue className={VALUE_CLASS}>
									{(value: string) => (value === ANY ? "All specializations" : value)}
								</SelectValue>
							</SelectTrigger>
							<SelectContent alignItemWithTrigger={false} className="max-h-80">
								<SelectItem value={ANY}>All specializations</SelectItem>
								{specializationOptions.map(option => (
									<SelectItem key={option} value={option}>
										{option}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</FilterField>

					<FilterField id="consultation-region" label="Location">
						<Select value={region} onValueChange={value => setRegion(value ?? ANY)}>
							<SelectTrigger
								id="consultation-region"
								className={TRIGGER_CLASS}
								title={selectedRegionLabel}
							>
								<SelectValue className={VALUE_CLASS}>{selectedRegionLabel}</SelectValue>
							</SelectTrigger>
							<SelectContent alignItemWithTrigger={false} className="max-h-80">
								<SelectItem value={ANY}>All locations</SelectItem>
								{regionOptions.map(option => (
									<SelectItem key={option.value} value={option.value}>
										<span className="min-w-0 whitespace-normal">{option.label}</span>
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</FilterField>

					<FilterField id="consultation-sort" label="Sort by">
						<Select
							value={sort}
							onValueChange={value => setSort((value as SortOption | null) ?? "recommended")}
						>
							<SelectTrigger id="consultation-sort" className={TRIGGER_CLASS}>
								<SelectValue className={VALUE_CLASS}>
									{(value: SortOption) =>
										SORT_OPTIONS.find(option => option.value === value)?.label ?? "Recommended"
									}
								</SelectValue>
							</SelectTrigger>
							<SelectContent alignItemWithTrigger={false}>
								{SORT_OPTIONS.map(option => (
									<SelectItem key={option.value} value={option.value}>
										{option.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</FilterField>
				</div>

				{hasFilters ? (
					<div className="flex justify-end">
						<Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
							Clear filters
						</Button>
					</div>
				) : null}
			</div>

			{isPending ? (
				<div className="space-y-4">
					{Array.from({ length: 3 }, (_, index) => (
						<Skeleton key={index} className="h-56 rounded-2xl" />
					))}
				</div>
			) : isError ? (
				<ErrorState
					message={
						isNotarization ? "Could not load ENPs right now." : "Could not load lawyers right now."
					}
					onRetry={() => {
						void allQuery.refetch()
						void lawyersQuery.refetch()
					}}
				/>
			) : (
				<>
					<div className="text-muted-foreground space-y-1 text-center text-sm">
						<p>
							We&apos;ve found{" "}
							<span className="text-foreground font-semibold">{filtered.length}</span>{" "}
							{isNotarization ? "ENP" : "professional"}
							{filtered.length === 1 ? "" : "s"} available for{" "}
							{isNotarization ? "remote notarization" : "online consultation"}.
						</p>
						<p className="text-xs">
							Times are shown in each {isNotarization ? "ENP" : "professional"}&apos;s timezone.
						</p>
					</div>

					{filtered.length === 0 ? (
						<div className="text-muted-foreground rounded-2xl border border-dashed p-10 text-center text-sm">
							{isNotarization
								? "No ENPs match your filters or are available right now."
								: lawyers.length === 0
									? "No professionals are available for consultation right now."
									: "No professionals match your filters."}
							{hasFilters ? (
								<Button type="button" variant="link" size="sm" onClick={clearFilters}>
									Clear filters
								</Button>
							) : null}
						</div>
					) : (
						<>
							<div className="space-y-4">
								{paginatedLawyers.map(lawyer => (
									<ConsultationLawyerCard
										key={lawyer.id}
										lawyer={lawyer}
										kind={kindOf(lawyer)}
										purpose={purpose}
										onSelectSlot={handleSelectSlot}
										onChat={(professional, professionalKind) =>
											setChatPeer({
												id: professional.id,
												name: lawyerDisplayName(professional),
												kind: professionalKind,
											})
										}
									/>
								))}
							</div>
							<AppointmentsListPagination
								page={currentPage}
								limit={pageSize}
								totalPages={totalPages}
								total={filtered.length}
								onPageChange={setPage}
								pageSizeOptions={DIRECTORY_PAGE_SIZE_OPTIONS}
								onLimitChange={limit => {
									setPageSize(limit)
									setPage(1)
								}}
							/>
						</>
					)}
				</>
			)}

			{isLoggedIn ? (
				<ConsultationChatDialog peer={chatPeer} onClose={() => setChatPeer(null)} />
			) : null}

			<ConsultationBookingDialog
				selection={selection}
				isLoggedIn={isLoggedIn}
				purpose={purpose}
				onOpenChange={open => {
					if (!open) setSelection(null)
				}}
			/>
		</div>
	)
}
