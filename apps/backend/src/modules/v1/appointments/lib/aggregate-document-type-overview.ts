import type { EnpDocumentTypeOverview } from "@repo/contracts"

import {
	isNotarizationActInstrumentLabel,
	isRecognizedInstrumentTitle,
} from "./known-document-instruments"
import { isSessionRecordingDocumentType } from "./resolve-instrument-document-type"

export interface DocumentTypeOverviewRow {
	appointmentId: string
	documentType: string | null
	enpDocumentTypeName: string | null
	appointmentTitle: string | null
	reviewRequestTitle: string | null
}

function looksLikeUploadedFilename(label: string): boolean {
	return /\.(pdf|docx?)$/i.test(label.trim())
}

function normalizeInstrumentLabel(value: string | null | undefined): string | null {
	const trimmed = value?.trim()
	if (
		!trimmed ||
		isSessionRecordingDocumentType(trimmed) ||
		looksLikeUploadedFilename(trimmed) ||
		isNotarizationActInstrumentLabel(trimmed)
	) {
		return null
	}
	return trimmed
}

function resolveAppointmentInstrumentLabel(
	rows: DocumentTypeOverviewRow[],
	singleBookedTypeByAppointment: ReadonlyMap<string, string>,
	enpCustomInstrumentNames: ReadonlySet<string>
): string | null {
	if (!rows.length) return null

	const appointmentId = rows[0]!.appointmentId
	const reviewRequestTitle =
		rows.map(row => normalizeInstrumentLabel(row.reviewRequestTitle)).find(Boolean) ?? null
	const appointmentTitle = normalizeInstrumentLabel(rows[0]?.appointmentTitle ?? null)
	const enpDocumentTypeName =
		rows.map(row => normalizeInstrumentLabel(row.enpDocumentTypeName)).find(Boolean) ?? null
	const singleBookedType = singleBookedTypeByAppointment.get(appointmentId)?.trim() ?? null

	const candidates = [
		reviewRequestTitle,
		appointmentTitle,
		enpDocumentTypeName,
		normalizeInstrumentLabel(singleBookedType),
		...rows.map(row => normalizeInstrumentLabel(row.documentType)),
	]

	for (const candidate of candidates) {
		if (candidate && isRecognizedInstrumentTitle(candidate, enpCustomInstrumentNames)) {
			return candidate
		}
	}

	return null
}

export function resolveMeetingDocumentTypeLabel(
	row: DocumentTypeOverviewRow,
	singleBookedTypeByAppointment: ReadonlyMap<string, string>,
	enpCustomInstrumentNames: ReadonlySet<string> = new Set()
): string | null {
	return resolveAppointmentInstrumentLabel(
		[row],
		singleBookedTypeByAppointment,
		enpCustomInstrumentNames
	)
}

export function aggregateDocumentTypeOverview(
	rows: DocumentTypeOverviewRow[],
	singleBookedTypeByAppointment: ReadonlyMap<string, string>,
	enpCustomInstrumentNames: ReadonlySet<string> = new Set(),
	limit = 5
): { items: { key: string; label: string; value: number }[]; total: number } {
	const rowsByAppointment = new Map<string, DocumentTypeOverviewRow[]>()
	for (const row of rows) {
		const bucket = rowsByAppointment.get(row.appointmentId) ?? []
		bucket.push(row)
		rowsByAppointment.set(row.appointmentId, bucket)
	}

	const counts = new Map<string, { label: string; value: number }>()

	for (const appointmentRows of rowsByAppointment.values()) {
		const label = resolveAppointmentInstrumentLabel(
			appointmentRows,
			singleBookedTypeByAppointment,
			enpCustomInstrumentNames
		)
		if (!label) continue

		const key = label.toLowerCase()
		const current = counts.get(key)
		counts.set(key, {
			label: current?.label ?? label,
			value: (current?.value ?? 0) + appointmentRows.length,
		})
	}

	const items = [...counts.entries()]
		.map(([key, item]) => ({ key, label: item.label, value: item.value }))
		.sort((left, right) => right.value - left.value || left.label.localeCompare(right.label))
		.slice(0, limit)

	const total = [...counts.values()].reduce((sum, item) => sum + item.value, 0)

	return { items, total }
}

export function mergeDocumentTypeOverviews(
	primary: EnpDocumentTypeOverview,
	secondary: EnpDocumentTypeOverview,
	limit = 5
): EnpDocumentTypeOverview {
	const counts = new Map<string, { label: string; value: number }>()

	for (const source of [primary, secondary]) {
		for (const item of source.items) {
			const current = counts.get(item.key)
			counts.set(item.key, {
				label: current?.label ?? item.label,
				value: (current?.value ?? 0) + item.value,
			})
		}
	}

	const items = [...counts.entries()]
		.map(([key, item]) => ({ key, label: item.label, value: item.value }))
		.sort((left, right) => right.value - left.value || left.label.localeCompare(right.label))
		.slice(0, limit)

	const total = [...counts.values()].reduce((sum, item) => sum + item.value, 0)

	return { items, total }
}
