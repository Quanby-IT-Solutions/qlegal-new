"use client"

import * as React from "react"
import { toast } from "sonner"
import type { Route } from "next"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
	Cancel01Icon,
	FilterHorizontalFreeIcons,
	HelpCircleFreeIcons,
	Search01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	CONSULTATION_DURATION_STEP_MINUTES,
	CONSULTATION_RATE_PHP_PER_STEP,
	type NotaryDirectoryEntry,
} from "@repo/contracts"

import { ErrorState } from "@/core/components/shared-states"
import {
	AlertDialog,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Skeleton } from "@/core/components/ui/skeleton"
import { getDirectoryLocation, getDirectoryLocationOptions } from "@/core/lib/directory-location"
import { cn } from "@/core/lib/utils"
import { useNotaryDirectoryQuery } from "@/features/appointments/api/appointments.hooks"
import { AppointmentsListPagination } from "@/features/appointments/components/appointments-list-pagination"
import type { BookingPurpose } from "@/features/consultation/lib/consultation-booking"
import { matchesDirectoryNameSearch } from "@/features/consultation/lib/directory-name-search"
import {
	enterpriseChipOptions,
	enterpriseGroupName,
	groupByEnterprise,
	orderByEnterprise,
} from "@/features/consultation/lib/enterprise-pool-groups"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

import { directoryRotationSeed, rotationRanks } from "../lib/directory-rotation"
import { writeEnpClientInviteTarget } from "@/features/enp-client-invite/lib/enp-client-invite-target"
import { consultationBookingHref } from "../lib/consultation-booking"
import {
	NOTARIZATION_WITHDRAWN_MESSAGE,
	readNotarizationAvailability,
} from "../lib/notarization-availability"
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

type SortOption = "recommended" | "name"

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
	{ value: "recommended", label: "Recommended" },
	{ value: "name", label: "Name (A–Z)" },
]

const TRIGGER_CLASS = "bg-background h-11! w-full min-w-0 rounded-lg px-3"
const VALUE_CLASS = "min-w-0 truncate"

function uniqueSorted(values: Iterable<string>): string[] {
	return [...new Set([...values].map(v => v.trim()).filter(Boolean))].toSorted((a, b) =>
		a.localeCompare(b)
	)
}

function matchesSpecialization(entry: NotaryDirectoryEntry, values: string[]): boolean {
	if (values.length === 0) return true
	return values.some(value =>
		(entry.legalSpecializations ?? []).some(item => item.trim() === value)
	)
}

const CONSULTATION_INTRO = `Browse the list of available lawyers, select your preferred lawyer and their field of specialization, and choose a convenient appointment slot.`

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
		<div className={cn("min-w-0", className)}>
			<Label htmlFor={id} className="text-muted-foreground mb-1.5 text-xs font-medium">
				{label}
			</Label>
			{children}
		</div>
	)
}

/**
 * Every branch ends in the rotation, never in the order the query happened to return.
 *
 * There is no rating sort because there are no ratings: the directory returns zero for
 * everyone until reviews are stored server-side, and a dropdown option that sorts a column
 * of zeros is a control that does nothing. See `directory-rotation` for why the tiebreaker
 * is a shuffle and not a ranking.
 */
function compareLawyers(sort: SortOption, rank: Map<string, number>) {
	const rotation = (a: NotaryDirectoryEntry, b: NotaryDirectoryEntry) =>
		(rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0)
	return (a: NotaryDirectoryEntry, b: NotaryDirectoryEntry) => {
		if (sort === "name") {
			return lawyerDisplayName(a).localeCompare(lawyerDisplayName(b)) || rotation(a, b)
		}
		return Number(b.isOnline) - Number(a.isOnline) || rotation(a, b)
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
	const profileQ = useAuthProfileMeQuery(undefined, { enabled: isLoggedIn && isNotarization })
	/** T-014 §8.1: a client in the firm workspace sees their enterprise's pool, grouped. */
	const firmView = isLoggedIn && isNotarization && profileQ.data?.activeContext === "firm"
	const ownEnterpriseName = firmView
		? (profileQ.data?.availableContexts?.firm?.name ?? profileQ.data?.firmBranding?.name ?? null)
		: null
	const [enterpriseChip, setEnterpriseChip] = React.useState<string | null>(null)
	/** Fixed per mount: re-reading it would reshuffle the list under whoever is reading. */
	const [rotationSeed] = React.useState(directoryRotationSeed)
	const [search, setSearch] = React.useState("")
	const [specializations, setSpecializations] = React.useState<string[]>([])
	const [region, setRegion] = React.useState(ANY)
	const [sort, setSort] = React.useState<SortOption>("recommended")
	const [page, setPage] = React.useState(1)
	const [pageSize, setPageSize] = React.useState(5)
	const [selection, setSelection] = React.useState<ConsultationBookingSelection | null>(null)
	const [chatPeer, setChatPeer] = React.useState<ConsultationChatPeer | null>(null)

	const lawyers = React.useMemo(() => allQuery.data ?? [], [allQuery.data])
	/**
	 * The backend decides ENP vs Lawyer (approved commission certificate). Anything without
	 * an explicit `enp` is treated as a Lawyer so nobody is shown as able to notarize by mistake.
	 */
	const kindOf = React.useCallback(
		(entry: NotaryDirectoryEntry): ConsultationProfessionalKind =>
			entry.kind === "enp" ? "enp" : "lawyer",
		[]
	)

	const specializationOptions = React.useMemo(
		() => uniqueSorted(lawyers.flatMap(l => l.legalSpecializations ?? [])),
		[lawyers]
	)
	const regionOptions = React.useMemo(() => getDirectoryLocationOptions(lawyers), [lawyers])
	const selectedRegionLabel =
		regionOptions.find(option => option.value === region)?.label ?? "All locations"
	const selectedSpecializationLabel =
		specializations.length === 0
			? "All specializations"
			: specializations.length === 1
				? specializations[0]
				: `${specializations.length} selected`

	const filtered = React.useMemo(() => {
		const q = search.trim().toLowerCase()
		const rank = rotationRanks(
			lawyers.map(lawyer => lawyer.id),
			rotationSeed
		)
		return lawyers
			.filter(lawyer => {
				const lawyerKind = kindOf(lawyer)
				if (isNotarization && lawyerKind !== "enp") return false
				if (!matchesSpecialization(lawyer, specializations)) return false
				if (region !== ANY && getDirectoryLocation(lawyer)?.value !== region) {
					return false
				}
				if (!q) return true
				// Name only — Labor Law practice is filtered via Specialization, not this search.
				return matchesDirectoryNameSearch(lawyer, q)
			})
			.toSorted(compareLawyers(sort, rank))
	}, [lawyers, kindOf, search, specializations, region, sort, isNotarization, rotationSeed])
	const enterpriseChips = React.useMemo(
		() =>
			firmView
				? enterpriseChipOptions(
						lawyers.filter(lawyer => kindOf(lawyer) === "enp"),
						ownEnterpriseName
					)
				: [],
		[firmView, lawyers, kindOf, ownEnterpriseName]
	)
	const visible = React.useMemo(() => {
		if (!firmView) return filtered
		const scoped = enterpriseChip
			? filtered.filter(lawyer => enterpriseGroupName(lawyer) === enterpriseChip)
			: filtered
		return orderByEnterprise(scoped, ownEnterpriseName)
	}, [firmView, filtered, enterpriseChip, ownEnterpriseName])
	const groupTotals = React.useMemo(() => {
		const totals = new Map<string, number>()
		for (const lawyer of visible) {
			const name = enterpriseGroupName(lawyer)
			totals.set(name, (totals.get(name) ?? 0) + 1)
		}
		return totals
	}, [visible])
	const activeDirectoryCount = React.useMemo(
		() => lawyers.filter(lawyer => kindOf(lawyer) === (isNotarization ? "enp" : "lawyer")).length,
		[lawyers, kindOf, isNotarization]
	)
	const totalPages = Math.max(1, Math.ceil(visible.length / pageSize))
	const currentPage = Math.min(page, totalPages)
	const paginatedLawyers = React.useMemo(() => {
		const start = (currentPage - 1) * pageSize
		return visible.slice(start, start + pageSize)
	}, [visible, currentPage, pageSize])

	/**
	 * `?chat=<id>` is where sign-in sends someone who pressed "Chat with me" as a
	 * guest. Reopen the modal on the professional they picked, then drop the param
	 * so a reload or a back-navigation does not reopen it.
	 */
	const consumedChatParamRef = React.useRef("")
	React.useEffect(() => {
		if (!chatParam || !isLoggedIn) return
		if (consumedChatParamRef.current === chatParam) return
		if (allQuery.isPending) return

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
	}, [allQuery.isPending, chatParam, isLoggedIn, kindOf, lawyers, pathname, router, searchParams])

	React.useEffect(() => {
		setPage(1)
	}, [search, specializations, region, sort, enterpriseChip])
	React.useEffect(() => {
		if (page > totalPages) setPage(totalPages)
	}, [page, totalPages])

	const [filtersOpen, setFiltersOpen] = React.useState(false)
	const [howItWorksOpen, setHowItWorksOpen] = React.useState(false)
	const activeModalFilterCount =
		(specializations.length > 0 ? 1 : 0) +
		(region !== ANY ? 1 : 0) +
		(enterpriseChip !== null ? 1 : 0)
	const hasModalFilters = activeModalFilterCount > 0
	const hasFilters = hasModalFilters || search.trim() !== ""
	const isPending = allQuery.isPending
	const isError = allQuery.isError

	function clearModalFilters() {
		setSpecializations([])
		setRegion(ANY)
		setEnterpriseChip(null)
	}

	function clearFilters() {
		setSearch("")
		clearModalFilters()
	}

	async function handleSelectSlot(lawyer: NotaryDirectoryEntry, slot: ConsultationSlotSelection) {
		const enpDisplayName = lawyerDisplayName(lawyer)
		if (isLoggedIn && isNotarization) {
			const availability = await readNotarizationAvailability(lawyer.id)
			if (availability === "withdrawn") {
				toast.message(NOTARIZATION_WITHDRAWN_MESSAGE)
				return
			}
			writeEnpClientInviteTarget({ enpId: lawyer.id, enpDisplayName })
			router.push(
				consultationBookingHref({
					enpId: lawyer.id,
					enpDisplayName,
					scheduledAtIso: slot.scheduledAtIso,
					durationMinutes: slot.durationMinutes,
					purpose: "notarization",
				}) as Route
			)
			return
		}
		setSelection({ ...slot, enpId: lawyer.id, enpDisplayName })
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
			{/* Transactions "find-notary" tab: the results heading carries the title instead. */}
			{/* Transactions tabs: the results heading (and "How it works" for lawyers) replace the intro. */}
			{embedded && !firmView ? null : (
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
							: "Book a Consultation with a Philippine Lawyer"}
					</Title>
					<p className="text-muted-foreground text-sm sm:text-base">
						{firmView
							? `These are notaries in ${ownEnterpriseName ?? "your enterprise"} and its departments. Switch to Personal workspace to book a public notary.`
							: isNotarization
								? "Select an electronic notary and choose an available time slot to schedule your notarization. You can pick REN, IEN, or Hybrid when you upload."
								: CONSULTATION_INTRO}
					</p>
				</div>
			)}

			<Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
				<DialogContent className="sm:max-w-2xl">
					<DialogHeader>
						<DialogTitle className="flex items-center gap-2.5">
							<HugeiconsIcon
								icon={FilterHorizontalFreeIcons}
								className="text-primary size-4"
								strokeWidth={1.8}
								aria-hidden
							/>
							Find the right {isNotarization ? "ENP" : "legal professional"}
						</DialogTitle>
						<DialogDescription>
							{hasModalFilters ? "Results update as you change filters." : "No filters applied"}
						</DialogDescription>
					</DialogHeader>
					<div className="min-w-0 space-y-4">
						<div className="grid gap-3 sm:grid-cols-2">
							<FilterField
								id="consultation-specialization"
								label="Specialization"
								className="sm:col-span-2"
							>
								<Popover>
									<PopoverTrigger
										className={cn(
											TRIGGER_CLASS,
											"border-input flex items-center justify-between gap-2 border text-left"
										)}
									>
										<span
											className={cn(
												"block min-w-0 flex-1 truncate",
												specializations.length === 0 && "text-muted-foreground"
											)}
										>
											{selectedSpecializationLabel}
										</span>
									</PopoverTrigger>
									<PopoverContent align="start" className="w-(--anchor-width) gap-0 p-1">
										<div className="max-h-60 overflow-y-auto">
											{specializationOptions.length === 0 ? (
												<p className="text-muted-foreground px-2 py-2 text-sm">
													No specializations available.
												</p>
											) : (
												specializationOptions.map(option => {
													const checked = specializations.includes(option)
													return (
														<label
															key={option}
															className="hover:bg-muted flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 text-sm"
															onMouseDown={event => event.preventDefault()}
														>
															<Checkbox
																checked={checked}
																onCheckedChange={value =>
																	setSpecializations(current =>
																		value === true
																			? [...current, option]
																			: current.filter(item => item !== option)
																	)
																}
															/>
															<span className="min-w-0 truncate">{option}</span>
														</label>
													)
												})
											)}
										</div>
									</PopoverContent>
								</Popover>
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

						{firmView && enterpriseChips.length > 0 ? (
							<div className="flex flex-wrap gap-2" role="group" aria-label="Filter by department">
								{[null, ...enterpriseChips].map(name => {
									const active = enterpriseChip === name
									return (
										<Button
											key={name ?? "all"}
											type="button"
											size="sm"
											variant="outline"
											aria-pressed={active}
											className={cn(
												"rounded-full",
												active &&
													"bg-primary/12 text-primary border-primary/30 dark:text-foreground dark:bg-primary/20 dark:border-primary"
											)}
											onClick={() => setEnterpriseChip(name)}
										>
											{name ?? "All departments"}
										</Button>
									)
								})}
							</div>
						) : null}

						{hasModalFilters ? (
							<div className="flex justify-end">
								<Button type="button" variant="ghost" size="sm" onClick={clearModalFilters}>
									Clear filters
								</Button>
							</div>
						) : null}
					</div>
				</DialogContent>
			</Dialog>

			<AlertDialog open={howItWorksOpen} onOpenChange={setHowItWorksOpen}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Book a Consultation with a Philippine Lawyer</AlertDialogTitle>
						<AlertDialogDescription>{CONSULTATION_INTRO}</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<Button type="button" onClick={() => setHowItWorksOpen(false)}>
							Got it
						</Button>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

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
					}}
				/>
			) : (
				<>
					<div className="border-border/70 flex flex-col gap-3 border-b pb-4 lg:flex-row lg:items-end lg:justify-between lg:gap-4">
						<div className="min-w-0">
							<p className="text-muted-foreground text-xs font-medium tracking-[0.14em] uppercase">
								Directory results
							</p>
							<div className="mt-1 flex flex-wrap items-center gap-2.5">
								<h2 className="text-foreground text-lg font-semibold sm:text-xl">
									Available {isNotarization ? "ENPs in the Philippines" : "legal professionals"}
								</h2>
								<span className="bg-primary/10 text-primary inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium">
									{activeDirectoryCount.toLocaleString("en-PH")}{" "}
									{isNotarization ? "active ENPs" : "active lawyers"}
								</span>
							</div>
						</div>
						<div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:justify-end [&>button]:min-h-10">
							<div className="relative min-w-0 flex-1 sm:min-w-64 lg:w-72 lg:flex-none">
								<HugeiconsIcon
									icon={Search01Icon}
									strokeWidth={1.75}
									className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
									aria-hidden
								/>
								<Input
									id="consultation-search"
									value={search}
									onChange={event => setSearch(event.target.value)}
									placeholder={isNotarization ? "Search ENP by name…" : "Search by name…"}
									aria-label={isNotarization ? "Search ENPs" : "Search lawyers and ENPs"}
									className={cn(
										"bg-background h-10 w-full rounded-lg pl-9",
										search ? "pr-9" : "pr-3"
									)}
								/>
								{search ? (
									<button
										type="button"
										onClick={() => setSearch("")}
										aria-label="Clear search"
										className="text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute top-1/2 right-1.5 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-md transition-colors focus-visible:ring-2 focus-visible:outline-none"
									>
										<HugeiconsIcon icon={Cancel01Icon} className="size-3.5" aria-hidden />
									</button>
								) : null}
							</div>
							{embedded && !isNotarization ? (
								<Button
									type="button"
									variant="outline"
									size="sm"
									onClick={() => setHowItWorksOpen(true)}
								>
									<HugeiconsIcon icon={HelpCircleFreeIcons} className="size-4" aria-hidden />
									How it works
								</Button>
							) : null}
							<Button
								type="button"
								variant={hasModalFilters ? "default" : "outline"}
								size="sm"
								onClick={() => setFiltersOpen(true)}
								aria-label={hasModalFilters ? "Filters (applied)" : "Filters"}
							>
								<HugeiconsIcon icon={FilterHorizontalFreeIcons} className="size-4" aria-hidden />
								Filters
								{activeModalFilterCount > 0 ? (
									<span className="bg-primary-foreground/20 text-primary-foreground inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold">
										{activeModalFilterCount}
									</span>
								) : null}
							</Button>
						</div>
					</div>

					{visible.length === 0 ? (
						<div className="text-muted-foreground rounded-2xl border border-dashed p-10 text-center text-sm">
							{firmView && !hasFilters
								? "No notaries are available in this enterprise yet. Switch to Personal workspace to book a public notary."
								: isNotarization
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
								{(firmView
									? groupByEnterprise(paginatedLawyers)
									: [{ name: "", items: paginatedLawyers }]
								).map(group => (
									<section key={group.name || "all"} className="space-y-4">
										{firmView ? (
											<div className="flex items-baseline justify-between gap-3 pt-2">
												<h3 className="text-foreground text-base font-semibold">{group.name}</h3>
												<span className="text-muted-foreground text-xs">
													{groupTotals.get(group.name) ?? group.items.length}{" "}
													{(groupTotals.get(group.name) ?? group.items.length) === 1
														? "notary"
														: "notaries"}
												</span>
											</div>
										) : null}
										{group.items.map(lawyer => (
											<ConsultationLawyerCard
												key={lawyer.id}
												lawyer={lawyer}
												kind={kindOf(lawyer)}
												purpose={purpose}
												showEnterprise={firmView}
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
									</section>
								))}
							</div>
							<AppointmentsListPagination
								page={currentPage}
								limit={pageSize}
								totalPages={totalPages}
								total={visible.length}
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

			{firmView && !isPending && !isError ? (
				<p className="text-muted-foreground text-sm">
					Looking for a public notary? Switch to{" "}
					<span className="text-foreground font-medium">Personal</span> workspace from your account
					menu. Firm notaries stay hidden there, and public notaries stay hidden in this workspace.
				</p>
			) : null}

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
