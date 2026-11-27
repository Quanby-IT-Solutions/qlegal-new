import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/support/support_context.dart';
import 'package:mobile/core/support/support_controller.dart';

/// FR-SUP-03 / SF-29 — context attachment and proactive help.
void main() {
  ProviderContainer makeContainer() {
    final ProviderContainer container = ProviderContainer();
    addTearDown(container.dispose);
    return container;
  }

  group('FR-SUP-03 — the user is never asked where they are', () {
    test('the route is attached automatically', () {
      final ProviderContainer container = makeContainer();
      container
          .read(supportContextControllerProvider.notifier)
          .enterRoute('onb-verify-email');

      expect(
        container.read(supportContextControllerProvider).routeName,
        'onb-verify-email',
      );
    });

    test('the payload carries route, step and account reference', () {
      final SupportContext context = const SupportContext(
        routeName: 'onb-id-capture',
        stepLabel: 'Step 8 of 10',
        accountReference: 'QL-2026-0826-001',
      );

      expect(context.toPayload(), <String, Object?>{
        'route': 'onb-id-capture',
        'step': 'Step 8 of 10',
        'accountRef': 'QL-2026-0826-001',
      });
    });

    test('the payload carries no personal data', () {
      // SEC-09's reasoning applied to a third-party chat vendor whose selection is still
      // open item #5: the reference is opaque, and there is no field for a name or email
      // to be put in.
      const SupportContext context = SupportContext(
        routeName: 'onb-email',
        accountReference: 'QL-2026-0826-001',
      );
      final String serialised = context.toPayload().toString();

      expect(serialised, isNot(contains('@')));
      expect(context.toPayload().keys, isNot(contains('name')));
      expect(context.toPayload().keys, isNot(contains('email')));
    });

    test('absent fields are omitted rather than sent as null', () {
      const SupportContext context = SupportContext(routeName: 'login');

      expect(context.toPayload(), <String, Object?>{'route': 'login'});
    });
  });

  group('SF-29 — the same step failed twice', () {
    test('one failure does not surface help', () {
      final ProviderContainer container = makeContainer();
      container
          .read(supportContextControllerProvider.notifier)
          .recordFailure('id-capture');

      expect(container.read(shouldOfferProactiveHelpProvider), isFalse);
    });

    test('the same step twice does', () {
      final ProviderContainer container = makeContainer();
      final SupportContextController controller = container.read(
        supportContextControllerProvider.notifier,
      );
      controller.recordFailure('id-capture');
      controller.recordFailure('id-capture');

      expect(container.read(shouldOfferProactiveHelpProvider), isTrue);
      expect(container.read(supportContextControllerProvider).failureCount, 2);
    });

    test('two *different* steps failing once each does not', () {
      // The negative branch that matters. SF-29 says "the **same** step twice"; offering
      // help for one failure each on two unrelated steps is noise, and noise trains the
      // user to dismiss the offer that matters.
      final ProviderContainer container = makeContainer();
      final SupportContextController controller = container.read(
        supportContextControllerProvider.notifier,
      );
      controller.recordFailure('id-capture');
      controller.recordFailure('liveness');

      expect(container.read(shouldOfferProactiveHelpProvider), isFalse);
    });

    test('succeeding clears the count', () {
      final ProviderContainer container = makeContainer();
      final SupportContextController controller = container.read(
        supportContextControllerProvider.notifier,
      );
      controller.recordFailure('id-capture');
      controller.recordFailure('id-capture');
      expect(container.read(shouldOfferProactiveHelpProvider), isTrue);

      controller.recordSuccess('id-capture');

      expect(container.read(shouldOfferProactiveHelpProvider), isFalse);
    });

    test('moving to another screen clears the count', () {
      // Otherwise a user who failed ID capture twice is offered help on every screen for
      // the rest of the session.
      final ProviderContainer container = makeContainer();
      final SupportContextController controller = container.read(
        supportContextControllerProvider.notifier,
      );
      controller.recordFailure('id-capture');
      controller.recordFailure('id-capture');

      controller.enterRoute('onb-liveness');

      expect(container.read(shouldOfferProactiveHelpProvider), isFalse);
    });

    test('the account reference survives navigation', () {
      final ProviderContainer container = makeContainer();
      final SupportContextController controller = container.read(
        supportContextControllerProvider.notifier,
      );
      controller.setAccountReference('QL-2026-0826-001');
      controller.enterRoute('onb-liveness');

      expect(
        container.read(supportContextControllerProvider).accountReference,
        'QL-2026-0826-001',
      );
    });
  });
}
