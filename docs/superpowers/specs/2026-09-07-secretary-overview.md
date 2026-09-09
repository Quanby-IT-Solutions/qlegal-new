# Secretary Overview Spec

## Goal

Make the secretary landing page useful as a daily operations overview for sub-organization appointments and secretary work queues.

## Current State

- `/secretary` renders assigned ENP badges and six high-level metric cards.
- The backend overview contract accepts `enpUserId`, `from`, and `to`, but the frontend overview does not expose date controls.
- `/secretary/requests` already contains richer operational data: appointment rows, document review queues, cancelled appointment reassignment work, QuickSign projects, ENP filtering, and search.

## Product Requirements

- The first screen must prioritize a selected date, with Today/Tomorrow/previous/next date controls.
- The overview must show current and upcoming appointments for the selected date.
- The appointment summary must be row/table or agenda based, not only cards.
- The overview must support filtering by assigned ENP.
- The overview must surface secretary action queues: pending document reviews, quote sent, ENP-cancelled appointments needing reassignment, ENB access pending, and SC sync failures.
- The overview must label date semantics clearly: appointments by scheduled date, reviews by created date, ENB requests by requested date, registry by executed date.
- Existing `/secretary/requests`, `/secretary/registry`, `/secretary/enb-access`, `/secretary/reports`, and `/secretary/messages` routes must keep working.

## Non-Goals

- Do not redesign the full secretary navigation.
- Do not add Google Calendar integration in this iteration.
- Do not add a visual calendar grid unless the daily agenda is already complete.
- Do not change authorization rules for secretary sub-organization scoping.
