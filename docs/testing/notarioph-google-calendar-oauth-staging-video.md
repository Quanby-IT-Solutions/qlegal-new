# NotarioPH Google Calendar staging QA and demo video

**Purpose:** Set up a staging-only Google OAuth client, exercise Calendar sync, and capture a review-ready walkthrough.

**Staging URL assumed from the OAuth client screenshot:** `https://stg-notarioph.quanbyit.com`

## 1. Configure the staging OAuth project

Google recommends separate Cloud projects for testing and production. The NotarioPH project shown in the screenshots currently has both production and staging redirect URIs. Use a dedicated staging project/client for this QA setup; keep the production OAuth client limited to production URLs. See [Google's project separation guidance](https://developers.google.com/identity/protocols/oauth2/production-readiness/policy-compliance#use_separate_projects_for_testing_and_production).

In the staging project:

1. Enable the **Google Calendar API**.
2. Configure the OAuth app as **External** and **Testing**. Add the dedicated Google account used for the recording under **Audience → Test users**.
3. Under **Data Access**, declare the scopes the backend actually requests:
   - `openid`
   - `email`
   - `profile`
   - `https://www.googleapis.com/auth/calendar.events.owned`
   - `https://www.googleapis.com/auth/calendar.freebusy`

   Google may classify the Calendar scopes as **Sensitive**. The screenshot's empty **Restricted scopes** table does not mean a demo video cannot be requested; the video requirement also applies to sensitive scopes.
4. Create a **Web application** OAuth client and add this exact authorized redirect URI:

   ```text
   https://stg-notarioph.quanbyit.com/api/v1/integrations/google-calendar/callback
   ```

   The callback must match byte-for-byte. If the staging host differs, update both the client URI and the environment value below to match the real host.

## 2. Configure staging secrets

Set these in the staging deployment's secret store (do not put credentials in this file or in chat):

```text
GOOGLE_CLIENT_ID=<staging web client ID>
GOOGLE_CLIENT_SECRET=<staging web client secret>
GOOGLE_CALENDAR_REDIRECT_URI=https://stg-notarioph.quanbyit.com/api/v1/integrations/google-calendar/callback
PUBLIC_APP_URL=https://stg-notarioph.quanbyit.com
```

`docker-compose.staging.yml` already forwards the client ID, secret, and redirect URI to the backend. The backend logs the resolved redirect URI when a user starts Calendar authorization. After deployment, check that log line if Google reports `redirect_uri_mismatch`.

Deploy the application and apply the normal staging database migrations, including `20260910013000_google_calendar.sql` if it has not already been applied.

## 3. Run the staging checks

Use a dedicated NotarioPH staging ENP account and a dedicated Google test account. The ENP must belong to a personal or firm workspace for its appointments to sync. Keep the Google test account's primary calendar free of personal events, and use staging client/ENP accounts so Calendar invitations do not reach real users.

1. Sign in to staging as the ENP and open **Settings → Google Calendar**.
2. Click **Connect Google Calendar**, sign in with the test account, grant access, and confirm staging returns to Settings with the Google account shown as connected.
3. To exercise `calendar.freebusy`, add a temporary Busy event to that test account's primary calendar. In the staging document-review quote flow, try to offer or accept an overlapping ENP appointment slot; staging should reject the conflict. Remove the temporary Busy event afterward.
4. To exercise `calendar.events.owned`, confirm a harmless, top-level QA appointment assigned to that ENP. The backend sync worker runs every 30 seconds; allow up to a minute, then confirm the appointment appears in the test account's primary Google Calendar.
5. Cancel the QA appointment and confirm its linked Calendar event is removed.

The FreeBusy API returns busy intervals to the app, not the other event's title or description. The app writes confirmed appointments to the connected account's primary calendar with a title that identifies the appointment as **NotarioPH IEN Appointment**, **NotarioPH REN Appointment**, **NotarioPH Consultation**, or **NotarioPH Hybrid IEN/REN Appointment**.

The event write scope is intentionally limited to `calendar.events.owned`: the integration writes its linked events only to the user's primary calendar. Google supports this scope for event insert, update, and delete. Keep the Data Access page and consent video aligned with this scope; if the staging project already lists `calendar.events`, remove it there and add `calendar.events.owned`. Revoke the previous staging grant or use a fresh test account so the updated scope appears during recording.

## 4. Capture the video

1. Set the browser and Google consent language to English. Use a clean browser profile or revoke the staging app's previous grant so the complete consent flow appears.
2. Start on the staging Settings page and briefly explain that NotarioPH syncs confirmed appointments and checks Calendar availability.
3. Show **Connect Google Calendar**, the complete Google sign-in and consent flow, the app name, the requested Calendar permissions, and the OAuth consent URL containing the client ID. Do not expose the client secret or unrelated account data.
4. Return to staging and show the connected account.
5. Show the `calendar.freebusy` behavior by comparing an offered appointment slot with the temporary Busy event.
6. Show the `calendar.events.owned` behavior by confirming a QA appointment in NotarioPH, then showing the resulting event in Google Calendar. Show cancellation removing that event if time permits.
7. Upload the finished recording as **Unlisted** if it will be submitted to Google.

Google's [demo-video guidance](https://support.google.com/cloud/answer/13804565) requires the video to show the app being reviewed, the full OAuth flow, all requested scopes, and how each sensitive scope supports app functionality.

## 5. Internal staging video vs. Google verification submission

This staging checklist is for internal QA and recording. Google says staging projects do not need verification and advises separating testing and production projects. For a production verification submission, record the same branded app and exact scopes under review, and show the OAuth client ID used by that app. Do not add the staging callback to the production OAuth client just to make this staging walkthrough work.
