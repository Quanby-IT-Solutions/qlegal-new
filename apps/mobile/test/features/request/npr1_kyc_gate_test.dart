import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// NPR-1 — the KYC gate covers the *route*, not the button that happened to open it.
///
/// Home already refused an unverified user who tapped "Start notarization", but Home is one
/// of several ways to `/request/new`: a `notarize` deep link, a restored draft, a booking
/// invitation and the router's own resume all arrive without passing that check. Web gates
/// the form itself — `principal-upload-document-form` renders `ProfileKycRequiredCard`
/// *instead of* the form — so every path is covered by one rule. These assert both branches
/// of the same rule here.
void main() {
  UserProfile profileWith(IdentityStatus status) => UserProfile(
    id: 'u-1',
    name: 'Maria Santos',
    email: 'maria@example.ph',
    identityStatus: status,
  );

  Widget route({required AsyncValue<UserProfile?> profile}) => ProviderScope(
    overrides: [
      currentProfileProvider.overrideWith((Ref ref) {
        // A never-completing future is how "still in flight" is expressed — the loading
        // branch is a real state the route has to handle, not an absence of one.
        if (profile is AsyncLoading) return Completer<UserProfile?>().future;
        return Future<UserProfile?>.value(profile.value);
      }),
    ],
    child: MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: AnalyticsScope(
        service: AnalyticsService(
          sink: RecordingAnalyticsSink(),
          consent: AnalyticsConsent.unknown,
          releaseTag: const ReleaseTag(
            version: '1.0.0',
            build: '1',
            environment: 'test',
          ),
        ),
        child: const RequestWizardRoute(),
      ),
    ),
  );

  group('NPR1 — a client WITHOUT verified identity cannot reach the wizard', () {
    for (final IdentityStatus status in <IdentityStatus>[
      IdentityStatus.unverified,
      IdentityStatus.pending,
      IdentityStatus.rejected,
      IdentityStatus.expired,
    ]) {
      testWidgets('$status is refused, and told why', (
        WidgetTester tester,
      ) async {
        final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
        await tester.pumpWidget(
          route(profile: AsyncData<UserProfile?>(profileWith(status))),
        );
        await tester.pumpAndSettle();

        // Explains rather than refuses, and offers the real flow — FR-NAV-05's shape,
        // reusing Home's copy rather than writing a second version of it.
        expect(find.text(l10n.verifyNeededTitle), findsOneWidget);
        expect(find.text(l10n.verifyNeededBody), findsOneWidget);
        expect(
          find.widgetWithText(QButton, l10n.verifyNeededAction),
          findsOneWidget,
        );
        // The wizard itself is not built at all — not merely hidden behind a dialog.
        expect(find.text(l10n.docAddTitle), findsNothing);
      });
    }

    testWidgets('a profile that failed to load refuses, but offers a retry', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        route(profile: const AsyncData<UserProfile?>(null)),
      );
      await tester.pumpAndSettle();

      expect(find.text(l10n.verifyNeededTitle), findsOneWidget);
      // SF-26 — never one way out. A failed fetch looks exactly like an unverified
      // profile from here, and this is how a verified user on a bad connection gets
      // their real answer without being marched back through onboarding.
      expect(
        find.widgetWithText(QButton, l10n.commonRefresh),
        findsOneWidget,
        reason: 'refusing with no retry would punish a dropped request',
      );
    });
  });

  group('NPR1 — a client WITH verified identity is let through', () {
    testWidgets('the gate is not shown', (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        route(
          profile: AsyncData<UserProfile?>(
            profileWith(IdentityStatus.verified),
          ),
        ),
      );
      await tester.pump();

      expect(find.text(l10n.verifyNeededTitle), findsNothing);
      expect(
        find.widgetWithText(QButton, l10n.verifyNeededAction),
        findsNothing,
      );
    });
  });

  group('NPR1 — waiting is not a verdict', () {
    testWidgets('an unresolved profile shows loading, not a refusal', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        route(profile: const AsyncLoading<UserProfile?>()),
      );
      await tester.pump();

      // Refusing while the answer is in flight would send a verified user to redo their
      // ID every time they opened the wizard on a slow connection.
      expect(find.text(l10n.verifyNeededTitle), findsNothing);
    });
  });
}
