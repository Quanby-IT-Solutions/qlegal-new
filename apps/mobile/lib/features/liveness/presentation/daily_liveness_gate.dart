import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/liveness/data/daily_liveness_prompt_store.dart';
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

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    // A cold start after the OS reclaimed the process mid-check: the attempt is on disk
    // and `resumed` will never fire for it, because nothing was ever paused.
    WidgetsBinding.instance.addPostFrameCallback((_) => unawaited(_settle()));
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) unawaited(_settle());
  }

  /// Asks the server what the provider decided, if an attempt is outstanding.
  Future<void> _settle() async {
    if (!mounted) return;
    await ref.read(dailyLivenessControllerProvider.notifier).finish();
  }

  String get _location =>
      ref.read(appRouterProvider).routerDelegate.currentConfiguration.uri.path;

  Future<void> _promptIfOwed(
    DailyLiveness liveness,
    UserProfile profile,
  ) async {
    if (_showing || !mounted) return;
    if (!liveness.isOutstanding) return;
    if (DailyLivenessGate.suppressesPrompt(_location)) return;

    final DailyLivenessPromptStore store = ref.read(
      dailyLivenessPromptStoreProvider,
    );
    if (store.isSnoozed(profile.id)) return;

    setState(() => _showing = true);
    final DailyLivenessPromptChoice? choice = await showDailyLivenessPrompt(
      context,
    );
    if (!mounted) return;
    setState(() => _showing = false);

    switch (choice) {
      case DailyLivenessPromptChoice.openSettings:
        if (mounted) context.go(AppRoutes.settings);
      case DailyLivenessPromptChoice.later:
      case null:
        // `null` is a back gesture or a tap outside, which is the same intent as the
        // button: not now. Snoozed either way, or the prompt returns on the next frame
        // and the user cannot leave it (SF-26).
        await store.snooze(profile.id, now: DateTime.now());
    }
  }

  @override
  Widget build(BuildContext context) {
    final DailyLiveness? liveness = ref
        .watch(dailyLivenessControllerProvider)
        .value;
    final UserProfile? profile = ref.watch(currentProfileProvider).value;

    if (liveness != null && profile != null) {
      // After the frame: showing a dialog during build asserts, and the prompt is a
      // consequence of state rather than part of the tree.
      WidgetsBinding.instance.addPostFrameCallback(
        (_) => unawaited(_promptIfOwed(liveness, profile)),
      );
    }

    return widget.child;
  }
}
