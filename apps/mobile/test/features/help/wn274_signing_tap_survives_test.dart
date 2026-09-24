import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/session/data/ien_session_entry.dart';
import 'package:mobile/features/session/presentation/open_appointment_signing.dart';

/// `WN-274` — tapping "Go to signing" must not take the app down.
///
/// `openAppointmentSigning` reported every outcome with a snackbar.
/// `ScaffoldMessenger.maybeOf` finds the one `MaterialApp` installs at the root, so it is
/// never null — but `showSnackBar` *asserts* unless a `Scaffold` is registered with it,
/// and the Messages route's screens are bare `Material`s under a `ColoredBox` page. Every
/// tap from a message threw, fatally, before the signing entry had even been asked for.
class _StubEntry implements IenSessionEntry {
  _StubEntry(this.result);

  final IenEntryResult result;
  final List<String> asked = <String>[];

  @override
  Future<IenEntryResult> open(String appointmentId) async {
    asked.add(appointmentId);
    return result;
  }
}

void main() {
  Future<void> pumpAndTap(
    WidgetTester tester, {
    required bool withScaffold,
    required _StubEntry entry,
  }) async {
    late BuildContext captured;
    late WidgetRef capturedRef;
    final Widget inner = Consumer(
      builder: (BuildContext context, WidgetRef ref, Widget? _) {
        captured = context;
        capturedRef = ref;
        return const SizedBox.shrink();
      },
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [ienSessionEntryProvider.overrideWithValue(entry)],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: withScaffold ? Scaffold(body: inner) : Material(child: inner),
        ),
      ),
    );

    await openAppointmentSigning(captured, capturedRef, 'apt-1');
    await tester.pumpAndSettle();
  }

  testWidgets('a route with no Scaffold still reaches the signing entry', (
    WidgetTester tester,
  ) async {
    final _StubEntry entry = _StubEntry(const IenEntryNoDocument());

    await pumpAndTap(tester, withScaffold: false, entry: entry);

    // The whole point: the work happens, and nothing throws on the way to saying so.
    expect(entry.asked, <String>['apt-1']);
    expect(tester.takeException(), isNull);
  });

  testWidgets('`WN-275` — a Scaffold below the caller is still found', (
    WidgetTester tester,
  ) async {
    // `Scaffold.maybeOf` searches *upwards*. A route that builds its own `Scaffold` and
    // then calls this from the `State`'s own context is above it, so the guard found
    // nothing and every sentence went to the log instead of the screen. The body has to
    // hand down a context from beneath.
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    final _StubEntry entry = _StubEntry(const IenEntryNoDocument());
    late BuildContext below;
    late WidgetRef ref;

    await tester.pumpWidget(
      ProviderScope(
        overrides: [ienSessionEntryProvider.overrideWithValue(entry)],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: Scaffold(
            body: Builder(
              builder: (BuildContext inner) => Consumer(
                builder: (BuildContext _, WidgetRef r, Widget? child) {
                  below = inner;
                  ref = r;
                  return const SizedBox.shrink();
                },
              ),
            ),
          ),
        ),
      ),
    );

    await openAppointmentSigning(below, ref, 'apt-1');
    await tester.pumpAndSettle();

    expect(find.byType(SnackBar), findsWidgets);
    expect(
      find.text(l10n.apptEntryOpening).evaluate().isNotEmpty ||
          find.text(l10n.apptEntryNoDocument).evaluate().isNotEmpty,
      isTrue,
    );
  });

  testWidgets('and one with a Scaffold says what happened', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    final _StubEntry entry = _StubEntry(const IenEntryNoDocument());

    await pumpAndTap(tester, withScaffold: true, entry: entry);

    // The queue is "Opening…" then the outcome; either one on screen proves the
    // messenger had somewhere to present, which is the difference being tested.
    expect(find.byType(SnackBar), findsWidgets);
    expect(
      find.text(l10n.apptEntryOpening).evaluate().isNotEmpty ||
          find.text(l10n.apptEntryNoDocument).evaluate().isNotEmpty,
      isTrue,
    );
    expect(tester.takeException(), isNull);
  });
}
