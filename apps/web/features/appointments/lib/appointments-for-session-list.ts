import {
	normalizeSignerScheduleMinuteKey,
	type Appointment,
} from "@repo/contracts"

import { isSharedRenSignerSchedule } from "@/features/document-review/lib/ren-signer-meeting-schedules"

function schedulesMatch(a: string, b: string): boolean {
	return normalizeSignerScheduleMinuteKey(a) === normalizeSignerScheduleMinuteKey(b)
}

function childrenShareSchedule(children: Appointment[]): boolean {
	if (children.length <= 1) return true
	const first = children[0]!.scheduledAt
	return children.every(child => schedulesMatch(child.scheduledAt, first))
}

function stripChildRoleSuffix(title: string): string {
	return title.replace(/\s·\s(Client|Witness)(\s\d+)?$/i, "").trim() || title
}

/**
 * Session list/calendar visibility for split REN:
 * - Matching child schedules → one Start on the parent (hide sibling child rows).
 * - Different child schedules → show children only (hide parent shell).
 * Parent schedule editors stay on appointment details; this only collapses Start rows.
 */
export function appointmentsForSessionList(items: Appointment[]): Appointment[] {
	if (items.length <= 1) return items

	const byId = new Map(items.map(item => [item.id, item]))
	const childrenByParent = new Map<string, Appointment[]>()

	for (const item of items) {
		const parentId = item.parentAppointmentId?.trim()
		if (!parentId) continue
		const bucket = childrenByParent.get(parentId) ?? []
		bucket.push(item)
		childrenByParent.set(parentId, bucket)
	}

	const hideIds = new Set<string>()
	const replacements = new Map<string, Appointment>()

	for (const item of items) {
		const childIds = item.childAppointmentIds ?? []
		if (!childIds.length || item.parentAppointmentId) continue

		const listedChildren = childIds
			.map(id => byId.get(id))
			.filter((child): child is Appointment => Boolean(child))
		const slots = item.sessionSignerSlots ?? []
		const shared =
			slots.length > 0
				? isSharedRenSignerSchedule(slots)
				: listedChildren.length > 0
					? childrenShareSchedule(listedChildren)
					: false

		if (shared) {
			for (const id of childIds) hideIds.add(id)
			for (const child of listedChildren) hideIds.add(child.id)
		} else {
			hideIds.add(item.id)
		}
	}

	for (const [parentId, children] of childrenByParent) {
		const parent = byId.get(parentId)
		if (parent && !hideIds.has(parent.id)) {
			// Parent kept (shared) — ensure siblings are hidden even if childAppointmentIds was empty.
			if (childrenShareSchedule(children)) {
				for (const child of children) hideIds.add(child.id)
			}
			continue
		}
		if (parent && hideIds.has(parent.id)) {
			// Split parent shell hidden — children stay visible.
			continue
		}

		// Parent missing from this page of results.
		if (children.length >= 2 && childrenShareSchedule(children)) {
			const [keep, ...rest] = children.toSorted((a, b) => a.id.localeCompare(b.id))
			for (const child of rest) hideIds.add(child.id)
			if (keep) {
				replacements.set(keep.id, {
					...keep,
					id: parentId,
					title: stripChildRoleSuffix(keep.title),
					parentAppointmentId: null,
					childAppointmentIds: children.map(child => child.id),
					sessionSignerSlots: keep.sessionSignerSlots?.length
						? [
								{ role: "enp", scheduledAt: keep.scheduledAt },
								...children.map(child => {
									const nonEnp = (child.sessionSignerSlots ?? []).find(s => s.role !== "enp")
									return (
										nonEnp ?? {
											role: child.title.toLowerCase().includes("witness")
												? ("witness" as const)
												: ("principal" as const),
											scheduledAt: child.scheduledAt,
										}
									)
								}),
							]
						: keep.sessionSignerSlots,
				})
				hideIds.delete(keep.id)
			}
		}
	}

	return items
		.filter(item => !hideIds.has(item.id))
		.map(item => replacements.get(item.id) ?? item)
}
