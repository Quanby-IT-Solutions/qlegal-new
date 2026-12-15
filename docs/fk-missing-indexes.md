# Missing foreign-key indexes (production)

Generated: 2026-12-14T03:09:30.030Z

## Summary

| Metric | Value |
|---|---|
| Total foreign keys (`public`) | 477 |
| FKs **without** a covering index | **182** |
| Tables affected | 100 |

Postgres (and advisors like Supabase) flag child-table FK columns that are not the **leading columns** of any index. Without those indexes, joins and parent `DELETE`/`UPDATE` checks can degrade into sequential scans.

## What to do (and what not to do)

### Do

1. **Add indexes** on the FK columns (child table), not drop the FKs.
2. Use **`CREATE INDEX CONCURRENTLY`** in production so writes are not blocked for long.
3. Ship indexes via a controlled migration/ops window; prefer **batched** creates (P0 first).
4. Mirror the same indexes in Drizzle schema / migrations so staging and future resets stay aligned.
5. Re-run the inventory query after each batch to confirm the count drops.

### Do not

- Do **not** drop the foreign keys to “clear” the advisor warning.
- Do **not** use `UNIQUE` indexes unless the column is actually unique.
- Do **not** create all 182 indexes in one burst during peak traffic.
- Adding indexes does **not** delete or cascade application data.

### Expected impact

| Area | Effect |
|---|---|
| App behavior / APIs | Unchanged |
| Reads / joins on FK cols | Usually faster |
| Writes (INSERT/UPDATE FK col/DELETE child) | Slightly slower (index maintenance) |
| During `CREATE INDEX CONCURRENTLY` | Extra CPU/IO until build finishes |

## Priority triage

| Priority | Rule | Count |
|---|---|---|
| **P0** | Table ≈ ≥ 1,000 live rows | 26 |
| **P1** | Smaller but hot product tables (ENP/QSign/session/registry/etc.) | 29 |
| **P2** | Remaining / sparse tables | 127 |

Start with P0, then P1. P2 can wait unless a specific feature path is slow.

## P0 — create first

### `google_calendar_jobs` (~22,861 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `google_calendar_jobs_appointment_id_appointments_id_fkey` | `appointment_id` | `appointments` | CASCADE |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS google_calendar_jobs_appointment_id_idx
  ON public.google_calendar_jobs (appointment_id);

```

### `dm_messages` (~20,955 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `dm_messages_sender_user_id_users_id_fkey` | `sender_user_id` | `users` | CASCADE |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS dm_messages_sender_user_id_idx
  ON public.dm_messages (sender_user_id);

```

### `hyperverge_transactions` (~4,983 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `hyperverge_transactions_id_image_file_id_file_objects_id_fkey` | `id_image_file_id` | `file_objects` | SET NULL |
| `hyperverge_transactions_selfie_file_id_file_objects_id_fkey` | `selfie_file_id` | `file_objects` | SET NULL |
| `hyperverge_transactions_verified_by_user_id_users_id_fk` | `verified_by_user_id` | `users` | SET NULL |
| `hyperverge_transactions_zxS0kRW38Qbi_fkey` | `id_image_back_file_id` | `file_objects` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS hyperverge_transactions_id_image_file_id_idx
  ON public.hyperverge_transactions (id_image_file_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS hyperverge_transactions_selfie_file_id_idx
  ON public.hyperverge_transactions (selfie_file_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS hyperverge_transactions_verified_by_user_id_idx
  ON public.hyperverge_transactions (verified_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS hyperverge_transactions_id_image_back_file_id_idx
  ON public.hyperverge_transactions (id_image_back_file_id);

```

### `dm_conversations` (~4,670 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `dm_conversations_team_archived_by_user_id_users_id_fkey` | `team_archived_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS dm_conversations_team_archived_by_user_id_idx
  ON public.dm_conversations (team_archived_by_user_id);

```

### `sessions` (~4,515 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `sessions_user_id_users_id_fkey` | `user_id` | `users` | CASCADE |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS sessions_user_id_idx
  ON public.sessions (user_id);

```

### `client_profiles` (~2,846 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `client_profiles_SQ0ytcBTmohX_fkey` | `latest_hyperverge_txn_id` | `hyperverge_transactions` | SET NULL |
| `client_profiles_sub_org_id_sub_orgs_id_fkey` | `sub_org_id` | `sub_orgs` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS client_profiles_latest_hyperverge_txn_id_idx
  ON public.client_profiles (latest_hyperverge_txn_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS client_profiles_sub_org_id_idx
  ON public.client_profiles (sub_org_id);

```

### `sub_orgs` (~2,411 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `sub_orgs_logo_file_object_id_file_objects_id_fkey` | `logo_file_object_id` | `file_objects` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS sub_orgs_logo_file_object_id_idx
  ON public.sub_orgs (logo_file_object_id);

```

### `payment_intents` (~2,238 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `payment_intents_admin_actor_id_users_id_fkey` | `admin_actor_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS payment_intents_admin_actor_id_idx
  ON public.payment_intents (admin_actor_id);

```

### `document_review_request_files` (~1,867 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `document_review_request_files_I4LZsOj1wv1L_fkey` | `enp_document_type_id` | `enp_document_types` | SET NULL |
| `document_review_request_files_removed_by_user_id_users_id_fkey` | `removed_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS document_review_request_files_enp_document_type_id_idx
  ON public.document_review_request_files (enp_document_type_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS document_review_request_files_removed_by_user_id_idx
  ON public.document_review_request_files (removed_by_user_id);

```

### `meeting_signature_requests` (~1,805 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `meeting_signature_requests_b10PJlACoGGa_fkey` | `document_file_object_id` | `file_objects` | CASCADE |
| `meeting_signature_requests_signer_user_id_users_id_fkey` | `signer_user_id` | `users` | CASCADE |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS meeting_signature_requests_document_file_object_id_idx
  ON public.meeting_signature_requests (document_file_object_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS meeting_signature_requests_signer_user_id_idx
  ON public.meeting_signature_requests (signer_user_id);

```

### `ien_notarial_attestations` (~1,752 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `ien_notarial_attestations_MTGYt2D1tXe8_fkey` | `document_file_object_id` | `file_objects` | RESTRICT |
| `ien_notarial_attestations_user_id_users_id_fkey` | `user_id` | `users` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS ien_notarial_attestations_document_file_object_id_idx
  ON public.ien_notarial_attestations (document_file_object_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS ien_notarial_attestations_user_id_idx
  ON public.ien_notarial_attestations (user_id);

```

### `document_review_requests` (~1,529 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `document_review_requests_hw9UCsufQJYd_fkey` | `quote_billing_company_id` | `client_billing_accounts` | SET NULL |
| `document_review_requests_jszpxvBXh2vj_fkey` | `active_quicksign_project_id` | `quicksign_projects` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS document_review_requests_quote_billing_company_id_idx
  ON public.document_review_requests (quote_billing_company_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS document_review_requests_active_quicksign_project_id_idx
  ON public.document_review_requests (active_quicksign_project_id);

```

### `quicksign_signers` (~1,500 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `quicksign_signers_user_id_users_id_fk` | `user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS quicksign_signers_user_id_idx
  ON public.quicksign_signers (user_id);

```

### `livekit_participant_sessions` (~1,449 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `livekit_participant_sessions_participant_user_id_users_id_fkey` | `participant_user_id` | `users` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS livekit_participant_sessions_participant_user_id_idx
  ON public.livekit_participant_sessions (participant_user_id);

```

### `client_token_ledger` (~1,264 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `client_token_ledger_diujcoIyjTWN_fkey` | `source_ledger_id` | `client_token_ledger` | SET NULL |
| `client_token_ledger_yqUSeC2lV48U_fkey` | `postpaid_statement_id` | `postpaid_statements` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS client_token_ledger_source_ledger_id_idx
  ON public.client_token_ledger (source_ledger_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS client_token_ledger_postpaid_statement_id_idx
  ON public.client_token_ledger (postpaid_statement_id);

```

### `signing_document_fields` (~1,250 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `signing_document_fields_document_file_object_id_file_objects_id` | `document_file_object_id` | `file_objects` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS signing_document_fields_document_file_object_id_idx
  ON public.signing_document_fields (document_file_object_id);

```

### `appointments` (~1,245 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `appointments_j18nvqJ51xew_fkey` | `quote_billing_company_id` | `client_billing_accounts` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS appointments_quote_billing_company_id_idx
  ON public.appointments (quote_billing_company_id);

```



## P1 — hot product paths

### `quicksign_projects` (~950 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `quicksign_projects_document_file_object_id_file_objects_id_fkey` | `document_file_object_id` | `file_objects` | RESTRICT |
| `quicksign_projects_original_notarized_file_object_id_fkey` | `original_notarized_file_object_id` | `file_objects` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS quicksign_projects_document_file_object_id_idx
  ON public.quicksign_projects (document_file_object_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS quicksign_projects_original_notarized_file_object_id_idx
  ON public.quicksign_projects (original_notarized_file_object_id);

```

### `registry_acts` (~762 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `registry_acts_v6wIDv3xTam9_fkey` | `void_request_attachment_file_id` | `file_objects` | SET NULL |
| `registry_acts_void_requested_by_user_id_users_id_fkey` | `void_requested_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS registry_acts_void_request_attachment_file_id_idx
  ON public.registry_acts (void_request_attachment_file_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS registry_acts_void_requested_by_user_id_idx
  ON public.registry_acts (void_requested_by_user_id);

```

### `meeting_enb_signature_requests` (~758 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `meeting_enb_signature_requests_signer_user_id_users_id_fkey` | `signer_user_id` | `users` | CASCADE |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS meeting_enb_signature_requests_signer_user_id_idx
  ON public.meeting_enb_signature_requests (signer_user_id);

```

### `session_rooms` (~658 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `session_rooms_meeting_paused_by_user_id_users_id_fkey` | `meeting_paused_by_user_id` | `users` | SET NULL |
| `session_rooms_recording_file_object_id_file_objects_id_fkey` | `recording_file_object_id` | `file_objects` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS session_rooms_meeting_paused_by_user_id_idx
  ON public.session_rooms (meeting_paused_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS session_rooms_recording_file_object_id_idx
  ON public.session_rooms (recording_file_object_id);

```

### `enp_profiles` (~323 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `enp_profiles_433gBKecFL41_fkey` | `commission_certificate_reviewed_by_user_id` | `users` | SET NULL |
| `enp_profiles_5ZXSnZINrud5_fkey` | `commission_certificate_file_object_id` | `file_objects` | SET NULL |
| `enp_profiles_EJDR2xUUauRg_fkey` | `commission_certificate_revoked_by_user_id` | `users` | SET NULL |
| `enp_profiles_RkcQjPhMBDAc_fkey` | `commission_certificate_uploaded_by_user_id` | `users` | SET NULL |
| `enp_profiles_certificate_file_object_id_file_objects_id_fkey` | `certificate_file_object_id` | `file_objects` | SET NULL |
| `enp_profiles_ibp_card_file_object_id_file_objects_id_fkey` | `ibp_card_file_object_id` | `file_objects` | SET NULL |
| `enp_profiles_ibp_card_file_object_id_fkey` | `ibp_card_file_object_id` | `file_objects` | SET NULL |
| `enp_profiles_jeCWwQl63PYE_fkey` | `lawyer_verification_reviewed_by_user_id` | `users` | SET NULL |
| `enp_profiles_lawyer_verification_reviewed_by_user_id_fkey` | `lawyer_verification_reviewed_by_user_id` | `users` | SET NULL |
| `enp_profiles_mcle_card_file_object_id_file_objects_id_fkey` | `mcle_card_file_object_id` | `file_objects` | SET NULL |
| `enp_profiles_mcle_card_file_object_id_fkey` | `mcle_card_file_object_id` | `file_objects` | SET NULL |
| `enp_profiles_oBuxBTlqwRvz_fkey` | `latest_hyperverge_txn_id` | `hyperverge_transactions` | SET NULL |
| `enp_profiles_onboarding_partner_id_onboarding_partners_id_fkey` | `onboarding_partner_id` | `onboarding_partners` | SET NULL |
| `enp_profiles_ptr_receipt_file_object_id_file_objects_id_fkey` | `ptr_receipt_file_object_id` | `file_objects` | SET NULL |
| `enp_profiles_ptr_receipt_file_object_id_fkey` | `ptr_receipt_file_object_id` | `file_objects` | SET NULL |
| `enp_profiles_sub_org_id_sub_orgs_id_fkey` | `sub_org_id` | `sub_orgs` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS enp_profiles_commission_certificate_reviewed_by_user_id_idx
  ON public.enp_profiles (commission_certificate_reviewed_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enp_profiles_commission_certificate_file_object_id_idx
  ON public.enp_profiles (commission_certificate_file_object_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enp_profiles_commission_certificate_revoked_by_user_id_idx
  ON public.enp_profiles (commission_certificate_revoked_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enp_profiles_commission_certificate_uploaded_by_user_id_idx
  ON public.enp_profiles (commission_certificate_uploaded_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enp_profiles_certificate_file_object_id_idx
  ON public.enp_profiles (certificate_file_object_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enp_profiles_ibp_card_file_object_id_idx
  ON public.enp_profiles (ibp_card_file_object_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enp_profiles_lawyer_verification_reviewed_by_user_id_idx
  ON public.enp_profiles (lawyer_verification_reviewed_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enp_profiles_mcle_card_file_object_id_idx
  ON public.enp_profiles (mcle_card_file_object_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enp_profiles_latest_hyperverge_txn_id_idx
  ON public.enp_profiles (latest_hyperverge_txn_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enp_profiles_onboarding_partner_id_idx
  ON public.enp_profiles (onboarding_partner_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enp_profiles_ptr_receipt_file_object_id_idx
  ON public.enp_profiles (ptr_receipt_file_object_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enp_profiles_sub_org_id_idx
  ON public.enp_profiles (sub_org_id);

```

### `qsign_document_access` (~229 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `qsign_document_access_verifier_view_changed_by_user_id_fkey` | `verifier_view_changed_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS qsign_document_access_verifier_view_changed_by_user_id_idx
  ON public.qsign_document_access (verifier_view_changed_by_user_id);

```

### `qsign_verification_events` (~223 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `qsign_verification_events_actor_user_id_fkey` | `actor_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS qsign_verification_events_actor_user_id_idx
  ON public.qsign_verification_events (actor_user_id);

```

### `notarized_document_revisions` (~8 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `notarized_document_revisions_base_access_id_fkey` | `base_access_id` | `qsign_document_access` | RESTRICT |
| `notarized_document_revisions_published_by_user_id_fkey` | `published_by_user_id` | `users` | RESTRICT |
| `notarized_document_revisions_result_access_id_fkey` | `result_access_id` | `qsign_document_access` | RESTRICT |
| `notarized_document_revisions_result_file_object_id_fkey` | `result_file_object_id` | `file_objects` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS notarized_document_revisions_base_access_id_idx
  ON public.notarized_document_revisions (base_access_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS notarized_document_revisions_published_by_user_id_idx
  ON public.notarized_document_revisions (published_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS notarized_document_revisions_result_access_id_idx
  ON public.notarized_document_revisions (result_access_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS notarized_document_revisions_result_file_object_id_idx
  ON public.notarized_document_revisions (result_file_object_id);

```



## P2 — remaining

### `session_room_guest_invites` (~194 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `session_room_guest_invites_accepted_by_user_id_fkey` | `accepted_by_user_id` | `users` | SET NULL |
| `session_room_guest_invites_invited_by_user_id_users_id_fkey` | `invited_by_user_id` | `users` | CASCADE |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS session_room_guest_invites_accepted_by_user_id_idx
  ON public.session_room_guest_invites (accepted_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS session_room_guest_invites_invited_by_user_id_idx
  ON public.session_room_guest_invites (invited_by_user_id);

```

### `document_review_file_versions` (~185 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `document_review_file_versions_uploaded_by_user_id_users_id_fkey` | `uploaded_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS document_review_file_versions_uploaded_by_user_id_idx
  ON public.document_review_file_versions (uploaded_by_user_id);

```

### `postpaid_waive_requests` (~148 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `postpaid_waive_requests_decided_by_user_id_users_id_fkey` | `decided_by_user_id` | `users` | SET NULL |
| `postpaid_waive_requests_refund_proof_file_object_id_file_object` | `refund_proof_file_object_id` | `file_objects` | SET NULL |
| `postpaid_waive_requests_user_id_users_id_fkey` | `user_id` | `users` | CASCADE |
| `postpaid_waive_requests_workspace_sub_org_id_sub_orgs_id_fkey` | `workspace_sub_org_id` | `sub_orgs` | CASCADE |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS postpaid_waive_requests_decided_by_user_id_idx
  ON public.postpaid_waive_requests (decided_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS postpaid_waive_requests_refund_proof_file_object_id_idx
  ON public.postpaid_waive_requests (refund_proof_file_object_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS postpaid_waive_requests_user_id_idx
  ON public.postpaid_waive_requests (user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS postpaid_waive_requests_workspace_sub_org_id_idx
  ON public.postpaid_waive_requests (workspace_sub_org_id);

```

### `chatbot_document_uploads` (~142 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `chatbot_document_uploads_YyHv0dkUPVOx_fkey` | `knowledge_item_id` | `chatbot_knowledge_items` | SET NULL |
| `chatbot_document_uploads_reviewed_by_users_id_fkey` | `reviewed_by` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS chatbot_document_uploads_knowledge_item_id_idx
  ON public.chatbot_document_uploads (knowledge_item_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS chatbot_document_uploads_reviewed_by_idx
  ON public.chatbot_document_uploads (reviewed_by);

```

### `session_presence_captures` (~75 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `session_presence_captures_user_id_users_id_fkey` | `user_id` | `users` | CASCADE |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS session_presence_captures_user_id_idx
  ON public.session_presence_captures (user_id);

```

### `chatbot_knowledge_items` (~73 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `chatbot_knowledge_items_created_by_users_id_fkey` | `created_by` | `users` | SET NULL |
| `chatbot_knowledge_items_updated_by_users_id_fkey` | `updated_by` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS chatbot_knowledge_items_created_by_idx
  ON public.chatbot_knowledge_items (created_by);

CREATE INDEX CONCURRENTLY IF NOT EXISTS chatbot_knowledge_items_updated_by_idx
  ON public.chatbot_knowledge_items (updated_by);

```

### `google_calendar_oauth_states` (~50 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `google_calendar_oauth_states_user_id_users_id_fkey` | `user_id` | `users` | CASCADE |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS google_calendar_oauth_states_user_id_idx
  ON public.google_calendar_oauth_states (user_id);

```

### `meeting_extension_events` (~40 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `meeting_extension_events_actor_user_id_users_id_fkey` | `actor_user_id` | `users` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS meeting_extension_events_actor_user_id_idx
  ON public.meeting_extension_events (actor_user_id);

```

### `pending_guest_invite_qchat_messages` (~39 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `pending_guest_invite_qchat_messages_appointment_id_appointments` | `appointment_id` | `appointments` | CASCADE |
| `pending_guest_invite_qchat_messages_clRFBOCEeOuS_fkey` | `appointment_id` | `appointments` | CASCADE |
| `pending_guest_invite_qchat_messages_dohaH6AKNUW2_fkey` | `sender_user_id` | `users` | CASCADE |
| `pending_guest_invite_qchat_messages_sender_user_id_users_id_fke` | `sender_user_id` | `users` | CASCADE |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS pending_guest_invite_qchat_messages_appointment_id_idx
  ON public.pending_guest_invite_qchat_messages (appointment_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS pending_guest_invite_qchat_messages_sender_user_id_idx
  ON public.pending_guest_invite_qchat_messages (sender_user_id);

```

### `client_wallet_ledger` (~35 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `client_wallet_ledger_EQ1KvBWxKkyF_fkey` | `refund_request_id` | `payment_refund_requests` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS client_wallet_ledger_refund_request_id_idx
  ON public.client_wallet_ledger (refund_request_id);

```

### `meeting_extension_requests` (~30 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `meeting_extension_requests_approved_by_user_id_users_id_fkey` | `approved_by_user_id` | `users` | RESTRICT |
| `meeting_extension_requests_closed_by_user_id_users_id_fkey` | `closed_by_user_id` | `users` | RESTRICT |
| `meeting_extension_requests_eWhyQTXhDQE7_fkey` | `session_room_id` | `session_rooms` | CASCADE |
| `meeting_extension_requests_requested_by_user_id_users_id_fkey` | `requested_by_user_id` | `users` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS meeting_extension_requests_approved_by_user_id_idx
  ON public.meeting_extension_requests (approved_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS meeting_extension_requests_closed_by_user_id_idx
  ON public.meeting_extension_requests (closed_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS meeting_extension_requests_session_room_id_idx
  ON public.meeting_extension_requests (session_room_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS meeting_extension_requests_requested_by_user_id_idx
  ON public.meeting_extension_requests (requested_by_user_id);

```

### `client_cancellation_fee_debts` (~22 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `client_cancellation_fee_debts_enp_user_id_users_id_fkey` | `enp_user_id` | `users` | RESTRICT |
| `client_cancellation_fee_debts_jMua38gi4gKq_fkey` | `collected_on_appointment_id` | `appointments` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS client_cancellation_fee_debts_enp_user_id_idx
  ON public.client_cancellation_fee_debts (enp_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS client_cancellation_fee_debts_collected_on_appointment_id_idx
  ON public.client_cancellation_fee_debts (collected_on_appointment_id);

```

### `firm_client_invites` (~20 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `firm_client_invites_invited_by_user_id_users_id_fk` | `invited_by_user_id` | `users` | SET NULL |
| `firm_client_invites_invited_by_user_id_users_id_fkey` | `invited_by_user_id` | `users` | SET NULL |
| `firm_client_invites_user_id_users_id_fkey` | `user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS firm_client_invites_invited_by_user_id_idx
  ON public.firm_client_invites (invited_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS firm_client_invites_user_id_idx
  ON public.firm_client_invites (user_id);

```

### `tickets` (~15 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `tickets_first_viewed_by_user_id_users_id_fkey` | `first_viewed_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS tickets_first_viewed_by_user_id_idx
  ON public.tickets (first_viewed_by_user_id);

```

### `secretary_invites` (~14 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `secretary_invites_created_by_user_id_users_id_fkey` | `created_by_user_id` | `users` | RESTRICT |
| `secretary_invites_user_id_users_id_fkey` | `user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS secretary_invites_created_by_user_id_idx
  ON public.secretary_invites (created_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS secretary_invites_user_id_idx
  ON public.secretary_invites (user_id);

```

### `client_billing_accounts` (~9 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `client_billing_accounts_created_by_user_id_users_id_fkey` | `created_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS client_billing_accounts_created_by_user_id_idx
  ON public.client_billing_accounts (created_by_user_id);

```

### `secretary_sub_org_memberships` (~8 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `secretary_sub_org_memberships_created_by_user_id_users_id_fkey` | `created_by_user_id` | `users` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS secretary_sub_org_memberships_created_by_user_id_idx
  ON public.secretary_sub_org_memberships (created_by_user_id);

```

### `personal_templates` (~7 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `personal_templates_source_file_object_id_file_objects_id_fkey` | `source_file_object_id` | `file_objects` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS personal_templates_source_file_object_id_idx
  ON public.personal_templates (source_file_object_id);

```

### `warehouse_token_ledger` (~6 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `warehouse_token_ledger_actor_user_id_users_id_fkey` | `actor_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS warehouse_token_ledger_actor_user_id_idx
  ON public.warehouse_token_ledger (actor_user_id);

```

### `client_billing_charges` (~5 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `client_billing_charges_created_by_user_id_users_id_fkey` | `created_by_user_id` | `users` | SET NULL |
| `client_billing_charges_ktDFc6pMiTzQ_fkey` | `statement_id` | `client_billing_statements` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS client_billing_charges_created_by_user_id_idx
  ON public.client_billing_charges (created_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS client_billing_charges_statement_id_idx
  ON public.client_billing_charges (statement_id);

```

### `doconchain_sub_org_invites` (~5 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `doconchain_sub_org_invites_created_by_user_id_users_id_fkey` | `created_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS doconchain_sub_org_invites_created_by_user_id_idx
  ON public.doconchain_sub_org_invites (created_by_user_id);

```

### `enterprise_enp_invites` (~5 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `enterprise_enp_invites_created_by_user_id_users_id_fkey` | `created_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS enterprise_enp_invites_created_by_user_id_idx
  ON public.enterprise_enp_invites (created_by_user_id);

```

### `client_billing_retainers` (~4 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `client_billing_retainers_created_by_user_id_users_id_fkey` | `created_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS client_billing_retainers_created_by_user_id_idx
  ON public.client_billing_retainers (created_by_user_id);

```

### `integration_link_requests` (~4 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `integration_link_requests_TxX534GDdBcK_fkey` | `connection_id` | `integration_user_links` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS integration_link_requests_connection_id_idx
  ON public.integration_link_requests (connection_id);

```

### `platform_token_ledger` (~3 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `platform_token_ledger_actor_user_id_users_id_fkey` | `actor_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS platform_token_ledger_actor_user_id_idx
  ON public.platform_token_ledger (actor_user_id);

```

### `integration_api_keys` (~2 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `integration_api_keys_created_by_user_id_users_id_fkey` | `created_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS integration_api_keys_created_by_user_id_idx
  ON public.integration_api_keys (created_by_user_id);

```

### `integration_user_links` (~2 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `integration_user_links_session_id_sessions_id_fkey` | `session_id` | `sessions` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS integration_user_links_session_id_idx
  ON public.integration_user_links (session_id);

```

### `partner_document_handoffs` (~2 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `partner_document_handoffs_BeOFNEOSNmQk_fkey` | `notarized_file_object_id` | `file_objects` | SET NULL |
| `partner_document_handoffs_claimed_by_user_id_users_id_fkey` | `claimed_by_user_id` | `users` | SET NULL |
| `partner_document_handoffs_qJgHYDn8n8sP_fkey` | `review_request_id` | `document_review_requests` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS partner_document_handoffs_notarized_file_object_id_idx
  ON public.partner_document_handoffs (notarized_file_object_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS partner_document_handoffs_claimed_by_user_id_idx
  ON public.partner_document_handoffs (claimed_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS partner_document_handoffs_review_request_id_idx
  ON public.partner_document_handoffs (review_request_id);

```

### `enp_commission_applications` (~1 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `enp_commission_applications_GoxlNTGUaPNs_fkey` | `summary_hearing_scheduled_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS enp_commission_applications_summary_hearing_scheduled_by_user_i
  ON public.enp_commission_applications (summary_hearing_scheduled_by_user_id);

```

### `enp_failed_upload_attempts` (~1 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `enp_failed_upload_attempts_client_user_id_users_id_fkey` | `client_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS enp_failed_upload_attempts_client_user_id_idx
  ON public.enp_failed_upload_attempts (client_user_id);

```

### `maintenance_mode` (~1 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `maintenance_mode_updated_by_user_id_users_id_fkey` | `updated_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS maintenance_mode_updated_by_user_id_idx
  ON public.maintenance_mode (updated_by_user_id);

```

### `maintenance_windows` (~1 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `maintenance_windows_created_by_user_id_users_id_fkey` | `created_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS maintenance_windows_created_by_user_id_idx
  ON public.maintenance_windows (created_by_user_id);

```

### `payment_refund_attempts` (~1 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `payment_refund_attempts_actor_user_id_users_id_fkey` | `actor_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS payment_refund_attempts_actor_user_id_idx
  ON public.payment_refund_attempts (actor_user_id);

```

### `payment_refund_requests` (~1 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `payment_refund_requests_approved_by_user_id_users_id_fkey` | `approved_by_user_id` | `users` | SET NULL |
| `payment_refund_requests_rejected_by_user_id_users_id_fkey` | `rejected_by_user_id` | `users` | SET NULL |
| `payment_refund_requests_requested_by_user_id_users_id_fkey` | `requested_by_user_id` | `users` | CASCADE |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS payment_refund_requests_approved_by_user_id_idx
  ON public.payment_refund_requests (approved_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS payment_refund_requests_rejected_by_user_id_idx
  ON public.payment_refund_requests (rejected_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS payment_refund_requests_requested_by_user_id_idx
  ON public.payment_refund_requests (requested_by_user_id);

```

### `platform_module_flags` (~1 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `platform_module_flags_updated_by_user_id_users_id_fkey` | `updated_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS platform_module_flags_updated_by_user_id_idx
  ON public.platform_module_flags (updated_by_user_id);

```

### `platform_token_supply_requests` (~1 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `platform_token_supply_requests_decided_by_user_id_users_id_fkey` | `decided_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS platform_token_supply_requests_decided_by_user_id_idx
  ON public.platform_token_supply_requests (decided_by_user_id);

```

### `sales_prepared_enterprise_forms` (~1 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `sales_prepared_enterprise_forms_GOdaKvNHijjP_fkey` | `updated_by_user_id` | `users` | RESTRICT |
| `sales_prepared_enterprise_forms_YLc7ggKWqBgC_fkey` | `created_by_user_id` | `users` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS sales_prepared_enterprise_forms_updated_by_user_id_idx
  ON public.sales_prepared_enterprise_forms (updated_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS sales_prepared_enterprise_forms_created_by_user_id_idx
  ON public.sales_prepared_enterprise_forms (created_by_user_id);

```

### `sales_prepared_enterprise_links` (~1 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `sales_prepared_enterprise_links_wqKM0KLC89De_fkey` | `created_by_user_id` | `users` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS sales_prepared_enterprise_links_created_by_user_id_idx
  ON public.sales_prepared_enterprise_links (created_by_user_id);

```

### `sub_org_token_ledger` (~1 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `sub_org_token_ledger_Og382HQ5DjoI_fkey` | `grant_request_id` | `enp_token_grant_requests` | SET NULL |
| `sub_org_token_ledger_actor_user_id_users_id_fkey` | `actor_user_id` | `users` | SET NULL |
| `sub_org_token_ledger_enp_user_id_users_id_fkey` | `enp_user_id` | `users` | SET NULL |
| `sub_org_token_ledger_guEuKuDS9P42_fkey` | `allocation_request_id` | `sub_org_token_allocation_requests` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS sub_org_token_ledger_grant_request_id_idx
  ON public.sub_org_token_ledger (grant_request_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS sub_org_token_ledger_actor_user_id_idx
  ON public.sub_org_token_ledger (actor_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS sub_org_token_ledger_enp_user_id_idx
  ON public.sub_org_token_ledger (enp_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS sub_org_token_ledger_allocation_request_id_idx
  ON public.sub_org_token_ledger (allocation_request_id);

```

### `appointment_reassignment_proposals` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `appointment_reassignment_proposals_GuAeRt5GgWd2_fkey` | `accepted_replacement_appointment_id` | `appointments` | SET NULL |
| `appointment_reassignment_proposals_ie829zRUdHSc_fkey` | `decided_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS appointment_reassignment_proposals_accepted_replacement_appoint
  ON public.appointment_reassignment_proposals (accepted_replacement_appointment_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS appointment_reassignment_proposals_decided_by_user_id_idx
  ON public.appointment_reassignment_proposals (decided_by_user_id);

```

### `chatbot_ocr_uploads` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `chatbot_ocr_uploads_A447Yu78Nb4y_fkey` | `knowledge_item_id` | `chatbot_knowledge_items` | SET NULL |
| `chatbot_ocr_uploads_reviewed_by_users_id_fkey` | `reviewed_by` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS chatbot_ocr_uploads_knowledge_item_id_idx
  ON public.chatbot_ocr_uploads (knowledge_item_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS chatbot_ocr_uploads_reviewed_by_idx
  ON public.chatbot_ocr_uploads (reviewed_by);

```

### `commission_hearing_oppositions` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `commission_hearing_oppositions_oppositor_user_id_users_id_fkey` | `oppositor_user_id` | `users` | SET NULL |
| `commission_hearing_oppositions_p4dqsOSZvLR3_fkey` | `representative_document_file_object_id` | `file_objects` | SET NULL |
| `commission_hearing_oppositions_zIsqkElLhVgy_fkey` | `verified_document_file_object_id` | `file_objects` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS commission_hearing_oppositions_oppositor_user_id_idx
  ON public.commission_hearing_oppositions (oppositor_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS commission_hearing_oppositions_representative_document_file_obj
  ON public.commission_hearing_oppositions (representative_document_file_object_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS commission_hearing_oppositions_verified_document_file_object_id
  ON public.commission_hearing_oppositions (verified_document_file_object_id);

```

### `commission_hearing_rooms` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `commission_hearing_rooms_y6tWDZg4CGtG_fkey` | `recording_file_object_id` | `file_objects` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS commission_hearing_rooms_recording_file_object_id_idx
  ON public.commission_hearing_rooms (recording_file_object_id);

```

### `compliance_exports` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `compliance_exports_file_object_id_file_objects_id_fkey` | `file_object_id` | `file_objects` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS compliance_exports_file_object_id_idx
  ON public.compliance_exports (file_object_id);

```

### `enb_access_requests` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `enb_access_requests_QYoVwzDWxKr6_fkey` | `requester_signature_file_object_id` | `file_objects` | SET NULL |
| `enb_access_requests_VwogzkIwbORB_fkey` | `identity_evidence_file_object_id` | `file_objects` | SET NULL |
| `enb_access_requests_appointment_id_appointments_id_fkey` | `appointment_id` | `appointments` | SET NULL |
| `enb_access_requests_payment_intent_id_payment_intents_id_fkey` | `payment_intent_id` | `payment_intents` | SET NULL |
| `enb_access_requests_qj2zdHOUum9U_fkey` | `document_file_object_id` | `file_objects` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS enb_access_requests_requester_signature_file_object_id_idx
  ON public.enb_access_requests (requester_signature_file_object_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enb_access_requests_identity_evidence_file_object_id_idx
  ON public.enb_access_requests (identity_evidence_file_object_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enb_access_requests_appointment_id_idx
  ON public.enb_access_requests (appointment_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enb_access_requests_payment_intent_id_idx
  ON public.enb_access_requests (payment_intent_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enb_access_requests_document_file_object_id_idx
  ON public.enb_access_requests (document_file_object_id);

```

### `enp_commissions` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `enp_commissions_certificate_file_object_id_file_objects_id_fkey` | `certificate_file_object_id` | `file_objects` | SET NULL |
| `enp_commissions_issued_by_user_id_users_id_fkey` | `issued_by_user_id` | `users` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS enp_commissions_certificate_file_object_id_idx
  ON public.enp_commissions (certificate_file_object_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enp_commissions_issued_by_user_id_idx
  ON public.enp_commissions (issued_by_user_id);

```

### `enp_partner_applications` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `enp_partner_applications_98BRuBZottcT_fkey` | `onboarding_partner_id` | `onboarding_partners` | SET NULL |
| `enp_partner_applications_sub_org_id_sub_orgs_id_fkey` | `sub_org_id` | `sub_orgs` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS enp_partner_applications_onboarding_partner_id_idx
  ON public.enp_partner_applications (onboarding_partner_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enp_partner_applications_sub_org_id_idx
  ON public.enp_partner_applications (sub_org_id);

```

### `enp_token_grant_requests` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `enp_token_grant_requests_decided_by_user_id_users_id_fkey` | `decided_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS enp_token_grant_requests_decided_by_user_id_idx
  ON public.enp_token_grant_requests (decided_by_user_id);

```

### `enterprise_enp_transfer_consents` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `enterprise_enp_transfer_consents_4Iew50UgeUyn_fkey` | `from_sub_org_id` | `sub_orgs` | SET NULL |
| `enterprise_enp_transfer_consents_Gyh1e7g0gNgL_fkey` | `requested_by_user_id` | `users` | SET NULL |
| `enterprise_enp_transfer_consents_from_sub_org_id_sub_orgs_id_fk` | `from_sub_org_id` | `sub_orgs` | SET NULL |
| `enterprise_enp_transfer_consents_requested_by_user_id_users_id_` | `requested_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS enterprise_enp_transfer_consents_from_sub_org_id_idx
  ON public.enterprise_enp_transfer_consents (from_sub_org_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enterprise_enp_transfer_consents_requested_by_user_id_idx
  ON public.enterprise_enp_transfer_consents (requested_by_user_id);

```

### `enterprise_intake_submissions` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `enterprise_intake_submissions_FzfrNGN4jYj4_fkey` | `token_id` | `enterprise_intake_tokens` | RESTRICT |
| `enterprise_intake_submissions_GGrrB1hnPlOu_fkey` | `assigned_enp_user_id` | `users` | SET NULL |
| `enterprise_intake_submissions_YEEoZEPdAKui_fkey` | `workflow_id` | `enterprise_intake_workflows` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS enterprise_intake_submissions_token_id_idx
  ON public.enterprise_intake_submissions (token_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enterprise_intake_submissions_assigned_enp_user_id_idx
  ON public.enterprise_intake_submissions (assigned_enp_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enterprise_intake_submissions_workflow_id_idx
  ON public.enterprise_intake_submissions (workflow_id);

```

### `enterprise_intake_tokens` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `enterprise_intake_tokens_created_by_user_id_users_id_fkey` | `created_by_user_id` | `users` | RESTRICT |
| `enterprise_intake_tokens_override_enp_user_id_users_id_fkey` | `override_enp_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS enterprise_intake_tokens_created_by_user_id_idx
  ON public.enterprise_intake_tokens (created_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enterprise_intake_tokens_override_enp_user_id_idx
  ON public.enterprise_intake_tokens (override_enp_user_id);

```

### `enterprise_intake_workflows` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `enterprise_intake_workflows_default_enp_user_id_users_id_fkey` | `default_enp_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS enterprise_intake_workflows_default_enp_user_id_idx
  ON public.enterprise_intake_workflows (default_enp_user_id);

```

### `enterprise_link_invites` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `enterprise_link_invites_decided_by_user_id_users_id_fk` | `decided_by_user_id` | `users` | SET NULL |
| `enterprise_link_invites_decided_by_user_id_users_id_fkey` | `decided_by_user_id` | `users` | SET NULL |
| `enterprise_link_invites_requested_by_user_id_users_id_fk` | `requested_by_user_id` | `users` | SET NULL |
| `enterprise_link_invites_requested_by_user_id_users_id_fkey` | `requested_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS enterprise_link_invites_decided_by_user_id_idx
  ON public.enterprise_link_invites (decided_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS enterprise_link_invites_requested_by_user_id_idx
  ON public.enterprise_link_invites (requested_by_user_id);

```

### `exam_attempt_answers` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `exam_attempt_answers_question_id_exam_questions_id_fkey` | `question_id` | `exam_questions` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS exam_attempt_answers_question_id_idx
  ON public.exam_attempt_answers (question_id);

```

### `exam_attempts` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `exam_attempts_payment_intent_id_payment_intents_id_fkey` | `payment_intent_id` | `payment_intents` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS exam_attempts_payment_intent_id_idx
  ON public.exam_attempts (payment_intent_id);

```

### `integration_authorization_codes` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `integration_authorization_codes_cZaf32gkgePl_fkey` | `api_key_id` | `integration_api_keys` | CASCADE |
| `integration_authorization_codes_user_id_users_id_fkey` | `user_id` | `users` | CASCADE |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS integration_authorization_codes_api_key_id_idx
  ON public.integration_authorization_codes (api_key_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS integration_authorization_codes_user_id_idx
  ON public.integration_authorization_codes (user_id);

```

### `integration_webhook_deliveries` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `integration_webhook_deliveries_user_id_users_id_fkey` | `user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS integration_webhook_deliveries_user_id_idx
  ON public.integration_webhook_deliveries (user_id);

```

### `legal_template_form_drafts` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `legal_template_form_drafts_form_id_legal_template_forms_id_fkey` | `form_id` | `legal_template_forms` | CASCADE |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS legal_template_form_drafts_form_id_idx
  ON public.legal_template_form_drafts (form_id);

```

### `legal_template_render_jobs` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `legal_template_render_jobs_T868eCHAhxWg_fkey` | `upload_id` | `legal_template_uploads` | CASCADE |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS legal_template_render_jobs_upload_id_idx
  ON public.legal_template_render_jobs (upload_id);

```

### `legal_template_uploads` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `legal_template_uploads_file_object_id_file_objects_id_fkey` | `file_object_id` | `file_objects` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS legal_template_uploads_file_object_id_idx
  ON public.legal_template_uploads (file_object_id);

```

### `notarial_record_requests` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `notarial_record_requests_appointment_id_fkey` | `appointment_id` | `appointments` | SET NULL |
| `notarial_record_requests_inspection_entry_id_enb_access_request` | `inspection_entry_id` | `enb_access_requests` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS notarial_record_requests_appointment_id_idx
  ON public.notarial_record_requests (appointment_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS notarial_record_requests_inspection_entry_id_idx
  ON public.notarial_record_requests (inspection_entry_id);

```

### `notarial_requests` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `notarial_requests_admin_decided_by_user_id_fkey` | `admin_decided_by_user_id` | `users` | SET NULL |
| `notarial_requests_enp_signed_by_user_id_fkey` | `enp_signed_by_user_id` | `users` | SET NULL |
| `notarial_requests_payment_confirmed_by_user_id_fkey` | `payment_confirmed_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS notarial_requests_admin_decided_by_user_id_idx
  ON public.notarial_requests (admin_decided_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS notarial_requests_enp_signed_by_user_id_idx
  ON public.notarial_requests (enp_signed_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS notarial_requests_payment_confirmed_by_user_id_idx
  ON public.notarial_requests (payment_confirmed_by_user_id);

```

### `partner_document_certificate_returns` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `partner_document_certificate_returns_ftbmhdhfdkH2_fkey` | `project_id` | `quicksign_projects` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS partner_document_certificate_returns_project_id_idx
  ON public.partner_document_certificate_returns (project_id);

```

### `partner_document_returns` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `partner_document_returns_yUsNzmsqWG7l_fkey` | `source_file_object_id` | `file_objects` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS partner_document_returns_source_file_object_id_idx
  ON public.partner_document_returns (source_file_object_id);

```

### `postpaid_reload_requests` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `postpaid_reload_requests_decided_by_user_id_users_id_fkey` | `decided_by_user_id` | `users` | SET NULL |
| `postpaid_reload_requests_workspace_sub_org_id_sub_orgs_id_fkey` | `workspace_sub_org_id` | `sub_orgs` | CASCADE |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS postpaid_reload_requests_decided_by_user_id_idx
  ON public.postpaid_reload_requests (decided_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS postpaid_reload_requests_workspace_sub_org_id_idx
  ON public.postpaid_reload_requests (workspace_sub_org_id);

```

### `qredit_vouchers` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `qredit_vouchers_created_by_user_id_users_id_fkey` | `created_by_user_id` | `users` | SET NULL |
| `qredit_vouchers_redeemed_by_user_id_users_id_fkey` | `redeemed_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS qredit_vouchers_created_by_user_id_idx
  ON public.qredit_vouchers (created_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS qredit_vouchers_redeemed_by_user_id_idx
  ON public.qredit_vouchers (redeemed_by_user_id);

```

### `quicksign_project_document_types` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `quicksign_project_document_types_qy01DuHMU5Ut_fkey` | `enp_document_type_id` | `enp_document_types` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS quicksign_project_document_types_enp_document_type_id_idx
  ON public.quicksign_project_document_types (enp_document_type_id);

```

### `sales_event_qr_codes` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `sales_event_qr_codes_created_by_user_id_users_id_fkey` | `created_by_user_id` | `users` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS sales_event_qr_codes_created_by_user_id_idx
  ON public.sales_event_qr_codes (created_by_user_id);

```

### `sales_event_sign_ins` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `sales_event_sign_ins_qr_code_id_sales_event_qr_codes_id_fkey` | `qr_code_id` | `sales_event_qr_codes` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS sales_event_sign_ins_qr_code_id_idx
  ON public.sales_event_sign_ins (qr_code_id);

```

### `sales_events` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `sales_events_updated_by_user_id_users_id_fkey` | `updated_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS sales_events_updated_by_user_id_idx
  ON public.sales_events (updated_by_user_id);

```

### `scp_enb_submit_schedule` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `scp_enb_submit_schedule_updated_by_user_id_fkey` | `updated_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS scp_enb_submit_schedule_updated_by_user_id_idx
  ON public.scp_enb_submit_schedule (updated_by_user_id);

```

### `secretary_enp_assignments` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `secretary_enp_assignments_created_by_user_id_users_id_fkey` | `created_by_user_id` | `users` | RESTRICT |
| `secretary_enp_assignments_deactivated_by_user_id_users_id_fkey` | `deactivated_by_user_id` | `users` | SET NULL |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS secretary_enp_assignments_created_by_user_id_idx
  ON public.secretary_enp_assignments (created_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS secretary_enp_assignments_deactivated_by_user_id_idx
  ON public.secretary_enp_assignments (deactivated_by_user_id);

```

### `session_signer_queue` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `session_signer_queue_signer_user_id_users_id_fkey` | `signer_user_id` | `users` | CASCADE |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS session_signer_queue_signer_user_id_idx
  ON public.session_signer_queue (signer_user_id);

```

### `sub_org_token_allocation_requests` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `sub_org_token_allocation_requests_dsbsyty6KW6J_fkey` | `quoted_by_user_id` | `users` | SET NULL |
| `sub_org_token_allocation_requests_fZm3jsqOWgZb_fkey` | `requested_by_user_id` | `users` | RESTRICT |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS sub_org_token_allocation_requests_quoted_by_user_id_idx
  ON public.sub_org_token_allocation_requests (quoted_by_user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS sub_org_token_allocation_requests_requested_by_user_id_idx
  ON public.sub_org_token_allocation_requests (requested_by_user_id);

```

### `todos` (~0 rows)

| FK constraint | Columns | References | ON DELETE |
|---|---|---|---|
| `todos_author_id_users_id_fkey` | `author_id` | `users` | CASCADE |

**Suggested indexes:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS todos_author_id_idx
  ON public.todos (author_id);

```



## Verification query

Re-check the missing count after indexing:

```sql
WITH fk_cols AS (
  SELECT
    c.conrelid AS table_oid,
    array_agg(a.attnum ORDER BY u.ord) AS fk_attnums
  FROM pg_constraint c
  JOIN pg_class rel ON rel.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = rel.relnamespace
  JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS u(attnum, ord) ON true
  JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = u.attnum
  WHERE c.contype = 'f' AND n.nspname = 'public'
  GROUP BY c.conrelid, c.oid
),
idx AS (
  SELECT i.indrelid AS table_oid, i.indkey::int2[] AS indkey
  FROM pg_index i WHERE i.indisvalid
)
SELECT count(*) AS missing_fk_indexes
FROM fk_cols f
WHERE NOT EXISTS (
  SELECT 1 FROM idx
  WHERE idx.table_oid = f.table_oid
    AND idx.indkey[0:cardinality(f.fk_attnums)-1] = f.fk_attnums
);
```

## Notes

- Some tables show **duplicate FK constraint names** on the same column (legacy dual constraints). One index covers both.
- Approx row counts come from `pg_stat_user_tables.n_live_tup` (estimate, not exact).
- Prefer committing index definitions into `packages/db` migrations after a successful prod/ops apply so the schema source of truth matches reality.
