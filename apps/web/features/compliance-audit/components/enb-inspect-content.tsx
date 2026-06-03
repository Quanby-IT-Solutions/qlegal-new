"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"

import type { EnbEntry, EnbInspectResult, RequestEnbCopyResult } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import {
	useInspectEnbQuery,
	useRequestEnbCopyMutation,
} from "@/features/compliance-audit/api/compliance-audit.hooks"

function fmt(iso: string | null): string {
	if (!iso) return "—"
	const d = new Date(iso)
	return Number.isNaN(d.getTime()) ? iso.slice(0, 10) : d.toISOString().slice(0, 10)
}

function BookSummary({ data }: { data: EnbInspectResult }) {
	return (
		<div className="text-muted-foreground grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
			<p>
				<span className="text-foreground font-medium">ENP:</span> {data.enpName}
			</p>
			<p>
				<span className="text-foreground font-medium">Book:</span> {data.bookNo}
			</p>
			<p>
				<span className="text-foreground font-medium">Entries:</span> {data.actCount}
			</p>
			<p>
				<span className="text-foreground font-medium">Period:</span> {fmt(data.firstActAt)} –{" "}
				{fmt(data.lastActAt)}
			</p>
		</div>
	)
}

export function EnbInspectContent() {
	const searchParams = useSearchParams()
	const [enpUserId, setEnpUserId] = React.useState(searchParams.get("enpUserId") ?? "")
	const [bookNo, setBookNo] = React.useState(searchParams.get("bookNo") ?? "")
	const [offset, setOffset] = React.useState(0)
	const [copyResult, setCopyResult] = React.useState<RequestEnbCopyResult | null>(null)
	const limit = 50

	const filter = React.useMemo(
		() => ({
			enpUserId: enpUserId.trim(),
			bookNo: bookNo.trim(),
			limit,
			offset,
		}),
		[bookNo, enpUserId, offset]
	)

	const canQuery = Boolean(filter.enpUserId && filter.bookNo)
	const { data, isPending, isError, error, refetch } = useInspectEnbQuery(filter, canQuery)
	const requestCopy = useRequestEnbCopyMutation()

	const handleInspect = (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		setOffset(0)
		setCopyResult(null)
		void refetch()
	}

	const handleRequestCopy = async () => {
		if (!canQuery) return
		const result = await requestCopy.mutateAsync({ ...filter, note: "Virtual copy via ENF compliance" })
		setCopyResult(result)
	}

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader>
					<CardTitle>Locate book</CardTitle>
				</CardHeader>
				<CardContent>
					<form className="flex flex-wrap gap-3" onSubmit={handleInspect}>
						<Input
							placeholder="ENP user ID"
							aria-label="ENP user ID"
							value={enpUserId}
							onChange={e => setEnpUserId(e.target.value)}
							className="max-w-xs"
							required
						/>
						<Input
							placeholder="Book no."
							aria-label="Book number"
							value={bookNo}
							onChange={e => setBookNo(e.target.value)}
							className="max-w-xs"
							required
						/>
						<Button type="submit" disabled={!canQuery || isPending}>
							Inspect entries
						</Button>
					</form>
				</CardContent>
			</Card>

			{isError && (
				<div className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
					{error instanceof Error ? error.message : "Failed to load ENB entries"}
				</div>
			)}

			{data && (
				<Card>
					<CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
						<div className="space-y-2">
							<CardTitle>ENB entries (virtual copy)</CardTitle>
							<BookSummary data={data} />
						</div>
						<Button
							variant="secondary"
							size="sm"
							disabled={requestCopy.isPending}
							onClick={() => void handleRequestCopy()}
						>
							{requestCopy.isPending ? "Requesting…" : "Request virtual copy"}
						</Button>
					</CardHeader>
					<CardContent className="space-y-4">
						{copyResult && (
							<div className="bg-muted rounded-lg p-3 text-sm">
								Virtual copy recorded. Request ID:{" "}
								<code className="text-xs">{copyResult.requestId}</code> at{" "}
								{new Date(copyResult.requestedAt).toLocaleString()}
							</div>
						)}
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Act #</TableHead>
									<TableHead>Page</TableHead>
									<TableHead>Type</TableHead>
									<TableHead>Title</TableHead>
									<TableHead>Executed</TableHead>
									<TableHead>SC</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{data.entries.map((entry: EnbEntry) => (
									<TableRow key={entry.id}>
										<TableCell>{entry.actNumber}</TableCell>
										<TableCell>{entry.pageNo ?? "—"}</TableCell>
										<TableCell className="text-muted-foreground text-xs">
											{entry.actType}
										</TableCell>
										<TableCell className="max-w-[240px] truncate">{entry.title}</TableCell>
										<TableCell className="text-muted-foreground text-sm">
											{fmt(entry.executedAt)}
										</TableCell>
										<TableCell className="text-muted-foreground text-xs">
											{entry.scStatus}
										</TableCell>
									</TableRow>
								))}
								{data.entries.length === 0 && (
									<TableRow>
										<TableCell colSpan={6} className="text-muted-foreground text-center">
											No entries on this page.
										</TableCell>
									</TableRow>
								)}
							</TableBody>
						</Table>
						<div className="flex justify-end gap-2">
							<Button
								variant="outline"
								size="sm"
								disabled={offset === 0 || isPending}
								onClick={() => setOffset(Math.max(0, offset - limit))}
							>
								Previous
							</Button>
							<Button
								variant="outline"
								size="sm"
								disabled={data.entries.length < limit || isPending}
								onClick={() => setOffset(offset + limit)}
							>
								Next
							</Button>
						</div>
					</CardContent>
				</Card>
			)}
		</div>
	)
}
