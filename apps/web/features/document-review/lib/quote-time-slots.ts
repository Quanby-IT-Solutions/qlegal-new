export const QUOTE_PROPOSED_SLOT_COUNT = 5

export type QuoteTimeSlotDraft = { date: string; time: string }

export function emptyQuoteTimeSlots(): QuoteTimeSlotDraft[] {
	return Array.from({ length: QUOTE_PROPOSED_SLOT_COUNT }, () => ({ date: "", time: "" }))
}

export function isoToQuoteSlot(iso: string): QuoteTimeSlotDraft | null {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return null
	const yyyy = d.getFullYear()
	const mm = String(d.getMonth() + 1).padStart(2, "0")
	const dd = String(d.getDate()).padStart(2, "0")
	const hh = String(d.getHours()).padStart(2, "0")
	const mi = String(d.getMinutes()).padStart(2, "0")
	return { date: `${yyyy}-${mm}-${dd}`, time: `${hh}:${mi}` }
}

export function quoteSlotToIso(slot: QuoteTimeSlotDraft): string | null {
	if (!slot.date || !slot.time) return null
	const d = new Date(`${slot.date}T${slot.time}:00`)
	if (Number.isNaN(d.getTime())) return null
	return d.toISOString()
}

export function quoteSlotsToIsos(slots: QuoteTimeSlotDraft[]): string[] {
	return slots.map(quoteSlotToIso).filter((v): v is string => Boolean(v))
}

function padSlots(slots: QuoteTimeSlotDraft[]): QuoteTimeSlotDraft[] {
	const next = [...slots]
	while (next.length < QUOTE_PROPOSED_SLOT_COUNT) {
		next.push({ date: "", time: "" })
	}
	return next.slice(0, QUOTE_PROPOSED_SLOT_COUNT)
}

/** Next five weekdays at 10:00 AM local time (skipping today if past 10 AM). */
export function buildDefaultWeekdayQuoteSlots(): QuoteTimeSlotDraft[] {
	const slots: QuoteTimeSlotDraft[] = []
	const cursor = new Date()
	cursor.setHours(10, 0, 0, 0)
	if (cursor.getTime() <= Date.now()) {
		cursor.setDate(cursor.getDate() + 1)
		cursor.setHours(10, 0, 0, 0)
	}

	while (slots.length < QUOTE_PROPOSED_SLOT_COUNT) {
		const day = cursor.getDay()
		if (day !== 0 && day !== 6) {
			const yyyy = cursor.getFullYear()
			const mm = String(cursor.getMonth() + 1).padStart(2, "0")
			const dd = String(cursor.getDate()).padStart(2, "0")
			slots.push({ date: `${yyyy}-${mm}-${dd}`, time: "10:00" })
		}
		cursor.setDate(cursor.getDate() + 1)
		cursor.setHours(10, 0, 0, 0)
	}

	return slots
}

export function slotsFromClientProposals(isos: string[]): QuoteTimeSlotDraft[] {
	const fromClient = isos
		.map(isoToQuoteSlot)
		.filter((slot): slot is QuoteTimeSlotDraft => Boolean(slot))
	return padSlots(fromClient)
}

/** Copy slot 1 across the next four weeks at the same weekday/time. */
export function spreadWeeklyFromFirst(slots: QuoteTimeSlotDraft[]): QuoteTimeSlotDraft[] {
	const first = slots[0]
	if (!first?.date || !first.time) return slots

	const base = new Date(`${first.date}T${first.time}:00`)
	if (Number.isNaN(base.getTime())) return slots

	const next: QuoteTimeSlotDraft[] = [first]
	for (let i = 1; i < QUOTE_PROPOSED_SLOT_COUNT; i++) {
		const d = new Date(base)
		d.setDate(d.getDate() + i * 7)
		const yyyy = d.getFullYear()
		const mm = String(d.getMonth() + 1).padStart(2, "0")
		const dd = String(d.getDate()).padStart(2, "0")
		const hh = String(d.getHours()).padStart(2, "0")
		const mi = String(d.getMinutes()).padStart(2, "0")
		next.push({ date: `${yyyy}-${mm}-${dd}`, time: `${hh}:${mi}` })
	}
	return next
}

export function validateQuoteSlotsForSubmit(slots: QuoteTimeSlotDraft[]): string | null {
	if (slots.length !== QUOTE_PROPOSED_SLOT_COUNT) {
		return `Add exactly ${QUOTE_PROPOSED_SLOT_COUNT} proposed times`
	}

	const isos: string[] = []
	for (let i = 0; i < slots.length; i++) {
		const iso = quoteSlotToIso(slots[i]!)
		if (!iso) {
			return `Complete date and time for option ${i + 1}`
		}
		if (new Date(iso).getTime() <= Date.now()) {
			return `Option ${i + 1} must be in the future`
		}
		isos.push(iso)
	}

	const unique = new Set(isos.map(iso => new Date(iso).getTime()))
	if (unique.size !== isos.length) {
		return "Each proposed time must be different"
	}

	return null
}
