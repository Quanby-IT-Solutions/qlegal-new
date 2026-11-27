import 'package:fake_async/fake_async.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/session/data/meeting_extension_client.dart';
import 'package:mobile/features/session/presentation/meeting_extension_watch.dart';

/// FLOW-4 (PAL-191): what the room keeps about the extension. It asks the server only
/// near the end of a block and while a block is owed, asks the notary once per block,
/// and holds every write until the last one has answered.
void main() {
  const MeetingExtension owed = MeetingExtension(
    owed: true,
    amountPhp: 50,
    channel: ExtensionChannel.choose,
  );
  const MeetingExtension clear = MeetingExtension(
    owed: false,
    amountPhp: 50,
    channel: ExtensionChannel.choose,
  );

  test('FLOW4-W01 no reads while plenty of time is left', () {
    fakeAsync((FakeAsync async) {
      final _Client client = _Client(clear);
      final MeetingExtensionWatch watch = MeetingExtensionWatch(
        client: client,
        appointmentId: 'a1',
      );
      watch.onTick(const Duration(minutes: 20));
      async.elapse(const Duration(seconds: 30));
      expect(client.reads, 0);
      watch.dispose();
    });
  });

  test(
    'FLOW4-W02 reads every 10 s in the last minute and while owed, then stops',
    () {
      fakeAsync((FakeAsync async) {
        final _Client client = _Client(clear);
        final MeetingExtensionWatch watch = MeetingExtensionWatch(
          client: client,
          appointmentId: 'a1',
        );
        watch.onTick(const Duration(seconds: 50));
        async.flushMicrotasks();
        expect(client.reads, 1, reason: 'once at once');
        async.elapse(const Duration(seconds: 20));
        expect(client.reads, 3);

        // The notary asked: a block is owed, and it stays watched past zero.
        client.answer = owed;
        watch.onTick(Duration.zero);
        async.elapse(const Duration(seconds: 10));
        expect(watch.current?.owed, isTrue);

        // Paid: a new block, 30 minutes left. Reads stop.
        client.answer = clear;
        async.elapse(const Duration(seconds: 10));
        watch.onTick(const Duration(minutes: 30));
        final int settled = client.reads;
        async.elapse(const Duration(seconds: 60));
        expect(client.reads, settled);
        watch.dispose();
      });
    },
  );

  test('FLOW4-W03 the notary is asked once per block, at zero', () async {
    final MeetingExtensionWatch watch = MeetingExtensionWatch(
      client: _Client(clear),
      appointmentId: 'a1',
    );
    await watch.refresh();
    final DateTime first = DateTime.utc(2026, 10, 29, 6);
    final DateTime second = first.add(const Duration(minutes: 30));
    expect(watch.takeNotaryPrompt(first, const Duration(seconds: 3)), isFalse);
    expect(watch.takeNotaryPrompt(first, Duration.zero), isTrue);
    expect(watch.takeNotaryPrompt(first, Duration.zero), isFalse);
    expect(watch.takeNotaryPrompt(second, Duration.zero), isTrue);
    expect(watch.takeNotaryPrompt(null, Duration.zero), isFalse);
    watch.dispose();
  });

  test('FLOW4-W03b no prompt on rejoin while a block is already owed', () async {
    final _Client client = _Client(owed);
    final MeetingExtensionWatch watch = MeetingExtensionWatch(
      client: client,
      appointmentId: 'a1',
    );
    final DateTime block = DateTime.utc(2026, 10, 31, 5);

    // Rejoined past zero, and the first read has not come back yet.
    expect(
      watch.takeNotaryPrompt(block, Duration.zero),
      isFalse,
      reason: 'the room does not know yet whether a block is owed',
    );

    await watch.refresh();
    expect(
      watch.takeNotaryPrompt(block, Duration.zero),
      isFalse,
      reason: 'the notary already asked; a receipt may be waiting',
    );

    // Rejected and then settled some other way: this block has been decided.
    client.answer = clear;
    await watch.refresh();
    expect(watch.takeNotaryPrompt(block, Duration.zero), isFalse);
    watch.dispose();
  });

  test('FLOW4-W03c rejoined past zero with nothing owed: asked once', () async {
    final MeetingExtensionWatch watch = MeetingExtensionWatch(
      client: _Client(clear),
      appointmentId: 'a1',
    );
    final DateTime block = DateTime.utc(2026, 10, 31, 5);
    expect(watch.takeNotaryPrompt(block, Duration.zero), isFalse);
    await watch.refresh();
    expect(watch.takeNotaryPrompt(block, Duration.zero), isTrue);
    expect(watch.takeNotaryPrompt(block, Duration.zero), isFalse);
    watch.dispose();
  });

  test('FLOW4-W04 a write holds the card busy and reads the answer', () async {
    final _Client client = _Client(owed);
    final MeetingExtensionWatch watch = MeetingExtensionWatch(
      client: client,
      appointmentId: 'a1',
    );
    final List<bool> busy = <bool>[];
    watch.addListener(() => busy.add(watch.busy));

    final MeetingExtension cash = MeetingExtension(
      owed: true,
      amountPhp: 50,
      channel: ExtensionChannel.cash,
    );
    client.answer = cash;
    await watch.run((MeetingExtensionClient c) => c.payCash('a1'));
    expect(watch.current?.channel, ExtensionChannel.cash);
    expect(busy.first, isTrue);
    expect(busy.last, isFalse);

    // A second write while one is running is refused, not queued.
    final Future<void> slow = watch.run((MeetingExtensionClient c) async {
      await Future<void>.delayed(const Duration(milliseconds: 10));
      return c.payCash('a1');
    });
    await watch.run((MeetingExtensionClient c) => c.startDirect('a1'));
    await slow;
    expect(client.writes, <String>['cash', 'cash']);
    watch.dispose();
  });

  test(
    'FLOW4-W05 a failed write is handed back and the card is free again',
    () async {
      final _Client client = _Client(owed)..failWrites = true;
      final MeetingExtensionWatch watch = MeetingExtensionWatch(
        client: client,
        appointmentId: 'a1',
      );
      await expectLater(
        watch.run((MeetingExtensionClient c) => c.startDirect('a1')),
        throwsA(isA<StateError>()),
      );
      expect(watch.busy, isFalse);
      watch.dispose();
    },
  );
}

class _Client implements MeetingExtensionClient {
  _Client(this.answer);

  MeetingExtension answer;
  int reads = 0;
  bool failWrites = false;
  final List<String> writes = <String>[];

  Future<MeetingExtension> _write(String what) async {
    if (failWrites) throw StateError('refused');
    writes.add(what);
    return answer;
  }

  @override
  Future<MeetingExtension> status(String appointmentId) async {
    reads++;
    return answer;
  }

  @override
  Future<MeetingExtension> startOnline(String appointmentId) =>
      _write('online');

  @override
  Future<MeetingExtension> payCash(String appointmentId) => _write('cash');

  @override
  Future<MeetingExtension> startDirect(String appointmentId) =>
      _write('direct');

  @override
  Future<MeetingExtension> submitProof(
    String appointmentId, {
    required String proofFileObjectId,
    required String referenceNo,
  }) => _write('proof');

  @override
  Future<void> requestBlock(String appointmentId) => _write('block');

  @override
  Future<void> confirmCashReceived(String appointmentId) =>
      _write('cash-received');

  @override
  Future<MeetingExtension> confirmDirect(String appointmentId) =>
      _write('confirm');

  @override
  Future<MeetingExtension> rejectDirect(String appointmentId, String reason) =>
      _write('reject');
}
