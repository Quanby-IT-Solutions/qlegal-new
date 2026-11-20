"use client"

import * as React from "react"
import { Cancel01Icon, Search01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { ListPendingPrincipalIenQuicksignResponse } from "@repo/contracts"

import {
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupInput,
} from "@/core/components/ui/input-group"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { cn } from "@/core/lib/utils"
import { usePendingPrincipalIenQuicksignQuery } from "@/features/appointments/api/appointments.hooks"
import { DocumentReviewPagination } from "@/features/document-review/components/document-review-pagination"
import { clampPage } from "@/features/document-review/lib/document-review-pagination"
import { env } from "@/env"

import {
	readClientAppointmentsLayout,
	resolveCardLayout,
	writeClientAppointmentsLayout,
	type ClientAppointmentsLayout,
} from "../lib/client-appointments-layout"
import { ClientAppointmentsLayoutToggle } from "./client-appointments-layout-toggle"
import { PrincipalIenSigningCard } from "./principal-ien-signing-card"

export function PrincipalIenSigningContent({
	layout: controlledLayout,
	viewControls,
}: { layout?: ClientAppointmentsLayout; viewControls?: React.ReactNode } = {}) {
	const isMobile = useIsMobile()
	const [layout, setLayout] = React.useState<ClientAppointmentsLayout>("list")
	const [layoutReady, setLayoutReady] = React.useState(false)
	React.useEffect(() => {
		setLayout(readClientAppointmentsLayout())
		setLayoutReady(true)
	}, [])

	const cardLayout = isMobile ? "grid" : resolveCardLayout(controlledLayout ?? layout)
	const [page, setPage] = React.useState(1)
	const listQ = usePendingPrincipalIenQuicksignQuery()
	const items = (listQ.data as ListPendingPrincipalIenQuicksignResponse | undefined)?.items ?? []

	const [search, setSearch] = React.useState("")
	const deferredSearch = React.useDeferredValue(search)
	const terms = deferredSearch.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean)
	const filteredItems = items.filter(item => {
		const text = [item.documentTitle, item.enpName].join(" ").toLocaleLowerCase()
		return terms.every(term => text.includes(term))
	})
	React.useEffect(() => {
		setPage(1)
	}, [deferredSearch])
	const currentPage = clampPage(page, filteredItems.length, 10)
	const pageItems = filteredItems.slice((currentPage - 1) * 10, currentPage * 10)

	function handleLayoutChange(next: ClientAppointmentsLayout) {
		setLayout(next)
		writeClientAppointmentsLayout(next)
	}

	return (
		<div className="w-full space-y-6">
			<div className="flex flex-wrap items-center gap-2">
				<InputGroup className="bg-card h-10 min-w-0 flex-1 rounded-xl">
					<InputGroupAddon aria-hidden>
						<HugeiconsIcon icon={Search01Icon} className="size-4" />
					</InputGroupAddon>
					<InputGroupInput
						type="search"
						value={search}
						onChange={event => setSearch(event.target.value)}
						onKeyDown={event => {
							if (event.key === "Escape") setSearch("")
						}}
						placeholder="Search document or ENP name…"
						aria-label="Search signing sessions by document or ENP name"
						className="[&::-webkit-search-cancel-button]:hidden"
					/>
					{search && (
						<InputGroupAddon align="inline-end">
							<InputGroupButton
								size="icon-xs"
								aria-label="Clear search"
								onClick={() => setSearch("")}
							>
								<HugeiconsIcon icon={Cancel01Icon} className="size-3.5" />
							</InputGroupButton>
						</InputGroupAddon>
					)}
				</InputGroup>
				<div className="shrink-0">{viewControls}</div>
			</div>
			<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
				<p className="text-muted-foreground max-w-3xl text-sm leading-relaxed">
					Resume in-person IEN sessions when it is your turn to sign. You can leave and return later
					— your progress is saved on the server.
				</p>
				{layoutReady && !controlledLayout ? (
					<div className="hidden sm:block">
						<ClientAppointmentsLayoutToggle layout={layout} onChange={handleLayoutChange} />
					</div>
				) : null}
			</div>

			{listQ.isError ? (
				<p className="text-destructive text-sm">
					Could not load signing sessions. Is the API running at {env.NEXT_PUBLIC_API_BASE_URL}?
				</p>
			) : null}

			{listQ.isLoading || !layoutReady ? (
				<div className="text-muted-foreground text-sm">Loading…</div>
			) : filteredItems.length === 0 ? (
				<div className="text-muted-foreground rounded-xl border border-dashed p-10 text-center text-sm">
					{items.length > 0
						? "No signing sessions match your search."
						: "No pending IEN signatures. When your notary starts an IEN session and it is your turn, it will appear here."}
				</div>
			) : (
				<>
					{cardLayout === "list" ? (
						<div className="bg-card hidden overflow-x-auto rounded-2xl border lg:block">
							<table className="w-full text-sm">
								<thead className="text-muted-foreground border-b">
									<tr>
										{[
											"Document / Service",
											"ENP",
											"Role",
											...(!HIDE_SCHEDULE_TIMES ? ["Date & Time"] : []),
											"Status",
											"Actions",
										].map(label => (
											<th key={label} className="px-4 py-3 text-left font-medium last:text-right">
												{label}
											</th>
										))}
									</tr>
								</thead>
								<tbody>
									{pageItems.map(item => (
										<PrincipalIenSigningCard
											key={`${item.appointmentId}:${item.documentFileId}:${item.signerRole}`}
											item={item}
											table
										/>
									))}
								</tbody>
							</table>
						</div>
					) : null}
					<div
						className={cn(
							"grid gap-3 md:grid-cols-2 xl:grid-cols-3",
							cardLayout === "list" && "lg:hidden"
						)}
					>
						{pageItems.map(item => (
							<div
								key={`${item.appointmentId}:${item.documentFileId}:${item.signerRole}`}
								className={cn(
									"bg-card overflow-hidden rounded-xl border shadow-xs",
									cardLayout === "grid" && "h-full"
								)}
							>
								<PrincipalIenSigningCard item={item} layout="grid" />
							</div>
						))}
					</div>
					<DocumentReviewPagination
						page={currentPage}
						pageSize={10}
						total={filteredItems.length}
						onPageChange={setPage}
						ariaLabel="Signing sessions pages"
					/>
				</>
			)}
		</div>
	)
}
