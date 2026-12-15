import 'dart:async';

import 'package:dio/dio.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_shell.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/presentation/document_providers.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// `WN-291`, moved to the VD-29 v6 upload path when the add-document page was removed.
///
/// A pick that never answers used to leave the old page inert, because `_busy` gated its
/// controls. The sheet has no such gate: while the picker is open nothing is pending, and
/// once it answers with nothing the sheet is as it was, ready for another try.
void main() {
  Future<void> pump(WidgetTester tester, DocumentPicker picker) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final GoRouter router = GoRouter(
      initialLocation: '/documents',
      routes: <RouteBase>[
        ShellRoute(
          builder: (BuildContext context, GoRouterState state, Widget c) =>
              QAppShell(location: state.matchedLocation, child: c),
          routes: <RouteBase>[
            for (final NavDestination d in NavDestination.values)
              GoRoute(
                path: d.route,
                builder: (BuildContext context, GoRouterState state) =>
                    Scaffold(body: Center(child: Text('tab ${d.route}'))),
              ),
          ],
        ),
      ],
    );
    addTearDown(router.dispose);
    final ProviderContainer container = ProviderContainer(
      overrides: [
        draftSecureStorageProvider.overrideWithValue(InMemorySecureStore()),
        documentPickerProvider.overrideWithValue(picker),
        dioProvider.overrideWithValue(Dio()),
        currentProfileProvider.overrideWith(
          (Ref ref) async => UserProfile.fromJson(<String, Object?>{
            'id': 'u1',
            'name': 'Maria Santos',
            'email': 'maria@example.ph',
            'role': 'client',
            'identityStatus': 'verified',
            'emailVerified': true,
            'phone': '+639171234567',
          })!,
        ),
      ],
    );
    addTearDown(container.dispose);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp.router(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          routerConfig: router,
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(QClientNavBar.createKey));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('service-select-card-notarization')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('session-mode-card-remote')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('session-mode-continue')));
    await tester.pumpAndSettle();
  }

  Future<void> tapFiles(WidgetTester tester) async {
    await tester.tap(find.byKey(const Key('add-documents-upload-tile')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('upload-option-files')));
    await tester.pumpAndSettle();
  }

  testWidgets('a pick that never answers shows no pending card', (
    WidgetTester tester,
  ) async {
    final _HangingPicker picker = _HangingPicker();
    await pump(tester, picker);
    await tapFiles(tester);
    expect(picker.asks, 1);
    expect(find.byKey(const Key('add-documents-pending-0')), findsNothing);
    expect(find.byKey(const Key('add-documents-upload-tile')), findsOneWidget);
  });

  testWidgets(
    'a pick that answers with nothing leaves the sheet ready to retry',
    (WidgetTester tester) async {
      final _HangingPicker picker = _HangingPicker();
      await pump(tester, picker);
      await tapFiles(tester);
      picker.answer(0, const DocumentChoiceCancelled());
      await tester.pumpAndSettle();

      await tapFiles(tester);
      expect(picker.asks, 2);
      picker.answer(1, const DocumentChoiceCancelled());
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(find.byKey(const Key('add-documents-heading')), findsOneWidget);
    },
  );
}

/// A picker whose futures are completed by the test, never by itself.
class _HangingPicker implements DocumentPicker {
  final List<Completer<DocumentChoice>> _calls = <Completer<DocumentChoice>>[];

  int get asks => _calls.length;

  void answer(int index, DocumentChoice choice) =>
      _calls[index].complete(choice);

  @override
  Future<DocumentChoice> choose(DocumentSource source) {
    final Completer<DocumentChoice> call = Completer<DocumentChoice>();
    _calls.add(call);
    return call.future;
  }
}
