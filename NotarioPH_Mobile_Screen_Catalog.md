# NotarioPH Mobile Screen Catalog

## Overview

The NotarioPH mobile experience has **65 documented screen and state designs**. These cover **35 application routes** plus important variants such as empty, offline, error, permission, timeout, maintenance, security, and unavailable-feature states. Each entry below defines the screen's purpose, the information users should see, the available actions, and the expected outcome.

## 1. Onboarding and authentication

| # | Screen name | Full description |
|---:|---|---|
| 01 | Welcome | The branded entry point to NotarioPH. It introduces the service and campaign message, establishes trust and visual identity, and gives new users a clear **Get started** action while returning users can go directly to **Sign in**. |
| 02 | How It Works | A short, easy-to-scan explanation of the online notarization journey. It introduces the major steps users will complete, sets expectations before registration, and provides actions to continue onboarding or sign in to an existing account. |
| 03 | Choose an Option | Lets users identify why they opened the app. They can begin a new document-notarization journey or continue from a supported booking or signing invitation, allowing the app to route them to the correct workflow. |
| 04 | Your Name | Collects the user's legal or personal name for the account. The screen explains how the information will be used, validates the required name fields, and enables the user to continue when the information is complete. |
| 05 | Your Email | Collects the user's email address and creates their password. It includes field validation, password requirements, an accessible password-visibility control, and a clear Continue action once the account details are valid. |
| 06 | Verify Email | Confirms ownership of the email address through a verification code or email link. Users can open their email application, enter the required verification information, resend the message after the countdown, or correct the email address. |
| 07 | Identity Verification Introduction | Explains why identity verification is required, what supported government IDs may be used, how personal information is protected, and what the next steps involve. An explicit consent checkbox starts unchecked, and Continue remains disabled until consent is given. |
| 08 | ID Capture | Provides the camera or gallery interface for capturing the front of a supported government-issued ID. It includes framing and clarity guidance so the full ID is visible, readable, well-lit, and ready for review. |
| 09 | ID Review | Displays the captured ID image for confirmation using safe fictional sample data in the design state. Users can inspect image quality, choose **Retake** when details are unclear, or select **Use this photo** to proceed. |
| 10 | Liveness Check | Prepares users for facial liveness verification. It gives face-positioning and movement instructions, displays progress guidance, provides an **I'm ready** action to begin, and offers a human-assistance path for users who cannot complete the automated check. |
| 11 | Onboarding Success | Confirms that onboarding and automated verification have been completed successfully. It summarizes the verified state and provides a clear action to enter NotarioPH and begin using the notarization service. |
| 12 | Identity Review Pending | Appears when identity information requires manual review. It explains the pending status and what happens next, reassures users that they will be notified, and allows them to enter the app rather than waiting on the screen. |
| 13 | Sign In | Allows existing users to authenticate with email and password. It includes validation, password visibility, a primary Sign in action, account-recovery access, and any supported alternate sign-in method. |
| 14 | Login Code | Verifies a one-time code sent for passwordless or step-up login. It shows the destination, code-entry fields, resend countdown, resend option when available, and back navigation for correcting the previous step. |
| 15 | MFA Verification | Presents the account's second-factor challenge after primary authentication. Users enter a time-sensitive verification code, receive clear validation or expiry feedback, and can access approved recovery guidance if verification cannot be completed. |
| 16 | Account Recovery | Helps users regain access to their account. It explains the available recovery methods, offers password reset by email, and provides a route to support when the usual recovery option is unavailable. |
| 17 | Recovery Email | Collects the email address associated with the account and sends a password-reset link. The screen validates the address, confirms submission without exposing whether an account exists, and provides an alternate recovery or support option. |

## 2. Home, documents, notifications, and support

| # | Screen name | Full description |
|---:|---|---|
| 18 | Home Dashboard | The main signed-in landing screen. It contains a personal greeting, campaign message, prominent **Start a notarization** action, active and completed document activity, quick help access, and the main Home, Documents, Notifications, and Help navigation. |
| 19 | Home Empty State | The Home experience for a user with no current or completed documents. It replaces activity cards with helpful empty-state guidance, keeps the main navigation visible, and prominently directs the user to start their first notarization. |
| 20 | Documents List | Shows the user's notarization documents in one searchable and filterable location. Items are grouped into relevant states such as **In Progress** and **Finished**, and each card communicates the document name, status, date, and next available action. |
| 21 | Documents Offline | The Documents experience when the app cannot retrieve current server data. It clearly identifies cached or potentially stale information, explains the connection problem, preserves safe access to locally available details, and offers a retry path. |
| 22 | Document Preview | Shows the selected document's title, file information, and page metadata. When raster page previews are unavailable, it states that limitation honestly instead of displaying fake content, while retaining safe actions such as rename, delete, back, and help. |
| 23 | Notifications Centre | Collects document, session, payment, support, and account notifications. Users can distinguish read from unread items, open the relevant destination, mark all notifications as read, and navigate using the persistent application tabs. |
| 24 | Help Centre | The primary support hub. It provides chat and call options, frequently asked questions, identity-verification guidance, how-it-works information, topic browsing, and a leave-a-message route for issues that do not require immediate assistance. |
| 25 | Help Topic: Proving Your Identity | A focused support article explaining identity verification, accepted evidence, common capture or liveness issues, and privacy expectations. Direct chat and call actions remain available when the article does not resolve the problem. |
| 26 | Support Chat | Displays the conversation history between the user and the NotarioPH support team. It shows message ownership and timing, keeps previous context readable, and includes a composer for sending a new message or continuing the case. |
| 27 | Support Ticket | A structured leave-a-message form for non-live support. Users provide the issue category and details, review any response-time expectation, submit the request, and receive confirmation that the support team has the case. |

## 3. Notarization request, payment, booking, and invitations

| # | Screen name | Full description |
|---:|---|---|
| 28 | Request: Document Step | The first step of a new notarization request. Users select or add the document, identify its type when required, review supported file guidance, and see a specific disabled-state explanation until all requirements for the next step are satisfied. |
| 29 | Add Document | Lets users choose how to provide their document. Available sources include selecting an existing supported file or using the camera to capture physical pages, with clear format, size, privacy, and upload expectations. |
| 30 | Capture Document Pages | Shows all pages captured with the camera. Users can review page quality and order, retake or remove an individual page, reorder pages when supported, capture another page, or confirm that the displayed set should be used. |
| 31 | Request: Notarial Act | Lets users select the type of notarial act required for the document, such as a supported acknowledgment or jurat. Each option is described in plain language, while guidance directs uncertain users to the notary or support. |
| 32 | Request: Session Mode | Lets users choose an available session or notarization mode. It explains how each supported option works, what preparation is required, and any availability or eligibility constraint before the user continues. |
| 33 | Request Review | Provides a final pre-submission summary of the selected document, notarial act, session mode, appointment information, and applicable fee details. Users can return to edit a section or confirm that the request information is correct. |
| 34 | Request Sent | Confirms that the notarization request was submitted. It displays a request reference, explains what the service or notary will do next, clarifies that no charge has been made when applicable, and provides a Continue action. |
| 35 | Notary Quote | Presents the available notary or appointment quote. It includes the notary and schedule information, itemized fee breakdown, total amount, relevant conditions, and clear actions to accept the quote or cancel/decline it. |
| 36 | Payment Handoff | Prepares the user to pay through the approved external payment provider. It displays the exact amount in Philippine pesos, explains that the user is leaving the app or entering a provider-controlled flow, and avoids implying payment before confirmation returns. |
| 37 | Payment Success | Confirms that payment was successfully recorded. It shows the paid amount and payment reference, explains the next workflow step, and provides access to the receipt or relevant appointment/document destination. |
| 38 | Booking Link Ready | The valid state for a notary booking link. It identifies the notary and location or appointment context, summarizes what the link will start, and provides a clear action to proceed with that notary. |
| 39 | Booking Link Expired | Appears when a booking link is no longer valid. It explains that the original link cannot be used, prevents entry into a stale appointment, and offers a safe path to find another notary or return to the app. |
| 40 | Booking Link Unavailable | Appears when the app cannot validate the booking link because of a temporary service or connection problem. It explains the uncertainty honestly and offers retry, continue when safe, or **Find a notary** as an alternate path. |
| 41 | Signing Invitation Ready | Shows a valid invitation to review or sign a document. It identifies the sender and document, provides the relevant invitation context without exposing unnecessary data, and offers an action to open the document and continue. |
| 42 | Signing Invitation Account Mismatch | Protects an invitation addressed to a different email from the currently signed-in account. It explains the mismatch without exposing sensitive information and lets the user switch accounts or contact support. |
| 43 | Signing Invitation Holding State | An honest holding state used when the signer-invitation capability is not currently available. It explains that the invitation cannot proceed, avoids presenting a false completion path, and offers alternatives to notarize another document or get help. |

## 4. Notary session and document delivery

| # | Screen name | Full description |
|---:|---|---|
| 44 | Session Lobby | Prepares the user for the scheduled video notarization. It shows the appointment and notary summary, then checks camera, microphone, connection, battery, valid ID, and liveness readiness before enabling **Join session**; Reschedule and Recheck remain available. |
| 45 | Live Notary Session | The secure real-time video session with the commissioned notary. It includes the notary video, the user's self-view, session status and timer, and clearly labeled controls for microphone, camera, speaker, help, and ending the call. |
| 46 | Review and Sign | Allows the user to review the document during the signing stage. It presents readable document content and page metadata, a signature area or signature pad, help access, and safe actions to continue, scroll through required content, or sign later when permitted. |
| 47 | Session Ended | Confirms that the live video connection has ended. It clarifies whether the notarization is now processing or requires another step, prevents accidental re-entry into an ended call, and directs the user to the correct next destination. |
| 48 | Delivery Completed | Confirms that notarization and delivery are complete. It provides actions to view, download, or share the finished document, communicates where the document is stored, and lets the user return to Home. |
| 49 | Notarized Document | Shows the final notarized-document record. It includes document details, notary name, verification code, relevant notarial register information, and supported actions to copy or check verification data, download the file, or share it. |

## 5. Settings and operational states

| # | Screen name | Full description |
|---:|---|---|
| 50 | Settings | The central account and preference screen. It shows the user's profile and verification status and links to appearance, language, notifications, privacy, legal information, contact/support, haptics or sounds, and secure sign out. |
| 51 | Appearance | Displays the supported visual appearance choices. The approved design currently presents a single selected **Light** option, so the screen communicates the active setting without implying unsupported themes. |
| 52 | Language | Lets users review and select supported application languages. English is selected in the documented state, and the screen explains that a supported change takes effect immediately across the interface. |
| 53 | Notification Settings | Gives users control over supported notification categories. It includes document, session, account, or marketing preferences as applicable, quiet-hour configuration, and clearly labeled switches for allowed overrides. |
| 54 | Privacy | Explains the user's privacy and data rights. It provides access to legal-name or contact updates, data access/withdrawal actions, relevant privacy information, and a clear continuation cue when more content or controls are available below the fold. |
| 55 | Camera Permission Denied | Appears when camera permission is blocked during a flow that requires image or video capture. It explains why access is needed, tells the user how to enable it safely in system Settings, and provides a Back option. |
| 56 | ID Capture Rejected | Appears when the submitted ID photo cannot be accepted, such as when it is blurry, cropped, reflective, or unreadable. It explains how to improve the next capture and provides a direct Retry action. |
| 57 | Loading | A non-blocking progress state inside the familiar application shell. It displays a concise **Just a moment** message and progress indicator while preventing duplicate actions and preserving orientation within the app. |
| 58 | Error | A recoverable error state for a server or processing failure. It uses friendly language, provides **Try again**, preserves access to the application shell, and includes the safe support reference `QL20` when the user needs assistance. |
| 59 | Connection Required | Appears when the requested operation needs an internet connection. It explains what could not be completed, avoids presenting stale data as current, keeps the user within the Home shell, and provides **Try again** after connectivity returns. |
| 60 | Timeout Warning | Warns that an inactive secure session is about to close. It tells the user why the timeout exists and offers actions such as **I need more time** or **I'm still here** so work is not lost unexpectedly. |
| 61 | Timeout Expired | Confirms that the secure session closed after inactivity. It explains the privacy reason for the timeout, avoids exposing previous secure content, and provides a safe **Continue where I left off** re-entry path. |
| 62 | Feature Unavailable | A feature-gate state used when a capability such as payment is not currently supported or enabled. It states the limitation honestly, avoids displaying nonfunctional controls, and provides an alternate workflow or help route. |
| 63 | Maintenance | Communicates a planned or temporary service-maintenance condition. It explains that the service cannot be used at the moment and provides Retry plus support contact or call options for urgent assistance. |
| 64 | Security Notice | The complete identity-security notice state. It gives approved ID examples such as a Philippine passport and UMID, explains data handling and verification expectations, requires explicit consent, and only enables continuation after consent. |
| 65 | Security Explainer | A dedicated page for more detailed security information. Until final legal or security copy is approved, it communicates that status honestly instead of inventing claims and gives the user a reliable Back action. |

## Complete workflow coverage

Together, these screens cover:

1. Account onboarding and identity verification
2. Sign-in, multi-factor authentication, and account recovery
3. Home, documents, notifications, help, chat, and support tickets
4. Document selection, upload, camera capture, and request configuration
5. Request review, notary quotes, payment, booking links, and signing invitations
6. Session preparation, live video notarization, document review, and signing
7. Completed-document delivery, verification details, downloading, and sharing
8. Profile settings, privacy controls, permissions, offline handling, errors, timeouts, maintenance, and security information
