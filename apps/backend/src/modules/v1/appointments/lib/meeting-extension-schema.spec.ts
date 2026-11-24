import { getTableConfig } from "drizzle-orm/pg-core"

import { meetingExtensionEvents, meetingExtensionRequests } from "@repo/db/schema"

describe("meeting extension schema constraints", () => {
	it("declares the migration CHECK names so drizzle push keeps them", () => {
		const requests = getTableConfig(meetingExtensionRequests)
		const events = getTableConfig(meetingExtensionEvents)
		expect(requests.checks.map(check => check.name).sort()).toEqual([
			"meeting_extension_requests_fault_shape_chk",
			"meeting_extension_requests_kind_chk",
			"meeting_extension_requests_pending_shape_chk",
			"meeting_extension_requests_status_chk",
			"meeting_extension_requests_terminal_chk",
		])
		expect(events.checks.map(check => check.name)).toEqual(["meeting_extension_events_type_chk"])
	})

	it("uses the same foreign-key names as the migration", () => {
		const names = [
			...getTableConfig(meetingExtensionRequests).foreignKeys.map(key => key.getName()),
			...getTableConfig(meetingExtensionEvents).foreignKeys.map(key => key.getName()),
		].sort()
		expect(names).toEqual(
			[
				"meeting_extension_requests_appointment_id_appointments_id_fk",
				"meeting_extension_requests_session_room_id_session_rooms_id_fk",
				"meeting_extension_requests_requested_by_user_id_users_id_fk",
				"meeting_extension_requests_approved_by_user_id_users_id_fk",
				"meeting_extension_requests_closed_by_user_id_users_id_fk",
				"meeting_extension_events_request_id_meeting_extension_requests_id_fk",
				"meeting_extension_events_appointment_id_appointments_id_fk",
				"meeting_extension_events_actor_user_id_users_id_fk",
			].sort()
		)
	})
})
