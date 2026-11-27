import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/domain/philippine_mobile.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// FLOW-1 (PAL-188) — a client without a mobile number could not send any request.
///
/// Since 10/23 `create` on `staging` refuses a client's request unless the profile holds a
/// Philippine mobile number (`resolveClientUploadPhone`), and the phone never asked for
/// one. Miguel's call: a screen of its own before step 1.
void main() {
  group('the server\'s rule (`normalizePhilippineMobile`)', () {
    test('accepts the three forms and returns E.164', () {
      expect(normalizePhilippineMobile('09171234567'), '+639171234567');
      expect(normalizePhilippineMobile('639171234567'), '+639171234567');
      expect(normalizePhilippineMobile('+639171234567'), '+639171234567');
      expect(normalizePhilippineMobile('9171234567'), '+639171234567');
    });

    test('allows spaces, dashes and brackets', () {
      expect(normalizePhilippineMobile(' 0917 123 4567 '), '+639171234567');
      expect(normalizePhilippineMobile('(0917)-123-4567'), '+639171234567');
      expect(normalizePhilippineMobile('+63 917 123 4567'), '+639171234567');
    });

    test('refuses what the server refuses', () {
      for (final String bad in <String>[
        '',
        '   ',
        '0917123456', // ten digits
        '091712345678', // twelve
        '08171234567', // not a mobile prefix
        '+1 555 123 4567',
        '0917.123.4567', // a dot is not allowed
        '0917abc4567',
      ]) {
        expect(normalizePhilippineMobile(bad), isNull, reason: bad);
      }
    });
  });

  group('the gate before the wizard', () {
    const UserProfile noPhone = UserProfile(
      id: 'u1',
      name: 'Maria Santos',
      email: 'maria@example.ph',
      identityStatus: IdentityStatus.verified,
    );
    const UserProfile withPhone = UserProfile(
      id: 'u1',
      name: 'Maria Santos',
      email: 'maria@example.ph',
      identityStatus: IdentityStatus.verified,
      phone: '+639171234567',
    );

    late List<UserProfile> answers;
    late _Profiles profiles;

    Future<void> pump(WidgetTester tester) async {
      final InMemorySecureStore vault = InMemorySecureStore();
      vault.values[DraftStore.keyFor(
        RequestDraftController.draftId,
      )] = jsonEncode(
        const RequestDraft(
          purpose: AppointmentPurpose.notarization,
        ).toDraftValues(),
      );
      final ProviderContainer container = ProviderContainer(
        overrides: [
          draftSecureStorageProvider.overrideWithValue(vault),
          profileClientProvider.overrideWithValue(profiles),
          currentProfileProvider.overrideWith(
            (Ref ref) async =>
                answers.length == 1 ? answers.first : answers.removeAt(0),
          ),
        ],
      );
      addTearDown(container.dispose);
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            home: const RequestWizardRoute(),
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    setUp(() => profiles = _Profiles());

    testWidgets('a client with no number is asked for one first', (
      WidgetTester tester,
    ) async {
      answers = <UserProfile>[noPhone];
      await pump(tester);
      expect(find.byKey(const Key('request-phone-gate')), findsOneWidget);
    });

    testWidgets('a client with a number sees no extra step', (
      WidgetTester tester,
    ) async {
      answers = <UserProfile>[withPhone];
      await pump(tester);
      expect(find.byKey(const Key('request-phone-gate')), findsNothing);
    });

    testWidgets('a number the server would refuse is refused here, unsent', (
      WidgetTester tester,
    ) async {
      answers = <UserProfile>[noPhone];
      await pump(tester);
      await tester.enterText(
        find.descendant(
          of: find.byKey(const Key('request-phone-field')),
          matching: find.byType(EditableText),
        ),
        '0817 123 4567',
      );
      await tester.tap(find.byKey(const Key('request-phone-save')));
      await tester.pumpAndSettle();

      expect(
        find.text(
          'Enter a Philippine mobile number, like 0917 123 4567 or '
          '+63 917 123 4567.',
        ),
        findsOneWidget,
      );
      expect(profiles.saved, isEmpty);
      expect(find.byKey(const Key('request-phone-gate')), findsOneWidget);
    });

    testWidgets('a good number is saved as E.164 and the wizard opens', (
      WidgetTester tester,
    ) async {
      answers = <UserProfile>[noPhone, withPhone];
      await pump(tester);
      await tester.enterText(
        find.descendant(
          of: find.byKey(const Key('request-phone-field')),
          matching: find.byType(EditableText),
        ),
        '0917 123 4567',
      );
      await tester.tap(find.byKey(const Key('request-phone-save')));
      await tester.pumpAndSettle();

      expect(profiles.saved, <String>['+639171234567']);
      expect(find.byKey(const Key('request-phone-gate')), findsNothing);
    });
  });
}

class _Profiles extends UnavailableProfileClient {
  _Profiles();

  final List<String> saved = <String>[];

  @override
  Future<UserProfile> updatePhone(String phoneE164) async {
    saved.add(phoneE164);
    return UserProfile(
      id: 'u1',
      name: 'Maria Santos',
      email: 'maria@example.ph',
      identityStatus: IdentityStatus.verified,
      phone: phoneE164,
    );
  }
}
