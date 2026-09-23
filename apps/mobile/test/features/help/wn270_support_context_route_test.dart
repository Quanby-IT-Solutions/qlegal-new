import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/support/support_context.dart';
import 'package:mobile/core/support/support_controller.dart';
import 'package:mobile/features/help/data/support_messages.dart';

/// `WN-270` — the support note says where the user actually was.
///
/// The context was reported by a `NavigatorObserver` on the root `GoRouter`, and this app
/// puts its four destinations in `StatefulShellRoute` branches with a navigator each. The
/// observer never saw an arrival at Home, Documents, Notifications or Help, so the context
/// stayed at its initial `'unknown'` and every support conversation opened by naming the
/// one thing the note exists to tell the agent.
void main() {
  test(
    '"Opened from unknown" is the untouched default, and is the symptom',
    () {
      expect(
        PlatformSupportChat.contextNote(
          const SupportContext(routeName: 'unknown'),
        ),
        'Opened from unknown',
      );
    },
  );

  test('a reported route reaches the note', () {
    final ProviderContainer container = ProviderContainer();
    addTearDown(container.dispose);

    container
        .read(supportContextControllerProvider.notifier)
        .enterRoute('help');

    expect(
      PlatformSupportChat.contextNote(
        container.read(supportContextControllerProvider),
      ),
      'Opened from help',
    );
  });

  test('and the step and reference travel with it', () {
    final ProviderContainer container = ProviderContainer();
    addTearDown(container.dispose);
    final SupportContextController controller = container.read(
      supportContextControllerProvider.notifier,
    );

    controller.enterRoute('onboarding_id_capture');
    controller.setStep('Step 6 of 10');

    expect(
      PlatformSupportChat.contextNote(
        container.read(supportContextControllerProvider),
      ),
      'Opened from onboarding_id_capture · Step 6 of 10',
    );
  });

  /// The wiring, asserted at source level — a rendered test cannot show *which*
  /// navigator an observer was attached to, and that was the whole defect.
  group('the reporter runs where every navigation is seen', () {
    final String source = File(
      'lib/core/navigation/app_router.dart',
    ).readAsStringSync();

    test('it is called from redirect, beside the onboarding recorder', () {
      final int redirect = source.indexOf('redirect: (context, state) {');
      expect(redirect, greaterThan(-1));
      final String body = source.substring(redirect, redirect + 2000);
      expect(body, contains('_recordSupportRoute(ref,'));
    });

    test(
      'and not from a root-navigator observer, which cannot see a branch',
      () {
        expect(
          source,
          isNot(contains('_SupportContextObserver')),
          reason:
              'the four destinations are StatefulShellRoute branches, and '
              'GoRouter observers watch the root navigator only',
        );
      },
    );
  });
}
