"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

import type {
	ListPendingPrincipalIenQuicksignResponse,
	QuicksignProject,
	UserProfile,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { usePendingPrincipalIenQuicksignQuery } from "@/features/appointments/api/appointments.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { DocumentReviewsContent } from "@/features/document-review/components/document-reviews-content"
import { EnpRenSessionDemo } from "@/features/guided-tours/components/enp-ren-session-demo"
import { StartIenLiveEnpTourButton } from "@/features/guided-tours/components/start-ien-live-enp-tour-button"
import { StartIenSessionTourButton } from "@/features/guided-tours/components/start-ien-session-tour-button"
import { StartRenSessionTourButton } from "@/features/guided-tours/components/start-ren-session-tour-button"
import {
	registerEnpIenDemoHandlers,
	registerSessionDemoHandlers,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { useInPersonQuicksignSessionsQuery } from "@/features/quicksign/api/quicksign.hooks"

import {
	readClientAppointmentsLayout,
	writeClientAppointmentsLayout,
	type ClientAppointmentsLayout,
} from "../lib/client-appointments-layout"
import { AppointmentsContent } from "./appointments-content"
import { ClientAppointmentsLayoutToggle } from "./client-appointments-layout-toggle"
import { EnpQuicksignSessionsContent } from "./enp-quicksign-sessions-content"
import { PrincipalIenSigningContent } from "./principal-ien-signing-content"

type EnpAppointmentsTab = "sessions" | "reviews" | "quicksign"
type ClientAppointmentsTab = "appointments" | "ien-signing"

function enpTabFromParam(value: string | null): EnpAppointmentsTab {
	if (value === "sessions") return "sessions"
	if (value === "quicksign") return "quicksign"
	return "reviews"
}

function clientTabFromParam(value: string | null): ClientAppointmentsTab {
	return value === "ien-signing" ? "ien-signing" : "appointments"
}

function AppointmentsHubLoading({ layout }: { layout: ClientAppointmentsLayout }) {
	return (
		<div className="w-full space-y-6" aria-busy="true" aria-live="polite">
			<span className="sr-only">Loading appointments…</span>
			<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div className="flex w-full max-w-md gap-1 rounded-lg border p-1 sm:w-auto">
					<Skeleton className="h-8 w-28 rounded-md" />
					<Skeleton className="h-8 w-36 rounded-md" />
				</div>
				<Skeleton className="h-9 w-32 rounded-md" />
			</div>
			<div
				className={
					layout === "grid" ? "grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3" : "space-y-4"
				}
			>
				{Array.from({ length: layout === "grid" ? 6 : 3 }, (_, index) => (
					<div key={index} className="bg-card overflow-hidden rounded-xl border shadow-xs">
						{layout === "grid" ? (
							<div className="flex h-full flex-col px-5 py-5 sm:px-6 sm:py-6">
								<div className="flex flex-1 flex-col gap-4">
									<Skeleton className="h-7 w-24 rounded-md" />
									<div className="min-w-0 flex-1 space-y-3">
										<Skeleton className="h-4 w-40 max-w-full" />
										<Skeleton className="h-4 w-full" />
										<Skeleton className="h-4 w-36" />
										<Skeleton className="h-4 w-full" />
										<Skeleton className="h-4 w-4/5" />
									</div>
									<div className="flex flex-wrap items-center gap-2.5">
										<Skeleton className="h-8 w-28 rounded-md" />
										<Skeleton className="h-8 w-24 rounded-md" />
									</div>
								</div>
							</div>
						) : (
							<div className="px-5 py-5 sm:px-6 sm:py-6">
								<div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
									<div className="min-w-0 flex-1 space-y-3">
										<Skeleton className="h-4 w-48 max-w-full" />
										<Skeleton className="h-4 w-72 max-w-full" />
										<Skeleton className="h-4 w-40 max-w-full" />
									</div>
									<div className="flex w-full flex-col gap-3 lg:w-64 lg:shrink-0">
										<Skeleton className="h-8 w-full rounded-md" />
										<Skeleton className="h-8 w-full rounded-md" />
									</div>
								</div>
							</div>
						)}
					</div>
				))}
			</div>
		</div>
	)
}

function AppointmentsHubInitialLoading() {
	return (
		<div className="w-full space-y-6" aria-busy="true" aria-live="polite">
			<span className="sr-only">Loading appointments…</span>
			<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div className="flex w-full max-w-md gap-1 rounded-lg border p-1 sm:w-auto">
					<Skeleton className="h-8 w-28 rounded-md" />
					<Skeleton className="h-8 w-36 rounded-md" />
				</div>
				<Skeleton className="h-9 w-32 rounded-md" />
			</div>
		</div>
	)
}

export function NotarizationHubContent() {
	const [hasMounted, setHasMounted] = React.useState(false)
	const [clientLayout, setClientLayout] = React.useState<ClientAppointmentsLayout>("list")
	React.useEffect(() => {
		setClientLayout(readClientAppointmentsLayout())
		setHasMounted(true)
	}, [])

	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const isEnp = profile?.role === "enp"

	const pendingPrincipalQ = usePendingPrincipalIenQuicksignQuery({
		enabled: !profileQ.isLoading && profile?.role === "client",
	})
	const inPersonSessionsQ = useInPersonQuicksignSessionsQuery({
		enabled: !profileQ.isLoading && isEnp && hasMounted,
	})

	const enpActiveTab = enpTabFromParam(searchParams.get("tab"))
	const clientActiveTab = clientTabFromParam(searchParams.get("tab"))

	const pendingPrincipalCount =
		(pendingPrincipalQ.data as ListPendingPrincipalIenQuicksignResponse | undefined)?.items
			.length ?? 0
	const resumableQuicksignCount =
		(inPersonSessionsQ.data as QuicksignProject[] | undefined)?.length ?? 0

	function handleClientLayoutChange(next: ClientAppointmentsLayout) {
		setClientLayout(next)
		writeClientAppointmentsLayout(next)
	}

	function setEnpActiveTab(tab: EnpAppointmentsTab) {
		const params = new URLSearchParams(searchParams.toString())
		if (tab === "reviews") {
			params.delete("tab")
		} else {
			params.set("tab", tab)
		}
		const qs = params.toString()
		router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
	}

	React.useEffect(() => {
		if (!isEnp) return
		return registerEnpIenDemoHandlers({
			switchToReviewsTab: () => setEnpActiveTab("reviews"),
		})
	}, [isEnp, pathname, router, searchParams])

	React.useEffect(() => {
		if (!isEnp) return
		return registerSessionDemoHandlers({
			switchToReviewsTab: () => setEnpActiveTab("reviews"),
			navigateToQuicksign: () => router.push("/quicksign"),
			navigateToAppointments: () => {
				setEnpActiveTab("reviews")
				router.push("/appointments")
			},
		})
	}, [isEnp, pathname, router, searchParams])

	function setClientActiveTab(tab: ClientAppointmentsTab) {
		const params = new URLSearchParams(searchParams.toString())
		if (tab === "appointments") {
			params.delete("tab")
		} else {
			params.set("tab", "ien-signing")
		}
		const qs = params.toString()
		router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
	}

	if (!hasMounted) {
		return <AppointmentsHubInitialLoading />
	}

	if (profileQ.isLoading) {
		return <AppointmentsHubLoading layout={clientLayout} />
	}

	if (!isEnp) {
		return (
			<Tabs
				value={clientActiveTab}
				onValueChange={value => setClientActiveTab(value as ClientAppointmentsTab)}
				className="w-full space-y-6"
			>
				<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
					<TabsList className="h-auto w-full max-w-md justify-start sm:w-auto">
						<TabsTrigger value="appointments">Appointments</TabsTrigger>
						<TabsTrigger value="ien-signing" className="gap-1.5">
							Principal signing
							{pendingPrincipalCount > 0 ? (
								<Badge variant="secondary" className="px-1.5 text-[10px]">
									{pendingPrincipalCount}
								</Badge>
							) : null}
						</TabsTrigger>
					</TabsList>
					<ClientAppointmentsLayoutToggle
						layout={clientLayout}
						onChange={handleClientLayoutChange}
					/>
				</div>

				<TabsContent value="appointments" className="mt-0">
					<AppointmentsContent layout={clientLayout} />
				</TabsContent>

				<TabsContent value="ien-signing" className="mt-0">
					<PrincipalIenSigningContent layout={clientLayout} />
				</TabsContent>
			</Tabs>
		)
	}

	return (
		<Tabs
			value={enpActiveTab}
			onValueChange={value => setEnpActiveTab(value as EnpAppointmentsTab)}
			className="w-full space-y-4"
		>
			<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<TabsList>
					<TabsTrigger value="sessions">Sessions</TabsTrigger>
					<TabsTrigger id={tourAnchors.enpReviewsTab} value="reviews">
						Document reviews
					</TabsTrigger>
					<TabsTrigger value="quicksign" className="gap-1.5">
						In-Person Session
						{resumableQuicksignCount > 0 ? (
							<Badge variant="secondary" className="px-1.5 text-[10px]">
								{resumableQuicksignCount}
							</Badge>
						) : null}
					</TabsTrigger>
				</TabsList>
				<div className="flex flex-wrap items-center gap-2">
					<StartIenLiveEnpTourButton />
					<StartIenSessionTourButton onStart={() => setEnpActiveTab("reviews")} />
					<StartRenSessionTourButton onStart={() => setEnpActiveTab("sessions")} />
				</div>
			</div>

			<EnpRenSessionDemo />

			<TabsContent value="sessions" className="mt-0">
				<AppointmentsContent />
			</TabsContent>

			<TabsContent value="reviews" className="mt-0">
				<DocumentReviewsContent showEnpIenDemo />
			</TabsContent>

			<TabsContent value="quicksign" className="mt-0">
				<EnpQuicksignSessionsContent />
			</TabsContent>
		</Tabs>
	)
}
