import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/liveness/data/daily_liveness_prompt_store.dart';
import 'package:mobile/features/liveness/data/pending_daily_liveness_store.dart';
import 'package:mobile/features/liveness/presentation/daily_liveness_controller.dart';
import 'package:mobile/features/liveness/presentation/widgets/daily_liveness_prompt.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

/// Raises the daily-liveness prompt, and settles an attempt the browser finished.
///
/// **Two jobs in one widget because they are one fact.** Web splits them — `site-chrome`
/// mounts `DailyLivenessNotice`, and the hosted flow returns through
/// `/appointments/liveness/callback`, which reads the transaction id out of the URL. A
/// phone gets no callback: the provider redirects a *browser*, and the only signal the app
/// receives is its own `resumed` lifecycle event. So the thing that prompts and the thing
/// that completes have to be the same long-lived widget, mounted where every route can be
/// returned to.
///
/// Mounted inside `SupportScope` so FND-4's help still paints over the prompt, and inside
/// `OperationalGate` so maintenance and forced-update screens are not interrupted by it.
///
/// **This widget is above the Navigator**, so its own `context` can neither show a dialog
/// nor navigate. Both go through the router and its navigator key.
class DailyLivenessGate extends ConsumerStatefulWidget {
  const DailyLivenessGate({super.key, required this.child});

  final Widget child;

  /// Routes the prompt must not appear over.
  ///
  /// Web's two exclusions, in mobile's terms (`daily-liveness-notice.tsx`):
  ///
  /// * **The session** — `isMeetingSessionPath`. A dialog over a lobby or a live notarial
  ///   act invites the user out of a legal proceeding, which is the same reason NAV-1's
  ///   bottom bar is taken away there. The lobby states the requirement itself.
  /// * **Settings** — `isProfileLivenessFocusPath`. The card is already on screen; a modal
  ///   restating it in front of the control it points at is noise.
  ///
  /// Onboarding and sign-in need no entry: the rule only applies to a *verified* `enp` or
  /// `client`, so the server answers `dailyLivenessRequired: false` for everyone still
  /// getting there.
  static bool suppressesPrompt(String location) {
    if (location.startsWith(AppRoutes.sessionLobby)) return true;
    if (location.startsWith(AppRoutes.sessionLive)) return true;
    // IEN-2: the in-person sign page asks for today's check itself, in its own step.
    if (location.contains('/ien-sign')) return true;
    if (location.startsWith(AppRoutes.settings)) return true;
    return false;
  }

  @override
  ConsumerState<DailyLivenessGate> createState() => _DailyLivenessGateState();
}

class _DailyLivenessGateState extends ConsumerState<DailyLivenessGate>
    with WidgetsBindingObserver {
  /// True while the prompt is on screen, so a rebuild cannot stack a second one.
  bool _showing = false;

  /// Set once the user left the prompt to take the check or to read the card. Holds it
  /// back until the app is next resumed, without the 24-hour snooze of "later".
  bool _heldUntilResume = false;

  late final GoRouter _router;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    // A prompt held back on an excluded route, or removed by a redirect, gets its next
    // chance on the next navigation.
    _router = ref.read(appRouterProvider);
    _router.routerDelegate.addListener(_schedulePrompt);
    // A cold start after the OS reclaimed the process mid-check: the attempt is on disk
    // and `resumed` will never fire for it, because nothing was ever paused.
    WidgetsBinding.instance.addPostFrameCallback((_) => unawaited(_settle()));
  }

  @override
  void dispose() {
    _router.routerDelegate.removeListener(_schedulePrompt);
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) unawaited(_settle(resumed: true));
  }

  /// Asks the server what the provider decided, if an attempt is outstanding, and on a
  /// resume re-reads the check: the day may have turned, or it was taken elsewhere.
  Future<void> _settle({bool resumed = false}) async {
    if (!mounted) return;
    final PendingDailyLivenessStore pending = ref.read(
      pendingDailyLivenessStoreProvider,
    );
    final bool wasPending = pending.read() != null;
    await ref.read(dailyLivenessControllerProvider.notifier).finish();
    if (!mounted) return;

    if (resumed) {
      _heldUntilResume = false;
      if (ref.read(dailyLivenessControllerProvider).value?.isRequired ??
          false) {
        ref.invalidate(dailyLivenessControllerProvider);
      }
      _schedulePrompt();
    }

    // Web's callback page says how the check ended. Only once the server has decided.
    if (!wasPending || pending.read() != null) return;
    final DailyLiveness liveness = await ref.read(
      dailyLivenessControllerProvider.future,
    );
    if (!mounted || !liveness.isRequired) return;
    if (liveness.isComplete) {
      _say(context.l10n.livenessDailyPassed);
    } else if (liveness.wasRefused) {
      _say(context.l10n.livenessDailyRefused);
    }
  }

  void _say(String message) {
    try {
      ScaffoldMessenger.maybeOf(context)?.showSnackBar(
        SnackBar(content: Text(message), duration: const Duration(seconds: 6)),
      );
    } on Object {
      // No `Scaffold` is up yet to carry it. The card states the same result.
    }
  }

  void _schedulePrompt() {
    // After the frame: showing a dialog during build asserts.
    WidgetsBinding.instance
      ..addPostFrameCallback((_) => unawaited(_promptIfOwed()))
      ..ensureVisualUpdate();
  }

  Future<void> _promptIfOwed() async {
    if (!mounted || _showing || _heldUntilResume) return;

    final AsyncValue<DailyLiveness> state = ref.read(
      dailyLivenessControllerProvider,
    );
    final UserProfile? profile = ref.read(currentProfileProvider).value;
    // A value being re-read is yesterday's answer; wait for the new one.
    if (state.isLoading || profile == null) return;
    if (!(state.value?.isOutstanding ?? false)) return;
    if (DailyLivenessGate.suppressesPrompt(
      _router.routerDelegate.currentConfiguration.uri.path,
    )) {
      return;
    }

    final DailyLivenessPromptStore store = ref.read(
      dailyLivenessPromptStoreProvider,
    );
    if (store.isSnoozed(profile.id)) return;

    final BuildContext? navigatorContext =
        _router.routerDelegate.navigatorKey.currentContext;
    if (navigatorContext == null || !navigatorContext.mounted) return;

    _showing = true;
    final DailyLivenessPromptChoice? choice;
    try {
      choice = await showDailyLivenessPrompt(navigatorContext);
    } finally {
      _showing = false;
    }
    if (!mounted) return;

    switch (choice) {
      case DailyLivenessPromptChoice.later:
        await store.snooze(profile.id, now: DateTime.now());
      case DailyLivenessPromptChoice.openSettings:
        _heldUntilResume = true;
        _router.go(AppRoutes.settings);
      case DailyLivenessPromptChoice.started:
        _heldUntilResume = true;
      case DailyLivenessPromptChoice.passed:
        break;
      case null:
        // Taken down by a redirect, not by the user, so nothing was declined.
        _schedulePrompt();
    }
  }

  @override
  Widget build(BuildContext context) {
    ref
      ..watch(dailyLivenessControllerProvider)
      ..watch(currentProfileProvider);
    _schedulePrompt();

    return widget.child;
  }
}
