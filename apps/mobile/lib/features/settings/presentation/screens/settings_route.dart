import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/a11y/feedback_service.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/auth/auth.dart';
import 'package:mobile/core/auth/sign_out_confirmation.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/theme_provider.dart';
import 'package:mobile/features/settings/presentation/screens/appearance_screen.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/settings/data/data_rights_client.dart';
import 'package:mobile/features/settings/data/http_data_rights.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/domain/data_right.dart';
import 'package:mobile/features/settings/data/legal_content.dart';
import 'package:mobile/features/settings/domain/legal_document.dart';
import 'package:mobile/features/settings/presentation/screens/language_screen.dart';
import 'package:mobile/features/settings/presentation/screens/legal_document_screen.dart';
import 'package:mobile/features/settings/presentation/screens/legal_screen.dart';
import 'package:mobile/features/settings/presentation/screens/notification_preferences_screen.dart';
import 'package:mobile/features/settings/presentation/screens/privacy_screen.dart';
import 'package:mobile/features/settings/presentation/identity_review.dart';
import 'package:mobile/features/settings/presentation/screens/settings_screen.dart';
import 'package:mobile/features/liveness/presentation/widgets/daily_liveness_tile.dart';
import 'package:mobile/features/settings/presentation/widgets/mfa_preference_tile.dart';
import 'package:mobile/shared/widgets/widgets.dart';

part 'settings_route.g.dart';

/// The profile transport (WIR-11). Reachable because of BEN-1.
@Riverpod(keepAlive: true)
ProfileClient profileClient(Ref ref) =>
    HttpProfileClient(ref.watch(dioProvider));

/// Who the signed-in user is, for display.
///
/// **Its own provider, separate from the session.** A profile that cannot be fetched is a
/// card with a neutral heading; a session that cannot be read is signed out. Conflating them
/// would sign a user out because a display name failed to load.
@Riverpod(keepAlive: true)
Future<UserProfile?> currentProfile(Ref ref) async {
  // **A profile belongs to a session, so it is derived from one.**
  //
  // This used to fetch once and keep the answer for the life of the process. Two failures
  // came out of that. A read that happened before the token was in place — the router and
  // the shell both touch this during sign-in — got a 401, cached `null`, and left Settings
  // saying "Your account" and Home saying "Welcome back!" with no name until the user
  // pulled to refresh. And signing out and back in as somebody else served the previous
  // user's name and e-mail, because nothing told a cached profile that the account had
  // changed.
  //
  // Watching the session fixes both: it flips on sign-in, so the fetch is retried at the
  // moment there is a token to send, and it flips on sign-out, so nothing survives into
  // the next session.
  if (!ref.watch(hasValidSessionProvider)) return null;

  try {
    return await ref.read(profileClientProvider).me();
  } on Object {
    // Null, never a fabricated profile: SET-1's card already draws an honest fallback, and
    // a placeholder would replace it with a confident wrong answer (`WN-057`).
    return null;
  }
}

/// The data-subject-rights transport (BEN-3). Reachable because of BEN-1.
@Riverpod(keepAlive: true)
DataRightsClient dataRightsClient(Ref ref) =>
    HttpDataRightsClient(ref.watch(dioProvider));

/// The consents on file (BEN-3, SEC-08, FR-SET-04).
///
/// **Errors are not swallowed into an empty list.** "You have agreed to nothing" is false,
/// and is exactly the reassuring lie a privacy screen must not tell — so a failed fetch
/// stays a failure the screen can report.
@Riverpod(keepAlive: true)
Future<List<ConsentRecordSummary>> consentRecords(Ref ref) =>
    ref.read(dataRightsClientProvider).consents();

/// The notification preferences NOT-1 owns, as a settings-editable value (FR-SET-03).
@Riverpod(keepAlive: true)
class NotificationPreferencesController
    extends _$NotificationPreferencesController {
  @override
  Future<NotificationPreferences> build() =>
      ref.read(notificationStoreProvider).readPreferences();

  /// Applies **and persists** before the state changes.
  ///
  /// FR-SET-07's criterion is that a change "applies immediately and persists across
  /// sessions". Writing first means a crash between the two cannot leave the screen showing
  /// a setting the store does not hold — the same ordering LOC-1's `setLocale` uses.
  Future<void> _apply(NotificationPreferences next) async {
    await ref.read(notificationStoreProvider).savePreferences(next);
    state = AsyncValue<NotificationPreferences>.data(next);
  }

  Future<void> setCategory(NotificationCategory category, bool on) async {
    final NotificationPreferences? current = state.value;
    if (current == null) return;
    await _apply(current.toggle(category, on));
  }

  Future<void> setQuietHours(QuietHours? quietHours) async {
    final NotificationPreferences? current = state.value;
    if (current == null) return;
    await _apply(
      quietHours == null
          ? current.copyWith(clearQuietHours: true)
          : current.copyWith(quietHours: quietHours),
    );
  }

  Future<void> setOverride(bool allowed) async {
    final NotificationPreferences? current = state.value;
    if (current == null) return;
    await _apply(current.copyWith(allowTimeCriticalOverride: allowed));
  }
}

/// Settings, wired (SET-1).
class SettingsRoute extends ConsumerWidget {
  const SettingsRoute({
    super.key,
    required this.onAppearance,
    required this.onLanguage,
    required this.onNotifications,
    required this.onPrivacy,
    required this.onLegal,
    required this.onContact,
    required this.onVerifyIdentity,
    required this.onBack,
  });

  final VoidCallback onAppearance;
  final VoidCallback onLanguage;
  final VoidCallback onNotifications;
  final VoidCallback onPrivacy;

  /// Opens the Terms of Use and Privacy Policy (FR-SET-05).
  final VoidCallback onLegal;

  final VoidCallback onContact;
  final VoidCallback onVerifyIdentity;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ReleaseTag release = ReleaseTag.current();
    // **The server's verdict, never our inference** (`WN-130`).
    //
    // This read `!DeferredVerification.isOutstanding(furthest)` — "has this user reached the
    // end of onboarding" — and displayed the answer as "identity verified". They are
    // different facts about different things, and the first is true of everyone who
    // registered by email and never photographed anything. `/profile/me` has been answering
    // `identityStatus` all along; nothing read it.
    //
    // False while the profile is loading or if the fetch failed. On a notarisation product
    // the unknown case must read as "not verified": the cost of that is a user being offered
    // a check they have already passed, against a user being told they are verified when
    // they are not.
    final AsyncValue<UserProfile?> profile = ref.watch(currentProfileProvider);
    final bool isVerified = profile.value?.identityStatus.isVerified ?? false;
    final bool isUnderReview =
        profile.value?.identityStatus.isUnderReview ?? false;

    return _IdentityReviewRefresh(
      child: SettingsScreen(
        releaseVersion: release.version,
        releaseBuild: release.build,
        isVerified: isVerified,
        // PAL-92: a person is reviewing the check, so "Check again" replaces "Verify my
        // identity", which the server would refuse with a 409.
        isUnderReview: isUnderReview,
        isCheckingIdentity: profile.isLoading,
        onCheckIdentityAgain: () => unawaited(checkIdentityAgain(context, ref)),
        onBack: onBack,
        // WIR-11 — real now. Null while loading or when the fetch failed, which the card
        // draws as its neutral heading rather than as an error: a name that did not load is
        // not a reason to interrupt someone changing their text size.
        accountName: ref.watch(currentProfileProvider).value?.name,
        accountEmail: ref.watch(currentProfileProvider).value?.email,
        // The daily selfie check (`WN-278`). Collapses to nothing for an account the rule
        // does not apply to, so this is passed unconditionally rather than guarded here —
        // the condition is the server's and belongs with the widget that reads it.
        dailyLiveness: const DailyLivenessTile(),
        // The email-code switch (`WN-279`). The transport shipped with `WN-038` and nothing
        // ever called it, so a phone was the one place MFA could not be turned off.
        signInSecurity: const MfaPreferenceTile(),
        onAppearance: onAppearance,
        onLanguage: onLanguage,
        onNotifications: onNotifications,
        onPrivacy: onPrivacy,
        onLegal: onLegal,
        onContact: onContact,
        onVerifyIdentity: onVerifyIdentity,
        hapticEnabled: ref.watch(hapticEnabledProvider),
        soundEnabled: ref.watch(soundEnabledProvider),
        onHapticChanged: (bool on) =>
            ref.read(hapticEnabledProvider.notifier).set(enabled: on),
        onSoundChanged: (bool on) =>
            ref.read(soundEnabledProvider.notifier).set(enabled: on),
        onSignOut: () async {
          // SF-24, the confirmation copy and the partial-purge handling all live in
          // `confirmAndSignOut`, shared with the invitation screen's switch-account control.
          final bool signedOut = await confirmAndSignOut(context, ref);
          if (!signedOut) return;
          // **Not `onBack`** (`WN-159`). Settings is pushed now, so back means *pop*, and
          // popping after a sign-out returns the user to the signed-in screen they came from
          // — briefly, until the redirect notices and sends them to sign-in. `WN-107` records
          // what that flash costs. Signing out is not a way back; it replaces the stack.
          if (context.mounted) context.go(AppRoutes.login);
        },
      ),
    );
  }
}

/// Re-reads the identity status while a person is reviewing it (PAL-92): when Settings
/// opens, and whenever the app returns to the foreground.
///
/// **Only while under review.** The profile is `keepAlive` for the session, which is right
/// for every other status; a pending one is the single case where the server's answer is
/// expected to change while the app holds an old copy. The `identity:updated` alert covers
/// a running app; this covers the user who opens Settings to look.
class _IdentityReviewRefresh extends ConsumerStatefulWidget {
  const _IdentityReviewRefresh({required this.child});

  final Widget child;

  @override
  ConsumerState<_IdentityReviewRefresh> createState() =>
      _IdentityReviewRefreshState();
}

class _IdentityReviewRefreshState
    extends ConsumerState<_IdentityReviewRefresh> {
  late final AppLifecycleListener _lifecycle;

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(onResume: _refreshIfUnderReview);
    // After the first frame: invalidating a provider while the tree builds is refused.
    WidgetsBinding.instance.addPostFrameCallback(
      (Duration _) => _refreshIfUnderReview(),
    );
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  void _refreshIfUnderReview() {
    if (!mounted) return;
    final bool underReview =
        ref.read(currentProfileProvider).value?.identityStatus.isUnderReview ??
        false;
    // Asks the server to check HyperVerge too, not only re-read (see `recheckIdentity`).
    if (underReview) unawaited(recheckIdentity(context, ref));
  }

  @override
  Widget build(BuildContext context) => widget.child;
}

/// Language selection, wired (FR-SET-02).
/// Appearance, wired to the controller open item #11 unlocked (`WN-140`).
class AppearanceRoute extends ConsumerWidget {
  const AppearanceRoute({super.key, required this.onBack});

  final VoidCallback onBack;

  @override
  Widget build(BuildContext context, WidgetRef ref) => AppearanceScreen(
    selected: ref.watch(themeControllerProvider),
    // `setThemeMode` persists and rebuilds the app; nothing else to do here. It asserted
    // while the appearance was unapproved, which is why this screen did not exist.
    onSelect: (ThemeMode mode) =>
        ref.read(themeControllerProvider.notifier).setThemeMode(mode),
    onBack: onBack,
  );
}

class LanguageRoute extends ConsumerWidget {
  const LanguageRoute({super.key, required this.onBack});

  final VoidCallback onBack;

  @override
  Widget build(BuildContext context, WidgetRef ref) => LanguageScreen(
    locales: ref.watch(selectableLocalesProvider),
    selected: ref.watch(localeControllerProvider),
    nameOf: (Locale locale) => _languageName(context.l10n, locale),
    onSelect: (Locale locale) =>
        ref.read(localeControllerProvider.notifier).setLocale(locale),
    onBack: onBack,
  );
}

/// A language's name in its own language.
///
/// Falls back to the raw language tag rather than to "English": a locale the catalogue has
/// no name for is a gap, and showing `fil` makes it visible the moment Annex E open item
/// #10 adds a language, instead of silently mislabelling it.
String _languageName(AppL10n l10n, Locale locale) =>
    switch (AppLocale.tag(locale)) {
      'en' => l10n.localeNameEnglish,
      _ => AppLocale.tag(locale),
    };

/// The legal documents, wired (FR-SET-05).
///
/// **No provider, no fetch.** The documents are the Client's approved copy, compiled into
/// the app from the web content by `scripts/mobile/legal-content-sync.mjs`, so a reader with
/// no signal still reaches the agreement they are bound by — which is the one document the
/// app must never be unable to show.
class LegalRoute extends StatelessWidget {
  const LegalRoute({super.key, required this.onOpen, required this.onBack});

  final void Function(LegalDocumentKind kind) onOpen;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) => LegalScreen(
    documents: legalDocuments,
    onOpen: (LegalDocument document) => onOpen(document.kind),
    onBack: onBack,
  );
}

/// One legal document, resolved from the path segment (FR-SET-05).
class LegalDocumentRoute extends StatelessWidget {
  const LegalDocumentRoute({
    super.key,
    required this.slug,
    required this.onOpen,
    required this.onBack,
  });

  /// The `:document` segment. Unrecognised — a stale link, a typo in a mailed URL — lands on
  /// the list with a note, never on a guess: the two documents say different things, and
  /// showing the wrong one is worse than showing neither.
  final String? slug;

  final void Function(LegalDocumentKind kind) onOpen;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final LegalDocumentKind? kind = LegalDocumentKind.bySlug(slug);
    if (kind == null) {
      return LegalScreen(
        documents: legalDocuments,
        notice: context.l10n.legalDocumentUnknown,
        onOpen: (LegalDocument document) => onOpen(document.kind),
        onBack: onBack,
      );
    }
    return LegalDocumentScreen(
      document: legalDocuments.firstWhere(
        (LegalDocument document) => document.kind == kind,
      ),
      onBack: onBack,
    );
  }
}

/// Notification preferences, wired (FR-SET-03; NOT-1 owns the rules).
///
/// **Switching a category on is a permission moment** (NTF-3, FR-NOT-02). The switch is
/// the user's intent and is saved either way; if the OS has never been asked, the
/// pre-prompt appears under the switches so the intent can actually be delivered. Only an
/// explicit yes reaches the OS dialog, and "Not now" is the same remembered decline the
/// notification centre records, so neither screen asks again (SEC-10).
class NotificationPreferencesRoute extends ConsumerStatefulWidget {
  const NotificationPreferencesRoute({super.key, required this.onBack});

  final VoidCallback onBack;

  @override
  ConsumerState<NotificationPreferencesRoute> createState() =>
      _NotificationPreferencesRouteState();
}

class _NotificationPreferencesRouteState
    extends ConsumerState<NotificationPreferencesRoute> {
  /// The last category switched on during this visit; null until one is.
  NotificationCategory? _switchedOn;

  @override
  Widget build(BuildContext context) {
    final NotificationPermissionPolicy? policy = ref
        .watch(notificationPrePromptStateProvider)
        .value;
    final bool mayAsk =
        policy?.mayPrompt(PermissionMoment.preferenceEnabled) ?? false;
    return RecheckNotificationPermissionOnResume(
      child: ref
          .watch(notificationPreferencesControllerProvider)
          .when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (Object error, StackTrace stack) => QErrorView(
              failure: FailureMapper.map(error),
              onRetry: () =>
                  ref.invalidate(notificationPreferencesControllerProvider),
              // SF-26: an `alternative` recovery without these asserts, so a preferences
              // load that failed offline took the app down instead of offering a way out.
              alternativeLabel: context.l10n.commonBack,
              onAlternative: widget.onBack,
            ),
            data: (NotificationPreferences preferences) =>
                NotificationPreferencesScreen(
                  preferences: preferences,
                  onBack: widget.onBack,
                  onCategoryChanged: (NotificationCategory category, bool on) {
                    if (on) setState(() => _switchedOn = category);
                    ref
                        .read(
                          notificationPreferencesControllerProvider.notifier,
                        )
                        .setCategory(category, on);
                  },
                  onQuietHoursChanged: (QuietHours? quiet) => ref
                      .read(notificationPreferencesControllerProvider.notifier)
                      .setQuietHours(quiet),
                  onOverrideChanged: (bool allowed) => ref
                      .read(notificationPreferencesControllerProvider.notifier)
                      .setOverride(allowed),
                  prePromptCategory: mayAsk ? _switchedOn : null,
                  onAllowNotifications: () => ref
                      .read(notificationPrePromptStateProvider.notifier)
                      .allow(),
                  onDeclineNotifications: () => ref
                      .read(notificationPrePromptStateProvider.notifier)
                      .decline(),
                  onOpenNotificationSettings:
                      policy?.authorization == NotificationAuthorization.denied
                      ? () => openNotificationSettings(ref)
                      : null,
                ),
          ),
    );
  }
}

/// Privacy and data-subject rights, wired (FR-SET-04, FR-SET-06).
class PrivacyRoute extends ConsumerStatefulWidget {
  const PrivacyRoute({
    super.key,
    required this.onContact,
    required this.onBack,
  });

  final VoidCallback onContact;
  final VoidCallback onBack;

  @override
  ConsumerState<PrivacyRoute> createState() => _PrivacyRouteState();
}

class _PrivacyRouteState extends ConsumerState<PrivacyRoute> {
  DataRightReceipt? _receipt;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return PrivacyScreen(
      onBack: widget.onBack,
      onContact: widget.onContact,
      receipt: _receipt,
      // BEN-3 — both real now. Consents are available once the list has loaded; a screen
      // that offered the control before knowing would offer one that might have nothing
      // behind it.
      //
      // **Found while wiring per-row withdraw, fixed here rather than filed separately**
      // (scope discipline: a defect the build reveals in a surface the ticket already
      // touches gets fixed in the same pass). `consents` itself was never passed —
      // `areConsentsAvailable` alone drives `PrivacyScreen`'s `if (areConsentsAvailable &&
      // consents != null)` branch, and a null `consents` always took the `else`. So the
      // consent list has been rendering "We can't show your agreements here yet" in
      // production regardless of what `/privacy/consents` actually returns.
      areRightsAvailable: true,
      consents: ref.watch(consentRecordsProvider).value,
      areConsentsAvailable:
          ref.watch(consentRecordsProvider).value?.isNotEmpty ?? false,
      onExercise: (DataRight right) async {
        if (right.isDestructive) {
          final bool confirmed = await QConfirmationDialog.show(
            context,
            title: right.labelOf(l10n),
            consequence: right.consequenceOf(l10n),
            confirmLabel: right.labelOf(l10n),
            cancelLabel: l10n.commonCancel,
          );
          if (!confirmed) return;
        }
        await _submit(() => _run(right));
      },
      // BEN-3 — the defect this replaces: withdrawal used to run through `onExercise`
      // with `right.name` ('viewConsents' / 'withdrawConsent') as the purpose, matching no
      // consent row. Each row now carries its own real purpose, and only a row the server
      // marked withdrawable offers this at all — see `_ConsentCard`.
      onWithdraw: (ConsentRecordSummary consent) async {
        final bool confirmed = await QConfirmationDialog.show(
          context,
          title: l10n.setConsentWithdrawConfirmTitle(consent.purpose),
          consequence: l10n.setConsentWithdrawConsequence,
          confirmLabel: l10n.setConsentWithdraw,
          cancelLabel: l10n.commonCancel,
          // Not the destructive style: only erasure gets that (SF-24), so it keeps meaning
          // something. The consequence line says what withdrawing changes.
          isDestructive: false,
        );
        if (!confirmed) return;
        final bool submitted = await _submit(
          () => ref.read(dataRightsClientProvider).withdraw(consent.purpose),
        );
        // The withdrawn row itself, and any other row whose isWithdrawable/blockedReason
        // changed as a side effect, only update once this refetches.
        if (submitted) ref.invalidate(consentRecordsProvider);
      },
      // FR-SET-06 — the warning is on the card; the edit itself needs `/profile/me`, which
      // is cookie-authenticated (`R-01`), so it routes to support rather than opening a
      // form that cannot save.
      onEditLegalName: widget.onContact,
    );
  }

  /// Files one request and shows its receipt, or says why it failed.
  ///
  /// A failure used to escape the tap handler and show nothing, so on a server without
  /// the privacy routes (`404`) the button looked dead. The words come from the catalogue
  /// via [FailureCopy], never from the server (FR-GEN-05).
  Future<bool> _submit(Future<DataRightReceipt> Function() request) async {
    try {
      final DataRightReceipt receipt = await request();
      if (!mounted) return false;
      setState(() => _receipt = receipt);
      return true;
    } on Object catch (error) {
      if (!mounted) return false;
      final FailureCopy copy = FailureCopy.of(
        context.l10n,
        FailureMapper.map(error),
      );
      ScaffoldMessenger.maybeOf(
        context,
      )?.showSnackBar(SnackBar(content: Text(copy.title)));
      return false;
    }
  }

  Future<DataRightReceipt> _run(DataRight right) async => switch (right) {
    DataRight.requestCopy => ref.read(dataRightsClientProvider).requestCopy(),
    DataRight.deleteAccount =>
      ref.read(dataRightsClientProvider).requestDeletion(),
  };
}
