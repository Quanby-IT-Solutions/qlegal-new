"use client"

import * as React from "react"
import type { Route } from "next"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
	Calendar03Icon,
	CloudUploadIcon,
	LeftToRightListBulletIcon,
	SignatureIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type {
	Appointment,
	ListPendingPrincipalIenQuicksignResponse,
	UserProfile,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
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
	matchesTransactionService,
	mergeAppointmentLists,
	TRANSACTION_SERVICES,
	transactionViewDetailsDestination,
	uploadIdsByAppointment,
	type TransactionService,
} from "@/features/notary-directory/lib/transaction-calendar"
import {
	transactionsLocationFromParams,
	transactionsSearch,
	type TransactionsDirectory,
	type TransactionsView,
} from "@/features/notary-directory/lib/transactions-view"

import { BookNotarizationBookingQuotes } from "./book-notarization-booking-quotes"
import { BookNotarizationPageActions } from "./book-notarization-page-actions"
import { BookNotarizationSkeleton } from "./book-notarization-skeleton"
import { ClientTransactionsContent } from "./client-transactions-content"
import { TransactionDetailsSheet } from "./transaction-details-sheet"
import { FindLawyerDirectory, FindNotaryDirectory } from "./transaction-directories"
import { TransactionsList } from "./transactions-list"

export function BookNotarizationContent() {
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
	const { service, view, directory } = transactionsLocationFromParams(
		new URLSearchParams(searchParams.toString())
	)

	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const isEnp = profile?.role === "enp"
	const showGuides = !isEnp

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
	const notaryBookings = isEnp ? (selectAppointmentList(notaryBookingsQ.data)?.items ?? []) : []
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

	const [detailsTarget, setDetailsTarget] = React.useState<Appointment | null>(null)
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
		const destination = transactionViewDetailsDestination(appointment, uploadIdByAppointment)
		if (destination.kind === "upload") {
			router.push(`/upload-document/${destination.uploadId}?from=transactions` as Route)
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
		const qs = transactionsSearch({
			service: next.service ?? service,
			view: next.view ?? view,
			directory: next.directory ?? null,
		})
		router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
	}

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

	return (
		<div className="space-y-6">
			<LandingUploadResumeHandler />
			<BookNotarizationPageActions showButton={false} />
			{directory === null && view === "uploads" && service !== "consultation" ? (
				<BookNotarizationBookingQuotes />
			) : null}
			{showGuides ? <PrincipalBookNotarizationGuidesMenu /> : null}

			<div className="space-y-4">
				<div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
					<div
						role="tablist"
						aria-label="Service"
						className="bg-muted inline-flex w-fit max-w-full flex-wrap gap-1 rounded-xl p-1"
					>
						{TRANSACTION_SERVICES.map(option => {
							const selected = directory === null && service === option.key
							return (
								<button
									key={option.key}
									type="button"
									role="tab"
									aria-selected={selected}
									onClick={() => navigate({ service: option.key, directory: null })}
									className={cn(
										"focus-visible:ring-ring/50 h-9 rounded-lg px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] sm:px-6",
										selected
											? "bg-primary text-primary-foreground shadow-xs"
											: "text-muted-foreground hover:text-foreground"
									)}
								>
									{option.label}
								</button>
							)
						})}
					</div>

					{/*
					 * Outside the tablist: these do not filter the list, they replace it with a
					 * booking directory. Named for the service because the consultation directory
					 * lists lawyers *and* ENPs, which "Find a Lawyer" read as excluding.
					 */}
					<div className="flex flex-wrap items-center gap-2">
						{(
							[
								{ key: "notary", label: "Book a Notarization" },
								{ key: "lawyer", label: "Book a Consultation" },
							] as const
						).map(option => {
							const open = directory === option.key
							return (
								<Button
									key={option.key}
									type="button"
									variant="outline"
									aria-current={open ? "page" : undefined}
									onClick={() => navigate({ directory: option.key })}
									className={cn("h-9", open && "border-primary/40 bg-primary/10 text-primary")}
								>
									{option.label}
								</Button>
							)
						})}
					</div>

					{directory !== null ? null : (
						<div className="flex flex-wrap items-center gap-2">
							{/* A notary's client uploads live under Appointments → Document reviews. */}
							{isEnp ? null : (
								<Button
									variant={view === "uploads" ? "default" : "outline"}
									size="sm"
									className="h-9 gap-1.5"
									aria-pressed={view === "uploads"}
									onClick={() => navigate({ view: view === "uploads" ? "calendar" : "uploads" })}
								>
									<HugeiconsIcon icon={CloudUploadIcon} className="size-4" aria-hidden />
									Uploads
									{openUploadCount > 0 ? (
										<Badge
											variant={view === "uploads" ? "secondary" : "default"}
											className="px-1.5 text-[0.625rem]"
										>
											{openUploadCount}
										</Badge>
									) : null}
								</Button>
							)}
							<Button
								variant={view === "signing" ? "default" : "outline"}
								size="sm"
								className="h-9 gap-1.5"
								aria-pressed={view === "signing"}
								onClick={() => navigate({ view: view === "signing" ? "calendar" : "signing" })}
							>
								<HugeiconsIcon icon={SignatureIcon} className="size-4" aria-hidden />
								Principal signing
								{pendingPrincipalCount > 0 ? (
									<Badge
										variant={view === "signing" ? "secondary" : "default"}
										className="px-1.5 text-[0.625rem]"
									>
										{pendingPrincipalCount}
									</Badge>
								) : null}
							</Button>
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
											onClick={() => navigate({ view: option.key })}
											className={cn(
												"focus-visible:ring-ring/50 inline-flex h-7 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px]",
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
						</div>
					)}
				</div>

				{directory === "lawyer" ? (
					<FindLawyerDirectory />
				) : directory === "notary" ? (
					<FindNotaryDirectory />
				) : view === "calendar" ? (
					<EnpSharedCalendar onViewDetails={viewDetails} />
				) : view === "list" ? (
					<TransactionsList
						appointments={transactions}
						loading={transactionsLoading}
						viewerId={profile?.id}
						onViewDetails={viewDetails}
						uploadAction={
							<BookNotarizationPageActions
								purpose={service === "consultation" ? "consultation" : "notarization"}
								listenForInvite={false}
								tourAnchor={false}
							/>
						}
					/>
				) : view === "signing" ? (
					<PrincipalIenSigningContent />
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
	{ key: "calendar", label: "Calendar", icon: Calendar03Icon },
	{ key: "list", label: "List", icon: LeftToRightListBulletIcon },
] as const
