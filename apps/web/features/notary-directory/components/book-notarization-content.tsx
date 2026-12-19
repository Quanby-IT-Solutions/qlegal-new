"use client"

import * as React from "react"
import type { Route } from "next"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
	ArrowDown01Icon,
	ArrowLeft01Icon,
	Calendar03Icon,
	File01Icon,
	LeftToRightListBulletIcon,
	Message01Icon,
	Note01Icon,
	PencilEdit02Icon,
	SignatureIcon,
	StampFreeIcons,
	Upload04Icon,
	UserMultiple02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type {
	Appointment,
	ListPendingPrincipalIenQuicksignResponse,
	UserProfile,
} from "@repo/contracts"

import { PageHeader } from "@/core/components/page-header"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { cn } from "@/core/lib/utils"
import {
	selectAppointmentList,
	useAppointmentsQuery,
	usePendingPrincipalIenQuicksignQuery,
} from "@/features/appointments/api/appointments.hooks"
import { EnpSharedCalendar } from "@/features/appointments/components/enp-shared-calendar"
import { PrincipalIenSigningContent } from "@/features/appointments/components/principal-ien-signing-content"
import { appointmentsForSessionList } from "@/features/appointments/lib/appointments-for-session-list"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useScopedDocumentReviewRequests } from "@/features/document-review/api/scoped-document-review-requests"
import { DocumentReviewsContent } from "@/features/document-review/components/document-reviews-content"
import { LandingUploadResumeHandler } from "@/features/document-review/components/landing-upload-resume-handler"
import { PrincipalBookNotarizationGuidesMenu } from "@/features/guided-tours/components/principal-book-notarization-guides-menu"
import { RenPrincipalSessionDemo } from "@/features/guided-tours/components/ren-principal-session-demo"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import {
	isWaivedConsultationAppointment,
	matchesEnpTransactionsAppointment,
	matchesTransactionService,
	mergeAppointmentLists,
	TRANSACTION_SERVICES,
	transactionViewDetailsDestination,
	uploadIdsByAppointment,
	type TransactionService,
} from "@/features/notary-directory/lib/transaction-calendar"
import {
	effectiveTransactionsView,
	mobileTransactionsSearch,
	transactionsLocationFromParams,
	transactionsSearch,
	type TransactionsDirectory,
	type TransactionsView,
} from "@/features/notary-directory/lib/transactions-view"
import { isConsultationOnlyAccount } from "@/features/profile/lib/account-role-badge"

import { ACTION_HINTS, ActionHint, ActionHintLabel } from "./action-hint"
import { BookNotarizationBookingQuotes } from "./book-notarization-booking-quotes"
import {
	BookNotarizationPageActions,
	type BookNotarizationPageActionsHandle,
} from "./book-notarization-page-actions"
import { BookNotarizationSkeleton } from "./book-notarization-skeleton"
import { ClientTransactionsContent } from "./client-transactions-content"
import { TransactionDetailsSheet } from "./transaction-details-sheet"
import { FindLawyerDirectory, FindNotaryDirectory } from "./transaction-directories"
import { TransactionsList } from "./transactions-list"
import { EnpBookButtons, EnpUploadSheet, type EnpUploadChoice } from "./transactions-mobile"

export function BookNotarizationContent({
	header = null,
}: {
	/** ENP: title + intro, laid out beside the action buttons. */
	header?: { title: string; description: string } | null
} = {}) {
	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()

	/**
	 * One service filter, several ways to look at it.
	 *
	 * The page used to be four tabs — Notarizations, Consultations, Appointments, Principal
	 * signing — which mixed what a transaction is for with how you want to see it. Now the
	 * service is the filter; Calendar and List show what was paid, rescheduled or cancelled;
	 * Uploads keeps the uploads still on their way to a booking — for a notary, both the ones
	 * clients sent them and the ones they sent another notary; and signing is a button
	 * that lights up when something is waiting for the principal's signature.
	 */
	const location = transactionsLocationFromParams(new URLSearchParams(searchParams.toString()))
	const { service, directory } = location
	/** Phones (< 768px) default to the list with a week strip; desktop keeps the calendar. */
	const isMobile = useIsMobile()
	const view = effectiveTransactionsView(
		location,
		new URLSearchParams(searchParams.toString()),
		isMobile
	)
	const selfUploadRef = React.useRef<BookNotarizationPageActionsHandle>(null)

	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const isEnp = profile?.role === "enp"
	const consultationsOnly = isConsultationOnlyAccount(profile)
	const showGuides = !isEnp
	const showUploadForClient = isEnp && !consultationsOnly

	const pendingPrincipalQ = usePendingPrincipalIenQuicksignQuery({
		enabled: !profileQ.isLoading,
	})
	const pendingPrincipalCount =
		(pendingPrincipalQ.data as ListPendingPrincipalIenQuicksignResponse | undefined)?.items
			.length ?? 0

	// An ENP's transactions are both sides of their work: the bookings they notarize, and the
	// ones where they are a client of another notary. A client account only has the second.
	// Newest-first: the API defaults to oldest-first and caps at 100, which hid recent bookings
	// (and the ones the "waiting for signature" banner counts) behind ancient cancelled rows.
	const ownBookingsQ = useAppointmentsQuery({
		page: 1,
		limit: 100,
		order: "newest",
		asPrincipal: isEnp,
	})
	const notaryBookingsQ = useAppointmentsQuery({ page: 1, limit: 100, order: "newest" })
	const ownBookings = selectAppointmentList(ownBookingsQ.data)?.items ?? []
	// Waived consultations (e.g. staff OFW) belong under Appointments → Sessions for the ENP,
	// not in Transactions.
	const notaryBookings = isEnp
		? (selectAppointmentList(notaryBookingsQ.data)?.items ?? []).filter(
				a => !isWaivedConsultationAppointment(a)
			)
		: []
	const allTransactions = appointmentsForSessionList(
		mergeAppointmentLists(notaryBookings, ownBookings)
	)
	const transactions: Appointment[] = allTransactions.filter(a =>
		matchesTransactionService(a, service)
	)
	const transactionsLoading =
		profileQ.isLoading || ownBookingsQ.isLoading || (isEnp && notaryBookingsQ.isLoading)

	const { requests: uploads } = useScopedDocumentReviewRequests({
		asPrincipal: !isEnp,
		bothSides: isEnp,
	})
	const openUploadCount = uploads.filter(
		r =>
			(r.status === "open" || r.status === "pending" || r.status === "quote_sent") &&
			matchesTransactionService(r, service)
	).length

	const [signingLayout, setSigningLayout] = React.useState<"list" | "grid">("list")
	const [viewOptionsOpen, setViewOptionsOpen] = React.useState(false)
	const [detailsTarget, setDetailsTarget] = React.useState<Appointment | null>(null)
	// Documents this ENP uploaded for themselves (they are the client of another notary).
	// List View shows them beside the appointments until their booking appears there.
	const viewerId = profile?.id
	const selfUploads = viewerId
		? uploads.filter(
				upload => upload.clientId === viewerId && matchesTransactionService(upload, service)
			)
		: []
	const uploadIdByAppointment = uploadIdsByAppointment(uploads)
	const notarizationCompleteByAppointment = React.useMemo(() => {
		const map = new Map<string, boolean>()
		for (const upload of uploads) {
			const linkedId = upload.approvedAppointmentId?.trim()
			if (linkedId && upload.notarizationComplete === true && !map.has(linkedId)) {
				map.set(linkedId, true)
			}
		}
		return map
	}, [uploads])

	function viewDetails(appointment: Appointment) {
		// A client's finished notarization opens its transaction page, like a scheduled one;
		// an ENP keeps the ledger sheet for finished sessions.
		const destination = transactionViewDetailsDestination(appointment, uploadIdByAppointment, {
			endedOpensPage: !isEnp,
		})
		if (destination.kind === "upload") {
			router.push(`/upload-document/${destination.uploadId}?from=transactions` as Route)
			return
		}
		if (destination.kind === "appointment") {
			router.push(`/appointments/${destination.appointmentId}` as Route)
			return
		}
		setDetailsTarget(appointment)
	}

	const detailsNotarizationComplete = detailsTarget
		? (notarizationCompleteByAppointment.get(detailsTarget.id) ?? null)
		: null

	function navigate(next: {
		service?: TransactionService
		view?: TransactionsView
		directory?: TransactionsDirectory
	}) {
		const qs = (isMobile ? mobileTransactionsSearch : transactionsSearch)({
			service: next.service ?? service,
			view: next.view ?? view,
			directory: next.directory ?? null,
		})
		router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
	}

	const transactionViewControls = (
		<div
			role="group"
			aria-label="View"
			className="border-border bg-card inline-flex gap-0.5 rounded-xl border p-1"
		>
			{VIEW_OPTIONS.map(option => {
				const selected = view === option.key
				return (
					<button
						key={option.key}
						id={option.key === "calendar" ? tourAnchors.sidebarAppointments : undefined}
						type="button"
						aria-pressed={selected}
						onClick={() => {
							setViewOptionsOpen(false)
							navigate({ view: option.key })
						}}
						className={cn(
							"focus-visible:ring-ring/50 inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px]",
							selected
								? "bg-primary/10 text-primary"
								: "text-muted-foreground hover:bg-muted hover:text-foreground"
						)}
					>
						<HugeiconsIcon icon={option.icon} className="size-4" aria-hidden />
						{option.label}
					</button>
				)
			})}
		</div>
	)

	const viewControls =
		view === "signing" ? (
			<div
				role="group"
				aria-label="Signing view"
				className="bg-card inline-flex gap-1 rounded-xl border p-1"
			>
				{(
					[
						{ key: "list", label: "List View" },
						{ key: "grid", label: "Card View" },
					] as const
				).map(option => (
					<Button
						key={option.key}
						size="sm"
						variant="ghost"
						aria-pressed={signingLayout === option.key}
						className={cn("h-8", signingLayout === option.key && "bg-primary/10 text-primary")}
						onClick={() => setSigningLayout(option.key)}
					>
						{" "}
						{option.label}{" "}
					</Button>
				))}
			</div>
		) : (
			transactionViewControls
		)

	if (profileQ.isLoading) {
		return <BookNotarizationSkeleton />
	}

	if (!isEnp) {
		return (
			<>
				<ClientTransactionsContent
					appointments={allTransactions}
					uploads={uploads}
					loading={transactionsLoading}
					pendingPrincipalCount={pendingPrincipalCount}
					viewerId={profile?.id}
					onViewDetails={viewDetails}
				/>
				<TransactionDetailsSheet
					appointment={detailsTarget}
					onOpenChange={open => !open && setDetailsTarget(null)}
					viewerIsClient={Boolean(
						profile?.id &&
						detailsTarget?.clientId === profile.id &&
						detailsTarget?.viewerIsGuestInvitee !== true
					)}
					notarizationComplete={detailsNotarizationComplete}
				/>
			</>
		)
	}

	const serviceTabs = (
		<div className="space-y-2">
			<p className="text-sm font-medium">Show</p>
			<div role="tablist" aria-label="Service" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
				{TRANSACTION_SERVICES.map(option => (
					<Button
						key={option.key}
						role="tab"
						aria-selected={directory === null && service === option.key}
						variant={directory === null && service === option.key ? "default" : "outline"}
						className="h-11 px-3 text-sm sm:h-10 sm:px-2 sm:text-xs"
						onClick={() => navigate({ service: option.key, directory: null })}
					>
						<HugeiconsIcon
							icon={
								option.key === "all"
									? Note01Icon
									: option.key === "consultation"
										? Message01Icon
										: PencilEdit02Icon
							}
							className="size-3.5 sm:size-4"
							aria-hidden
						/>
						{option.key === "all" ? "All Transactions" : option.label}
					</Button>
				))}
			</div>
		</div>
	)

	return (
		<div className="flex flex-col gap-4 [--primary-foreground:#fff] [--primary:#0047ff] dark:[--primary:#2563eb]">
			<LandingUploadResumeHandler />
			<div className="hidden">
				<BookNotarizationPageActions showButton={false} />
			</div>
			{/* Shown on every view: quotes the viewer must review as a client appear here, not only under Uploads. */}
			{directory === null && service !== "consultation" ? <BookNotarizationBookingQuotes /> : null}
			{showGuides ? <PrincipalBookNotarizationGuidesMenu /> : null}

			{/* Upload hosts without triggers: the mobile sheet and the desktop Upload menu run them. */}
			<div className="hidden">
				<BookNotarizationPageActions
					purpose={service === "consultation" ? "consultation" : "notarization"}
					label="Upload for yourself"
					listenForInvite={false}
					tourAnchor={false}
					showButton={false}
					actionRef={selfUploadRef}
				/>
			</div>
			<div className="grid w-full items-start gap-4 lg:grid-cols-2">
				{header ? (
					<PageHeader title={header.title} description={header.description} />
				) : (
					<div className="hidden lg:block" />
				)}
				{isMobile ? null : (
					<div className="grid w-full min-w-0 grid-cols-3 gap-2 [&>*]:w-full">
						{(
							[
								{ key: "notary", label: "Book a Notarization" },
								{ key: "lawyer", label: "Book a Consultation" },
							] as const
						).map(option => {
							const open = directory === option.key
							return (
								<ActionHint
									key={option.key}
									hint={
										open
											? "Leave the directory and return to all your transactions."
											: option.key === "notary"
												? ACTION_HINTS.bookNotarization
												: ACTION_HINTS.bookConsultation
									}
								>
									<Button
										variant="outline"
										aria-current={open ? "page" : undefined}
										className={cn(
											"h-10 w-full",
											open &&
												cn(
													"border-transparent",
													"bg-[var(--brand-navy,#0b2a68)] text-white hover:bg-[color-mix(in_srgb,var(--brand-navy,#0b2a68)_88%,black)] hover:text-white dark:bg-slate-200 dark:text-slate-900"
												)
										)}
										onClick={() =>
											open ? router.push(pathname as Route) : navigate({ directory: option.key })
										}
									>
										<HugeiconsIcon
											icon={
												open
													? ArrowLeft01Icon
													: option.key === "notary"
														? StampFreeIcons
														: UserMultiple02Icon
											}
											className="size-4"
											aria-hidden
										/>
										{open ? "Back to transactions" : option.label}
									</Button>
								</ActionHint>
							)
						})}
						<DropdownMenu>
							<ActionHint hint={ACTION_HINTS.upload}>
								<DropdownMenuTrigger
									render={<Button className="h-10 w-full gap-2" aria-haspopup="menu" />}
								>
									<HugeiconsIcon icon={Upload04Icon} className="size-4" aria-hidden />
									Upload
									{directory === null && pendingPrincipalCount > 0 ? (
										<Badge variant="secondary">{pendingPrincipalCount}</Badge>
									) : null}
									<HugeiconsIcon icon={ArrowDown01Icon} className="ml-auto size-4" aria-hidden />
								</DropdownMenuTrigger>
							</ActionHint>
							<DropdownMenuContent align="end" className="w-80">
								{showUploadForClient ? (
									<DropdownMenuItem
										className="items-start py-2"
										onClick={() => router.push("/appointments/create" as Route)}
									>
										<HugeiconsIcon icon={File01Icon} className="mt-0.5" aria-hidden />
										<ActionHintLabel
											title="Upload for client"
											hint={ACTION_HINTS.uploadForClient}
										/>
									</DropdownMenuItem>
								) : null}
								<DropdownMenuItem
									className="items-start py-2"
									onClick={() => selfUploadRef.current?.activate()}
								>
									<HugeiconsIcon icon={Upload04Icon} className="mt-0.5" aria-hidden />
									<ActionHintLabel
										title={isEnp ? "Upload for yourself" : "Upload a document"}
										hint={isEnp ? ACTION_HINTS.uploadForYourself : ACTION_HINTS.uploadDocument}
									/>
								</DropdownMenuItem>
								{directory === null ? (
									<DropdownMenuItem
										className="items-start py-2"
										onClick={() => navigate({ view: view === "signing" ? "calendar" : "signing" })}
									>
										<HugeiconsIcon icon={SignatureIcon} className="mt-0.5" aria-hidden />
										<ActionHintLabel
											title={view === "signing" ? "Close principal signing" : "Principal signing"}
											hint={ACTION_HINTS.principalSigning}
										/>
										{pendingPrincipalCount > 0 ? (
											<Badge variant="secondary" className="ml-auto">
												{pendingPrincipalCount}
											</Badge>
										) : null}
									</DropdownMenuItem>
								) : null}
							</DropdownMenuContent>
						</DropdownMenu>
					</div>
				)}
			</div>
			<div className="space-y-4">
				{isMobile ? (
					<div className="space-y-2.5">
						<EnpUploadSheet
							choices={[
								...(showUploadForClient
									? [
											{
												key: "client",
												label: "Upload for client",
												description: "Upload a document on behalf of a client",
												onSelect: () => router.push("/appointments/create" as Route),
											} satisfies EnpUploadChoice,
										]
									: []),
								{
									key: "self",
									label: "Upload for yourself",
									description: "Send your own document to another notary",
									onSelect: () => selfUploadRef.current?.activate(),
								},
								...(directory === null
									? [
											{
												key: "signing",
												label: "Principal signing",
												description: "Documents waiting for your signature as principal",
												badge: pendingPrincipalCount,
												active: view === "signing",
												onSelect: () => navigate({ view: view === "signing" ? "list" : "signing" }),
											} satisfies EnpUploadChoice,
										]
									: []),
							]}
						/>
						<EnpBookButtons current={directory} onOpen={key => navigate({ directory: key })} />
					</div>
				) : null}
				{directory === null && view !== "list" && view !== "calendar" && view !== "signing" && (
					<div className="flex justify-end">
						<div className="hidden lg:block">{viewControls}</div>
						<Button variant="outline" className="ml-2" onClick={() => setViewOptionsOpen(true)}>
							Filters
						</Button>
						<Dialog open={viewOptionsOpen} onOpenChange={setViewOptionsOpen}>
							<DialogContent>
								<DialogHeader>
									<DialogTitle>Transaction view</DialogTitle>
									<DialogDescription>Choose how to display your transactions.</DialogDescription>
								</DialogHeader>
								{serviceTabs}
								<div className="lg:hidden">{viewControls}</div>
								<Button onClick={() => setViewOptionsOpen(false)}>Done</Button>
							</DialogContent>
						</Dialog>
					</div>
				)}

				{directory !== null ? (
					<div className="space-y-4">
						{directory === "lawyer" ? <FindLawyerDirectory /> : <FindNotaryDirectory />}
					</div>
				) : view === "calendar" || view === "list" ? (
					<TransactionsList
						filterSlot={serviceTabs}
						extraActiveFilters={service === "all" ? 0 : 1}
						appointments={transactions}
						loading={transactionsLoading}
						viewerId={profile?.id}
						selfUploads={view === "list" ? selfUploads : undefined}
						onViewDetails={viewDetails}
						viewControls={viewControls}
						renderDayStrip={
							isMobile && view === "list"
								? ({ matchesQuery, day, onSelectDay }) => (
										<EnpSharedCalendar
											onViewDetails={viewDetails}
											filterAppointment={appointment =>
												matchesEnpTransactionsAppointment(appointment, service) &&
												matchesQuery(appointment)
											}
											filterDate={day}
											strip={{ onSelectDay }}
										/>
									)
								: undefined
						}
						renderCalendar={
							view === "calendar"
								? ({ matches, day }) => (
										<EnpSharedCalendar
											onViewDetails={viewDetails}
											filterAppointment={appointment =>
												matchesEnpTransactionsAppointment(appointment, service) &&
												matches(appointment)
											}
											filterDate={day}
										/>
									)
								: undefined
						}
					/>
				) : view === "signing" ? (
					<PrincipalIenSigningContent layout={signingLayout} viewControls={viewControls} />
				) : (
					<DocumentReviewsContent
						key={service}
						showBookNotarizationActions
						asPrincipal={!isEnp}
						bothSides={isEnp}
						purpose={service === "all" ? undefined : service}
					/>
				)}
			</div>

			<TransactionDetailsSheet
				appointment={detailsTarget}
				onOpenChange={open => !open && setDetailsTarget(null)}
				viewerIsClient={Boolean(
					profile?.id &&
					detailsTarget?.clientId === profile.id &&
					detailsTarget?.viewerIsGuestInvitee !== true
				)}
				notarizationComplete={detailsNotarizationComplete}
			/>

			{!isEnp ? <RenPrincipalSessionDemo /> : null}
		</div>
	)
}

const VIEW_OPTIONS = [
	{ key: "calendar", label: "Calendar View", icon: Calendar03Icon },
	{ key: "list", label: "List View", icon: LeftToRightListBulletIcon },
] as const
