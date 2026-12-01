-- BC-13 Electronic Notarial Book backfill
-- ATLAS REVIEW ONLY. Do not apply automatically. Do not run against the shared DEV
-- Supabase from a developer workstation without Atlas sign-off.
--
-- Why this exists: IEN and REN reserved registry_acts rows were often left
-- `incomplete` ("Awaiting notarization session" / "Awaiting end of notarization
-- session") until the ENP pressed Done or ended the meeting, even after the
-- QSIGN seal or DocOnChain project had already finished. The /registry list
-- also hid completed acts while the appointment was still in_session or
-- confirmed (Total Acts 0). The code fix publishes those acts going forward
-- and lists completed acts regardless of appointment status.
--
-- This script only completes remaining incomplete reserved/mid-session rows
-- whose linked quicksign project is already finished. It is idempotent and
-- does not invent entry numbers (those were allocated at quote payment / eDST).
-- It does not touch void acts or incomplete reasons a notary recorded by hand.

UPDATE registry_acts AS ra
SET
	completion_status = 'completed',
	incomplete_reason = NULL,
	incomplete_circumstances = NULL,
	updated_at = now()
FROM quicksign_projects AS qp
WHERE ra.completion_status = 'incomplete'
	AND ra.incomplete_reason IN (
		'Awaiting notarization session',
		'Awaiting end of notarization session',
		'Session ended without notarization'
	)
	AND ra.enp_user_id = qp.enp_user_id
	AND qp.status = 'completed'
	AND ra.description LIKE '%qlegal-file:' || qp.document_file_object_id || '%'
	AND (
		ra.appointment_id IS NULL
		OR qp.appointment_id IS NULL
		OR ra.appointment_id = qp.appointment_id
	)
	AND (
		(
			qp.signing_provider = 'qsign'
			AND qp.sealed_at IS NOT NULL
			AND qp.notarized_file_object_id IS NOT NULL
			AND btrim(qp.notarized_file_object_id) <> ''
		)
		OR qp.completed_at IS NOT NULL
		OR (
			qp.notarized_file_object_id IS NOT NULL
			AND btrim(qp.notarized_file_object_id) <> ''
		)
	);
