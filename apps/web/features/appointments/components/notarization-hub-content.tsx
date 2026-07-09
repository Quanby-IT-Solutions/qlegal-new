"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

import type {
	ListPendingPrincipalIenQuicksignResponse,
	QuicksignProject,
	UserProfile,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { usePendingPrincipalIenQuicksignQuery } from "@/features/appointments/api/appointments.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { DocumentReviewsContent } from "@/features/document-review/components/document-reviews-content"
import { useInPersonQuicksignSessionsQuery } from "@/features/quicksign/api/quicksign.hooks"

import { AppointmentsContent } from "./appointments-content"
import { ClientAppointmentsLayoutToggle } from "./client-appointments-layout-toggle"
import { EnpQuicksignSessionsContent } from "./enp-quicksign-sessions-content"
import { PrincipalIenSigningContent } from "./principal-ien-signing-content"
import {
	readClientAppointmentsLayout,
	writeClientAppointmentsLayout,
	type ClientAppointmentsLayout,
} from "../lib/client-appointments-layout"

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

function AppointmentsHubLoading() {
	return <p className="text-muted-foreground text-sm">Loading…</p>
}

export function NotarizationHubContent() {
	const [hasMounted, setHasMounted] = React.useState(false)
	React.useEffect(() => {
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

	const [clientLayout, setClientLayout] = React.useState<ClientAppointmentsLayout>("list")
	React.useEffect(() => {
		setClientLayout(readClientAppointmentsLayout())
	}, [])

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

	if (!hasMounted || profileQ.isLoading) {
		return <AppointmentsHubLoading />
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
			<TabsList>
				<TabsTrigger value="sessions">Sessions</TabsTrigger>
				<TabsTrigger value="reviews">Document reviews</TabsTrigger>
				<TabsTrigger value="quicksign" className="gap-1.5">
					In-Person Session
					{resumableQuicksignCount > 0 ? (
						<Badge variant="secondary" className="px-1.5 text-[10px]">
							{resumableQuicksignCount}
						</Badge>
					) : null}
				</TabsTrigger>
			</TabsList>

			<TabsContent value="sessions" className="mt-0">
				<AppointmentsContent />
			</TabsContent>

			<TabsContent value="reviews" className="mt-0">
				<DocumentReviewsContent />
			</TabsContent>

			<TabsContent value="quicksign" className="mt-0">
				<EnpQuicksignSessionsContent />
			</TabsContent>
		</Tabs>
	)
}
