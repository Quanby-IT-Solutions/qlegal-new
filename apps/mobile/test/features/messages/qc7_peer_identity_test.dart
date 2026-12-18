import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/messages/presentation/widgets/peer_profile_sheet.dart';

import 'support/qchat_harness.dart';

/// QC-7 (PAL-118): the thread says who you are talking to.
///
/// D-3 (Miguel, 2026-10-11): identity plus bio and join date; no shared documents or
/// prefilled forms, which are web's secretary and accounting workflows.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  DmConversation withPeer({required bool verified}) => DmConversation(
    id: 'c1',
    participantIds: const <String>['me', 'peer'],
    participantNames: const <String>['Maria Client', 'Atty. Reyes'],
    participantVerified: <bool>[false, verified],
  );

  const DmPeerProfile notary = DmPeerProfile(
    id: 'peer',
    name: 'Atty. Reyes',
    role: 'ENP',
    isVerified: true,
    bio: 'Notary in Makati.',
  );

  group(
    'QC7-T01 — the conversation says whether the other person is verified',
    () {
      test('read by position, for the participant who is not the user', () {
        final DmConversation c = DmConversation.fromJson(<String, Object?>{
          'id': 'c1',
          'participantIds': <String>['peer', 'me'],
          'participantNames': <String>['Atty. Reyes', 'Maria Client'],
          'participantVerified': <bool>[true, false],
        })!;
        expect(c.peerIdFor('me'), 'peer');
        expect(c.peerVerifiedFor('me'), isTrue);
        expect(c.peerVerifiedFor('peer'), isFalse);
      });

      test('a missing answer is never a verification', () {
        final DmConversation c = DmConversation.fromJson(<String, Object?>{
          'id': 'c1',
          'participantIds': <String>['me', 'peer'],
        })!;
        expect(c.peerVerifiedFor('me'), isFalse);
        expect(const DmConversation(id: 'x').peerIdFor('me'), isNull);
      });
    },
  );

  test('QC7-T02 — the profile maps every field it keeps', () {
    final DmPeerProfile p = DmPeerProfile.fromJson(<String, Object?>{
      'id': 'peer',
      'name': ' Atty. Reyes ',
      'email': 'reyes@example.com',
      'image': null,
      'role': 'ENP',
      'supportTag': null,
      'isVerified': true,
      'bio': 'Notary in Makati.',
      'joinedAt': '2026-03-01T02:00:00.000Z',
    })!;
    expect(p.name, 'Atty. Reyes');
    expect(p.role, 'ENP');
    expect(p.supportTag, isNull);
    expect(p.isVerified, isTrue);
    expect(p.bio, 'Notary in Makati.');
    expect(p.joinedAt, DateTime.utc(2026, 3, 1, 2));
    expect(p.hasJoinDate, isTrue);
    // The system account's epoch is a placeholder, not a date to show.
    expect(
      DmPeerProfile.fromJson(<String, Object?>{
        'id': 'quanby-legal-system',
        'name': 'Quanby Legal',
        'role': 'System',
        'joinedAt': '1970-01-01T00:00:00.000Z',
      })!.hasJoinDate,
      isFalse,
    );
  });

  group(
    'QC7-T03 — the list marks a verified person in words, and only them',
    () {
      testWidgets('verified: a "Verified" badge, also spoken with the row', (
        WidgetTester tester,
      ) async {
        final SemanticsHandle semantics = tester.ensureSemantics();
        await pumpMessages(
          tester,
          qchat: FakeQChat(
            conversations: <DmConversation>[withPeer(verified: true)],
          ),
        );
        expect(find.byType(PeerVerifiedBadge), findsOneWidget);
        // A word and an icon, so it survives greyscale (SF-07).
        expect(
          find.descendant(
            of: find.byType(PeerVerifiedBadge),
            matching: find.text(l10n.msgPeerVerified),
          ),
          findsOneWidget,
        );
        expect(
          find.descendant(
            of: find.byType(PeerVerifiedBadge),
            matching: find.byType(Icon),
          ),
          findsOneWidget,
        );
        expect(
          find.bySemanticsLabel(
            RegExp('^Atty\\. Reyes\\. ${l10n.msgPeerVerified}\\. '),
          ),
          findsOneWidget,
        );
        semantics.dispose();
      });

      testWidgets('unverified: nothing at all, never an "unverified" mark', (
        WidgetTester tester,
      ) async {
        await pumpMessages(
          tester,
          qchat: FakeQChat(
            conversations: <DmConversation>[withPeer(verified: false)],
          ),
        );
        expect(find.byType(PeerVerifiedBadge), findsNothing);
        expect(
          find.textContaining(RegExp('verified', caseSensitive: false)),
          findsNothing,
        );
      });
    },
  );

  group('QC7 — the thread heading', () {
    testWidgets('QC7-T04 — a verified person is marked under the name, with '
        'a way to their profile', (WidgetTester tester) async {
      await pumpMessages(
        tester,
        qchat: FakeQChat(
          conversations: <DmConversation>[withPeer(verified: true)],
        ),
        conversationId: 'c1',
      );
      expect(find.text('Atty. Reyes'), findsOneWidget);
      expect(find.byType(PeerVerifiedBadge), findsOneWidget);
      expect(find.byKey(const Key('qchat-thread-profile')), findsOneWidget);
    });

    testWidgets('QC7-T05 — unverified: the profile link and no badge', (
      WidgetTester tester,
    ) async {
      await pumpMessages(
        tester,
        qchat: FakeQChat(
          conversations: <DmConversation>[withPeer(verified: false)],
        ),
        conversationId: 'c1',
      );
      expect(find.byType(PeerVerifiedBadge), findsNothing);
      expect(find.byKey(const Key('qchat-thread-profile')), findsOneWidget);
    });

    testWidgets('QC7-T06 — while the thread does not know who the other person '
        'is, there is no profile link to a nobody', (
      WidgetTester tester,
    ) async {
      await pumpMessages(tester, qchat: FakeQChat(), conversationId: 'c1');
      expect(find.byKey(const Key('qchat-thread-profile')), findsNothing);
    });
  });

  group('QC7 — the profile sheet', () {
    Future<FakeQChat> openSheet(
      WidgetTester tester, {
      Map<String, DmPeerProfile> profiles = const <String, DmPeerProfile>{},
      bool fails = false,
    }) async {
      final FakeQChat qchat =
          FakeQChat(conversations: <DmConversation>[withPeer(verified: true)])
            ..profiles = profiles
            ..profileFails = fails;
      await pumpMessages(tester, qchat: qchat, conversationId: 'c1');
      await tester.tap(find.byKey(const Key('qchat-thread-profile')));
      await tester.pumpAndSettle();
      return qchat;
    }

    testWidgets('QC7-T07 — opens from the heading and shows every field', (
      WidgetTester tester,
    ) async {
      final FakeQChat qchat = await openSheet(
        tester,
        profiles: <String, DmPeerProfile>{
          'peer': DmPeerProfile(
            id: 'peer',
            name: 'Atty. Reyes',
            role: 'ENP',
            isVerified: true,
            bio: 'Notary in Makati.',
            joinedAt: DateTime.utc(2026, 3, 1, 2),
          ),
        },
      );
      expect(qchat.profilesAsked, <String>['peer']);
      final Finder sheet = find.byType(PeerProfileSheet);
      Finder inSheet(String text) =>
          find.descendant(of: sheet, matching: find.text(text));
      expect(inSheet('Atty. Reyes'), findsOneWidget);
      expect(inSheet(l10n.msgPeerVerified), findsOneWidget);
      expect(inSheet(l10n.msgRoleNotary), findsOneWidget);
      expect(inSheet(l10n.msgProfileJoined), findsOneWidget);
      expect(inSheet('Notary in Makati.'), findsOneWidget);

      await tester.tap(find.text(l10n.msgProfileClose));
      await tester.pumpAndSettle();
      expect(sheet, findsNothing);
    });

    testWidgets('QC7-T08 — a failed fetch says so and can be retried; never a '
        'blank sheet', (WidgetTester tester) async {
      final FakeQChat qchat = await openSheet(tester, fails: true);
      expect(find.text(l10n.msgProfileFailed), findsOneWidget);
      expect(find.text(l10n.shellRetryAction), findsOneWidget);

      qchat
        ..profileFails = false
        ..profiles = <String, DmPeerProfile>{'peer': notary};
      await tester.tap(find.text(l10n.shellRetryAction));
      await tester.pumpAndSettle();
      expect(find.text(l10n.msgProfileFailed), findsNothing);
      expect(find.text(l10n.msgRoleNotary), findsOneWidget);
      expect(qchat.profilesAsked, <String>['peer', 'peer']);
    });

    testWidgets('QC7-T09 — a profile the server will not show is said, not '
        'left empty', (WidgetTester tester) async {
      await openSheet(tester);
      expect(find.text(l10n.msgProfileUnavailable), findsOneWidget);
    });
  });

  test('QC7-T10 — the role in words, with the support team\'s label first', () {
    String role(String r, {String? tag}) => roleLabel(
      l10n,
      DmPeerProfile(id: 'x', name: 'x', role: r, supportTag: tag),
    );
    expect(role('ENP'), l10n.msgRoleNotary);
    expect(role('Client'), l10n.msgRoleClient);
    expect(role('Admin'), l10n.msgRoleAdmin);
    expect(role('Sales'), l10n.msgRoleSupport);
    expect(role('System'), l10n.msgRoleSystem);
    expect(role('Something new'), l10n.msgRoleOther);
    expect(role('Admin', tag: 'Tech issues'), 'Tech issues');
  });
}
