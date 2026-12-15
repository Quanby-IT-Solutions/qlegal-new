import 'dart:async';

import 'package:flutter/material.dart';
import 'package:mobile/features/enp/presentation/enp_dashboard_screen.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/home/domain/recent_home_documents.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/identity_review.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/features/home/presentation/screens/home_dashboard.dart';
import 'package:mobile/features/home/data/client_directory.dart';
import 'package:mobile/features/home/presentation/screens/directory_view_all_screen.dart';
import 'package:mobile/features/home/presentation/widgets/book_sheet.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/features/auth/presentation/providers/auth_provider.dart';
import 'package:mobile/features/session/data/pending_ien_signing_client.dart';
import 'package:mobile/features/session/domain/pending_ien_signing.dart';
import 'package:mobile/features/session/presentation/open_appointment_signing.dart';
import 'package:mobile/features/session/presentation/widgets/refresh_signings_on_resume.dart';
import 'package:mobile/features/home/presentation/widgets/verification_required_sheet.dart';
import 'package:mobile/features/onboarding/domain/deferred_verification.dart';
import 'package:mobile/features/onboarding/domain/invitation_context.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/features/onboarding/presentation/email_confirmation.dart';
import 'package:mobile/features/onboarding/presentation/providers/resume_provider.dart';
import 'package:mobile/features/request/presentation/widgets/service_select_sheet.dart';

/// Wires Home to the deferred-verification contract (NAV-1, FR-NAV-05).
class HomeRoute extends ConsumerWidget {
  const HomeRoute({super.key, this.summary, this.clock});

  /// Injected for tests and for DOC-2, which will supply the real recent list. Empty by
  /// default — and empty is a designed state (FR-NAV-06), not a placeholder.
  final HomeSummary? summary;

  final DateTime Function()? clock;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profile = ref.watch(currentProfileProvider);
    if (profile.value?.isEnp == true) {
      return EnpDashboardScreen(
        key: ValueKey(profile.value!.id),
        profile: profile.value!,
      );
    }
    if (profile.isLoading && profile.value == null) {
      return const Center(child: CircularProgressIndicator());
    }

    // **The limited Home** (PAL-111). An account whose email address is unconfirmed cannot
    // list documents or read messages (the server answers 403 to both), so Home does not
    // ask: this returns before the document list is watched, and the unread count is not
    // passed on. What stays is the front door: the greeting, the "Confirm your email"
    // card, and the actions, each of which sends the user to the code step first.
    if (ref.watch(isEmailUnconfirmedProvider)) {
      return _limitedHome(context, ref);
    }

    // **The list Home never had** (`WN-190`-shaped: built, and joined to nothing). This
    // route set only a greeting and a verification flag, so `documents` fell through to its
    // empty default and a user with notarised documents was told "Nothing here yet".
    //
    // The same controller the Documents tab uses, deliberately: it answers from cache
    // first and refreshes behind that, so Home shows real rows on the first frame instead
    // of waiting on a round trip, and the two screens cannot disagree about what the user
    // has.
    final AsyncValue<DocumentList> documents = ref.watch(
      documentListControllerProvider,
    );
    final DocumentList? list = documents.value;

    final HomeSummary data =
        summary ??
        HomeSummary(
          documents: recentHomeDocuments(
            list?.documents ?? const <DocumentSummary>[],
            viewerUserId: ref.watch(currentUserProvider)?.id,
          ),
          // Empty *and* stale means the list has never been answered — no cache, no reply.
          // Saying "Nothing here yet" then is the confident lie `DocumentListController`
          // documents; saying nothing is honest and lets "See all" carry the user through.
          documentsUnknown: list == null || (list.isEmpty && list.isStale),
          // The other end of the same signal (QA-HOME-1 AC3). `isStale` was being reduced
          // to `documentsUnknown` alone, which only ever suppresses the empty state — so a
          // user reading cached rows offline was given no way to tell they were cached.
          documentsStale: list?.isStale ?? false,
          documentsRetrievedAt: list?.retrievedAt,
          // The server's verdict (`WN-130`). This inferred verification from onboarding
          // completion, and `_startRequest` below admits a verified user straight into
          // the wizard — so the inference did not merely mislabel a badge, it opened the
          // notarisation flow to someone who had never photographed an ID.
          isVerified:
              ref
                  .watch(currentProfileProvider)
                  .value
                  ?.identityStatus
                  .isVerified ??
              false,
          // WIR-11 — the real first name. Null while loading or when the fetch failed,
          // which NAV-1 already draws as "Welcome back!" — greeting someone by a blank, or
          // by "user", is worse than greeting them warmly without a name.
          // ...and, offline from a cold start, the name kept from the last profile
          // (MQA-3, 2026-10-30), so the greeting does not forget who it is talking to.
          firstName:
              ref.watch(currentProfileProvider).value?.greetingName ??
              ref.watch(cachedGreetingProvider).value?.first,
        );

    final List<PendingIenSigning> pending =
        ref.watch(pendingIenSigningsProvider).value ??
        const <PendingIenSigning>[];

    return RefreshSigningsOnResume(
      child: HomeDashboard(
        summary: data,
        now: clock?.call(),
        readyToSign: pending,
        // **Returned, not `unawaited`.** This row opens the signing screen, and
        // `QSingleTap` can only hold a control while it has a `Future` to wait on —
        // `unawaited` answers void, so three taps pushed three signing screens.
        onSignPending: (PendingIenSigning item) => openAppointmentSigning(
          context,
          ref,
          item.appointmentId,
          documentFileId: item.documentFileId,
          role: item.role.wireName,
        ),
        // The refetch the tabs used to get by accident (`WN-183`). The profile decides the
        // greeting and whether the notarisation card lets the user through, so a stale one is
        // the difference between being admitted and being sent to verify again.
        onRefresh: () async {
          ref.invalidate(currentProfileProvider);
          ref.invalidate(pendingIenSigningsProvider);
          ref.invalidate(homeDirectoryProvider);
        },
        onSeeAllDocuments: () => context.go(AppRoutes.documents),
        enps: ref.watch(homeDirectoryProvider),
        onViewAllEnps: () => openDirectoryViewAll(context),
        onBook: (NotaryOption person) => showBookSheet(context, person),
        onRetryEnps: () => ref.invalidate(homeDirectoryProvider),
        // The same door Others opens (`others_route.dart`).
        onOpenNotifications: () => context.go(AppRoutes.notifications),
        unreadNotifications: ref.watch(
          notificationCentreProvider.select(
            (AsyncValue<NotificationInbox> inbox) =>
                inbox.value?.unreadCount ?? 0,
          ),
        ),
        // Pushed, not `go`: a scan is somewhere the user comes back from, and the camera
        // is not a tab.
        onScanQr: () => context.push(AppRoutes.scan),
        // **The card opens its own request** (2026-11-02), through the Requests tab's
        // row routing, so a "Join now" card reaches the lobby and a quote card the quote.
        // It used to switch to that tab and show whatever it last had open. A card whose
        // request is not in the list (still loading) falls back to the tab.
        onOpenDocument: (HomeDocument tapped) async {
          DocumentSummary? row;
          for (final DocumentSummary d
              in list?.documents ?? const <DocumentSummary>[]) {
            if (d.id == tapped.id) {
              row = d;
              break;
            }
          }
          if (row == null) {
            context.go(AppRoutes.documents);
            return;
          }
          await DocumentListRoute(
            onGetHelp: () => context.go(AppRoutes.help),
          ).openRow(context, ref, row);
        },
      ),
    );
  }

  Widget _limitedHome(BuildContext context, WidgetRef ref) {
    final UserProfile? profile = ref.watch(currentProfileProvider).value;
    final HomeSummary data = HomeSummary(
      // Unknown, not empty: "Nothing here yet" would be a claim about documents nobody
      // has been allowed to fetch.
      documentsUnknown: true,
      isVerified: profile?.identityStatus.isVerified ?? false,
      firstName: profile?.greetingName,
    );
    Future<void> confirm() => confirmEmailFirst(context);
    return HomeDashboard(
      summary: data,
      now: clock?.call(),
      onRefresh: () async => ref.invalidate(currentProfileProvider),
      // **Returned rather than `unawaited`, all the way down.** Every one of these opens
      // the email-code step, which is a sheet — and `unawaited` answers void, so
      // `QSingleTap` had nothing to hold the control with and a repeated tap stacked a
      // second sheet on the first. The full Home above passes its actions straight
      // through, which is why only this state was exposed.
      onConfirmEmail: () => confirm(),
      // Each of these asks for the code first; once it is entered the profile refreshes,
      // Home leaves this state, and the user carries on with what they tapped. The
      // directory is public, so the ENPs still show; Book asks for the code first.
      onSeeAllDocuments: () => confirm(),
      onScanQr: () => context.push(AppRoutes.scan),
      onOpenDocument: (HomeDocument _) => confirm(),
      enps: ref.watch(homeDirectoryProvider),
      onViewAllEnps: () => openDirectoryViewAll(context),
      onBook: (NotaryOption person) => showBookSheet(context, person),
      onRetryEnps: () => ref.invalidate(homeDirectoryProvider),
      onOpenNotifications: () => context.go(AppRoutes.notifications),
    );
  }
}

/// The three tabs whose content belongs to later tickets.
///
/// **Registered now, empty by design.** FR-NAV-02 requires the navigation pattern to work
/// "anywhere in the app", and a tab that navigates nowhere is a tab the screen-reader
/// walkthrough cannot pass. Each says what will live here rather than showing a blank
/// screen (FR-NAV-06, FR-GEN-09), and names the ticket that will fill it — so the
/// placeholder is visibly a placeholder rather than a half-built feature.
class TabPlaceholder extends StatelessWidget {
  const TabPlaceholder({super.key, required this.title, required this.body});

  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return SafeArea(
      bottom: false,
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.xl),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Semantics(
                header: true,
                child: Text(title, style: theme.textTheme.headlineSmall),
              ),
              const SizedBox(height: AppSpacing.xs),
              Text(
                body,
                textAlign: TextAlign.center,
                style: theme.textTheme.bodyLarge,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Client home redesign: the View all page, over the tabs.
Future<void> openDirectoryViewAll(BuildContext context) =>
    Navigator.of(context, rootNavigator: true).push<void>(
      QPage.imperative<void>(
        builder: (BuildContext _) => const DirectoryViewAllScreen(),
      ),
    );

/// FR-NAV-05 — explain, resume, and come back.
Future<void> startRequest(
  BuildContext context,
  WidgetRef ref, {
  required bool isVerified,
}) async {
  // PAL-111: the address comes first. A confirmed account passes straight through.
  if (ref.read(isEmailUnconfirmedProvider)) {
    if (!await confirmEmailFirst(context) || !context.mounted) return;
  }
  if (isVerified) {
    // VD-29: the client picks Notarization or Consultation in a sheet from the top,
    // drawn by the shell over the current tab, instead of the wizard's purpose step.
    ref.read(serviceSelectSheetVisibilityProvider.notifier).open();
    return;
  }

  // PAL-92: a person is reviewing the check, so there is nothing to redo. "Check again"
  // asks the server, and an approval that has landed meanwhile goes straight on to the
  // request the user was starting.
  final bool underReview =
      ref.read(currentProfileProvider).value?.identityStatus.isUnderReview ??
      false;
  final bool verify = await VerificationRequiredSheet.show(
    context,
    underReview: underReview,
  );
  if (!verify || !context.mounted) return;
  if (underReview) {
    final IdentityStatus? status = await checkIdentityAgain(context, ref);
    if (status?.isVerified == true && context.mounted) {
      context.go(IntentDestination.notarizeRoute);
    }
    return;
  }

  // ONB-11's contract, not a second implementation: remember where they were, send them
  // to screen 7 rather than screen 1, and screen 10's hand-off brings them back.
  await ref
      .read(interruptedActionControllerProvider.notifier)
      .remember(
        InterruptedAction(
          route: IntentDestination.notarizeRoute,
          startedAt: DateTime.now(),
        ),
      );
  if (context.mounted) {
    context.go(DeferredVerification.entryStep.route);
  }
}
