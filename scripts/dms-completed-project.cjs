/**
 * A review can point to a completed placeholder while its actual signing project
 * owns the final PDF. Resolve only within that document, appointment and ENP.
 * Never borrow an artifact from another appointment or another notary.
 * SQL aliases h (handoff) and f (review file) must exist at the call site.
 */
const completedProjectJoin = `
 join quicksign_projects linked on linked.id=f.quicksign_project_id
   or (f.quicksign_project_id is null and linked.document_file_object_id=h.file_object_id)
 join lateral (
  select candidate.* from quicksign_projects candidate
  where candidate.document_file_object_id=linked.document_file_object_id
    and candidate.enp_user_id=linked.enp_user_id
    and (candidate.id=linked.id or
      (linked.appointment_id is not null and candidate.appointment_id=linked.appointment_id))
    and candidate.status='completed' and candidate.completed_at is not null
  order by (candidate.notarized_file_object_id is not null) desc,
    candidate.completed_at desc, candidate.id
  limit 1
 ) q on true
`
module.exports = { completedProjectJoin }
