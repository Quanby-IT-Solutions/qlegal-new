import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/shared/widgets/q_confirmation_dialog.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/http_session_end.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/widgets/session_live_controls.dart';

void main() {
  Future<void> open(
    WidgetTester tester, {
    Future<void> Function()? end,
    VoidCallback? leave,
  }) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Scaffold(
          body: SessionLiveControls(
            state: const NotarialSessionState(),
            onToggle: (_) {},
            onHelp: () {},
            onLeave: leave ?? () {},
            onEndSession: end,
            hasCamera: true,
            hasMicrophone: true,
            canShareScreen: false,
          ),
        ),
      ),
    );
    await tester.tap(find.byKey(const Key('session-control-leave')));
    await tester.pumpAndSettle();
  }

  Future<void> confirm(WidgetTester tester) async {
    await tester.tap(find.text('End session'));
    await tester.pumpAndSettle();
    expect(find.text('End this session for everyone?'), findsOneWidget);
    expect(
      find.textContaining('no longer be able to add or redo signatures'),
      findsOneWidget,
    );
    await tester.tap(find.text('End session').last);
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
  }

  testWidgets('clients only have local leave', (tester) async {
    await open(tester);
    expect(find.text('Leave this session?'), findsOneWidget);
    expect(find.text('End session'), findsNothing);
  });

  testWidgets('ENP can cancel warning or leave without ending', (tester) async {
    var ends = 0;
    var leaves = 0;
    await open(
      tester,
      end: () async {
        ends++;
      },
      leave: () {
        leaves++;
      },
    );
    await tester.tap(find.text('End session'));
    await tester.pumpAndSettle();
    expect(ends, 0);
    await tester.tap(find.text('Stay in the session').last);
    await tester.pumpAndSettle();
    expect(ends, 0);
    expect(leaves, 0);
    await tester.tap(find.text('Leave the session'));
    await tester.pumpAndSettle();
    expect(leaves, 1);
    expect(ends, 0);
  });

  testWidgets('ending waits for success and prevents duplicate requests', (
    tester,
  ) async {
    final pending = Completer<void>();
    var ends = 0;
    var leaves = 0;
    await open(
      tester,
      end: () {
        ends++;
        return pending.future;
      },
      leave: () {
        leaves++;
      },
    );
    await confirm(tester);
    expect(ends, 1);
    expect(leaves, 0);
    expect(find.text('Ending session…'), findsWidgets);
    await tester.tap(find.text('Ending session…').first);
    await tester.pump();
    expect(ends, 1);
    pending.complete();
    await tester.pumpAndSettle();
    expect(ends, 1);
    expect(leaves, 1);
    expect(find.text('Leave or end this session?'), findsNothing);
  });

  testWidgets('server refusal retains session and permits retry', (
    tester,
  ) async {
    var ends = 0;
    var leaves = 0;
    await open(
      tester,
      end: () async {
        ends++;
        if (ends == 1) {
          throw DioException(
            requestOptions: RequestOptions(),
            response: Response(
              requestOptions: RequestOptions(),
              statusCode: 400,
              data: {
                'error': {'message': 'All signers must finish signing.'},
              },
            ),
          );
        }
      },
      leave: () {
        leaves++;
      },
    );
    await confirm(tester);
    await tester.pumpAndSettle();
    expect(find.text('All signers must finish signing.'), findsOneWidget);
    expect(leaves, 0);
    await confirm(tester);
    await tester.pumpAndSettle();
    expect(ends, 2);
    expect(leaves, 1);
  });

  testWidgets('end warning fits a small phone with large text', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(textScaler: const TextScaler.linear(2)),
          child: child!,
        ),
        home: Builder(
          builder: (context) => Scaffold(
            body: QConfirmationDialog(
              title: context.l10n.vidEndSessionTitle,
              consequence: context.l10n.vidEndSessionWarning,
              confirmLabel: context.l10n.vidEndSession,
              cancelLabel: context.l10n.vidLeaveStay,
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text('End session').hitTestable(), findsOneWidget);
  });

  test('uses web ended transition and propagates refusal', () async {
    final dio = Dio();
    var reject = false;
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          expect(options.method, 'PUT');
          expect(options.path, endsWith('/appointments/a1/status'));
          expect(options.data, {'status': 'ended'});
          if (reject) {
            handler.reject(DioException(requestOptions: options));
          } else {
            handler.resolve(Response(requestOptions: options, statusCode: 200));
          }
        },
      ),
    );
    await HttpSessionEndClient(dio).end('a1');
    reject = true;
    await expectLater(
      HttpSessionEndClient(dio).end('a1'),
      throwsA(isA<DioException>()),
    );
  });
}
