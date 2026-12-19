"use client"

import * as React from "react"

import { formatIbpDate, ibpDateIssuanceYmd, parseIbpDate } from "@repo/contracts"

import { Input } from "@/core/components/ui/input"
import { manilaTodayKey } from "@/core/lib/manila-date-bounds"

import { ProfileDatePicker } from "./profile-date-picker"

/** Issuance date picker plus optional coverage year; stores the existing IBP long-form text. */
export function IbpDateFields({
	id,
	value,
	onChange,
}: {
	id: string
	value: string
	onChange: (value: string) => void
}) {
	const parsed = parseIbpDate(value)
	const issuanceYmd = parsed ? (ibpDateIssuanceYmd(value) ?? "") : ""
	const parsedForYear = parsed?.forYear ? String(parsed.forYear) : ""
	const [forYearDraft, setForYearDraft] = React.useState(parsedForYear)

	React.useEffect(() => {
		setForYearDraft(parsedForYear)
	}, [parsedForYear])

	function commit(ymd: string, year: string) {
		if (!ymd) {
			onChange("")
			return
		}
		const trimmed = year.trim()
		onChange(formatIbpDate(ymd, /^\d{4}$/.test(trimmed) ? trimmed : undefined))
	}

	return (
		<div className="flex flex-col gap-2 sm:flex-row sm:items-end">
			<div className="min-w-0 flex-1">
				<ProfileDatePicker
					id={id}
					value={issuanceYmd}
					max={manilaTodayKey()}
					onChange={ymd => commit(ymd, forYearDraft)}
				/>
			</div>
			<div className="flex items-center gap-2">
				<label
					htmlFor={`${id}-for-year`}
					className="text-muted-foreground text-sm whitespace-nowrap"
				>
					for
				</label>
				<Input
					id={`${id}-for-year`}
					inputMode="numeric"
					autoComplete="off"
					maxLength={4}
					placeholder="YYYY"
					className="w-24"
					value={forYearDraft}
					onChange={e => {
						const digits = e.target.value.replace(/\D/g, "").slice(0, 4)
						setForYearDraft(digits)
						if (digits === "" || digits.length === 4) {
							commit(issuanceYmd, digits)
						}
					}}
				/>
			</div>
		</div>
	)
}
