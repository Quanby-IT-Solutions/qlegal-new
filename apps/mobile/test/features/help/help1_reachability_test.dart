import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/features/help/domain/help_entry.dart';
import 'package:mobile/features/help/presentation/screens/help_screen.dart';
import 'package:mobile/features/help/presentation/screens/help_topic_screen.dart';
import 'package:mobile/features/ops/presentation/screens/forced_update_screen.dart';
import 'package:mobile/features/ops/presentation/screens/maintenance_screen.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// QA-HELP-1 — the help surfaces, and what AC4 actually looks like.
///
/// **Every existing capture of a gate shows a hotline that does not exist.** `OPS1-T05`
/// and `SUP1-T05` both build `SupportContact(hotline: '(02) 8888 1234')`, and no
/// environment has one: `SUPPORT_HOLINE` is empty in dev, staging **and production**,
/// because the number is Annex E open item #9 and is still Client-owned. The behaviour of
/// the unconfigured case is tested — `opsUpdateCallUnavailable` is asserted — but it had no
/// picture, so the evidence pack showed a working Call button for a state the app cannot
/// currently produce.
///
/// These capture what ships today.
///
/// **They also mount `SupportScope`, and the first draft did not.** Without it the gate
/// screens render with no support affordance — and `opsUpdateCallUnavailable` tells the
/// user to "Use Get help", which then names a control that is not on screen. `app.dart`
/// puts `OperationalGate` *inside* `SupportScope` precisely so the pill is painted over
/// these screens, so a capture without it is a picture of a state the app does not
/// produce: the same defect as the fake hotline, committed while documenting it.
void main() {
  /// What every config file compiles in right now.
  const SupportContact unconfigured = SupportContact(hotline: '', hours: '');

  /// What the existing captures assume, kept for the side-by-side.
  const SupportContact configured = SupportContact(
    hotline: '(02) 8888 1234',
    hours: 'Mon-Fri 8AM-5PM',
  );

  /// `ProviderScope` for the controller `SupportScope` reads; the scope itself because
  /// every route in the app sits beneath one.
  Widget supported(Widget child) =>
      ProviderScope(child: SupportScope(child: child));

  Widget help(SupportContact contact) => HelpScreen(
    contact: contact,
    isOffline: false,
    onChat: () {},
    onCall: () {},
    onRefresher: () {},
    onOpenFaq: (FaqItem _) {},
    onOpenTopic: (HelpEntry _) {},
    onLeaveMessage: () {},
  );

  group('QA-HELP-1 AC1 — help, as the user sees it in the app', () {
    /// **The first capture of a tabbed screen with its navigation bar.** Help is one of
    /// the four `NavDestination` routes, so in the running app the bar takes the bottom of
    /// every one of these screens; a capture without it shows content occupying space the
    /// bar owns and a screen taller than it is.
    testWidgets('the help screen, inside the tabbed shell', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'help-1/help-in-shell',
        chrome: PumpChrome.page,
        shellLocation: AppRoutes.help,
        builder: (BuildContext context) => help(configured),
      );
    });

    /// A topic's detail had only a pseudo-localised capture (`SUP1-T05`), so the answer a
    /// user actually reads had never been evidenced in the language it ships in.
    testWidgets('a topic detail, in English', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'help-1/help-topic-english',
        builder: (BuildContext context) => HelpTopicScreen(
          title: 'Proving who you are',
          body:
              'The law says a notary must know who signed. You take a photo of your ID '
              'and a short video of your face.',
          isOffline: false,
          onChat: () {},
          onCall: () {},
          onBack: () {},
        ),
      );
    });
  });

  group('QA-HELP-1 AC4 — help under a gate, with the hotline as it ships', () {
    /// **Not a link to the help screen**, which the gate has already replaced — the number
    /// itself, on the gate. That is the design, and it is the right one. What it means
    /// today is that the only offered route to a human is a control that cannot be used.
    testWidgets('forced update, no hotline configured', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'help-1/forced-update-no-hotline',
        builder: (BuildContext context) => supported(
          ForcedUpdateScreen(
            contact: unconfigured,
            storeUnavailable: false,
            onOpenStore: () {},
            onCall: () {},
          ),
        ),
      );
    });

    testWidgets('maintenance, no hotline configured', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'help-1/maintenance-no-hotline',
        builder: (BuildContext context) => supported(
          MaintenanceScreen(
            contact: unconfigured,
            operatorMessage: 'We are upgrading the notarial registry.',
            onRetry: () {},
            onCall: () {},
          ),
        ),
      );
    });

    /// The forced-update screen in English. `OPS1-T05` captured it only under
    /// pseudo-localisation, so the sentence a locked-out user reads had never been shown.
    testWidgets('forced update, in English, with a hotline', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'help-1/forced-update-english',
        builder: (BuildContext context) => supported(
          ForcedUpdateScreen(
            contact: configured,
            storeUnavailable: false,
            onOpenStore: () {},
            onCall: () {},
          ),
        ),
      );
    });

    /// Help's own Call affordance under the same condition: chat is the forward path when
    /// there is no number, which is SF-26's requirement that no state is a dead end.
    testWidgets('the help screen itself, no hotline configured', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'help-1/help-no-hotline',
        chrome: PumpChrome.page,
        shellLocation: AppRoutes.help,
        builder: (BuildContext context) => help(unconfigured),
      );
    });
  });
}
