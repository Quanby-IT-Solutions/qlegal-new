import 'dart:async';
import 'dart:io';

import 'package:clock/clock.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:path_provider/path_provider.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/data/session_meeting_actions.dart';
import 'package:mobile/features/session/presentation/widgets/session_extension_card.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// One block of the More panel: a heading, what it loaded, and its own errors.
///
/// Each block reads the server itself, so a failure in one never takes the room or the
/// other blocks with it.
class SessionSection extends StatefulWidget {
  const SessionSection({
    super.key,
    required this.builder,
    this.title,
    this.load,
    this.poll,
  });

  final String? title;
  final Future<Object?> Function()? load;

  /// Re-reads on this interval while drawn.
  final Duration? poll;

  /// [run] performs a write, then re-reads; its refusal is shown under the block.
  final List<Widget> Function(
    BuildContext context,
    Object? data,
    Future<void> Function(Future<void> Function() write)? run,
  )
  builder;

  @override
  State<SessionSection> createState() => _SessionSectionState();
}

class _SessionSectionState extends State<SessionSection> {
  Object? _data;
  bool _busy = false;
  String? _error;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    unawaited(_read());
    if (widget.poll case final Duration every) {
      _timer = Timer.periodic(every, (_) => unawaited(_read()));
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _read() async {
    final Future<Object?> Function()? load = widget.load;
    if (load == null) return;
    try {
      final Object? data = await load();
      if (mounted) setState(() => _data = data);
    } on Object catch (error) {
      // A poll that fails keeps what it had; the first read says why it is empty.
      if (mounted && _data == null && widget.poll == null) {
        setState(() => _error = sessionActionError(error));
      }
    }
  }

  Future<void> _run(Future<void> Function() write) async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await write();
      await _read();
    } on Object catch (error) {
      if (mounted) setState(() => _error = sessionActionError(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final List<Widget> children = widget.builder(
      context,
      _data,
      _busy ? null : _run,
    );
    if (children.isEmpty && _error == null) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: AppSizing.minNeighbourSpacing,
        children: <Widget>[
          if (widget.title case final String title)
            Semantics(
              header: true,
              child: Text(title, style: theme.textTheme.titleSmall),
            ),
          ...children,
          if (_error case final String error)
            Semantics(
              liveRegion: true,
              child: Text(
                error,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.error,
                ),
              ),
            ),
        ],
      ),
    );
  }
}

String _key(String prefix) => '$prefix-${clock.now().microsecondsSinceEpoch}';

/// Web's "Session time" controls, and the notice that a request is waiting.
///
/// With [isNotice] it draws only what needs answering or waiting for.
class SessionExtensionSection extends StatelessWidget {
  const SessionExtensionSection({
    super.key,
    required this.actions,
    required this.appointmentId,
    required this.isHost,
    this.onAskClient,
    this.isNotice = false,
  });

  final SessionMeetingActions actions;
  final String appointmentId;
  final bool isHost;

  /// The notary's "extend, client pays".
  final Future<void> Function()? onAskClient;
  final bool isNotice;

  @override
  Widget build(BuildContext context) => SessionSection(
    title: isNotice ? null : 'Session time',
    load: () => actions.extensionChoice(appointmentId),
    poll: const Duration(seconds: 5),
    builder: (BuildContext context, Object? data, run) {
      final Map<String, Object?> choice = data is Map<String, Object?>
          ? data
          : const <String, Object?>{};
      final Object? fee = choice['clientFeePhp'];
      final int minutes = (choice['blockMinutes'] as num?)?.toInt() ?? 30;
      final String price = fee is num && fee > 0 ? '₱$fee' : 'no client fee';
      final Object? status = choice['requestStatus'];
      return <Widget>[
        if (isHost && choice['canDecide'] == true) ...<Widget>[
          Text(
            'Client requested more time. They asked for $minutes min; no time '
            'has been added yet.',
            style: Theme.of(context).textTheme.bodyMedium,
          ),
          QButton.primary(
            key: const Key('session-extension-approve'),
            label: 'Approve extension ($price)',
            onPressed: run == null
                ? null
                : () => run(() => actions.approveExtension(appointmentId)),
            disabledReason: 'Working…',
          ),
          QButton.secondary(
            key: const Key('session-extension-reject'),
            label: 'Reject extension',
            onPressed: run == null
                ? null
                : () => run(() => actions.rejectExtension(appointmentId)),
            disabledReason: 'Working…',
          ),
        ],
        if (!isHost && status == 'pending')
          const Text('Waiting for the notary. No time has been added.'),
        if (!isHost && status == 'rejected')
          const Text('The notary rejected the extension. No time was added.'),
        if (!isNotice && !isHost && choice['canRequest'] == true)
          QButton.secondary(
            key: const Key('session-extension-request'),
            label: 'Request $minutes min ($price)',
            onPressed: run == null
                ? null
                : () => run(
                    () => actions.requestExtension(
                      appointmentId,
                      _key('ext-request'),
                    ),
                  ),
            disabledReason: 'Requesting…',
          ),
        if (!isNotice && isHost) ...<Widget>[
          if (onAskClient != null)
            QButton.secondary(
              key: const Key('session-extension-client-pays'),
              label: 'Extend $minutes min ($price)',
              onPressed: run == null ? null : () => run(onAskClient!),
              disabledReason: 'Working…',
            ),
          QButton.secondary(
            key: const Key('session-extension-cover'),
            label: 'Extend $minutes min (ENP covers fee)',
            onPressed: run == null
                ? null
                : () async {
                    final String? reason = await showDialog<String>(
                      context: context,
                      builder: (_) => const CoverExtensionDialog(),
                    );
                    if (reason == null) return;
                    await run(
                      () => actions.coverByEnp(
                        appointmentId,
                        reason: reason,
                        idempotencyKey: _key('enp-cover'),
                      ),
                    );
                  },
            disabledReason: 'Working…',
          ),
        ],
      ];
    },
  );
}

/// Web's Payment tab for the client's session fees. Extension fees have their own card.
class SessionPaymentSection extends StatelessWidget {
  const SessionPaymentSection({
    super.key,
    required this.actions,
    required this.appointmentId,
    this.isConsultation = false,
  });

  final SessionMeetingActions actions;
  final String appointmentId;
  final bool isConsultation;

  @override
  Widget build(BuildContext context) => SessionSection(
    title: 'Payment & receipt',
    load: () => actions.payment(appointmentId),
    poll: const Duration(seconds: 8),
    builder: (BuildContext context, Object? data, run) {
      if (data is! Map<String, Object?>) {
        return const <Widget>[Text('Loading payment status…')];
      }
      if (data['required'] != true) {
        return const <Widget>[
          Text(
            'No document fees are set for this session. You can end the meeting '
            'without payment.',
          ),
        ];
      }
      final Object? breakdown = data['breakdown'];
      final String? qr = data['qrCode'] is String
          ? data['qrCode']! as String
          : null;
      final String? checkout = data['checkoutUrl'] is String
          ? data['checkoutUrl']! as String
          : null;
      final bool paid = data['paid'] == true;
      Widget line(String label, Object? amount) => Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: <Widget>[Text(label), Text('₱${amount ?? 0}')],
      );
      return <Widget>[
        if (breakdown is Map) ...<Widget>[
          line(
            isConsultation ? 'ENP Consultation Fee' : 'ENP notarial act fee',
            breakdown['notarialFeePhp'],
          ),
          line('Platform fee', breakdown['qreditsFeePhp']),
          line('Processing fee', breakdown['processingFeePhp']),
          line('VAT (12%)', breakdown['vatPhp']),
          line('Total', breakdown['totalPhp']),
        ],
        if (paid)
          const Text('Payment complete')
        else ...<Widget>[
          line('Amount due', data['amountDuePhp']),
          QButton.primary(
            key: const Key('session-pay'),
            label: 'Pay session fees',
            onPressed: run == null
                ? null
                : () => run(() async {
                    final Map<String, Object?> made = await actions
                        .startPayment(appointmentId);
                    final Object? url = made['checkoutUrl'];
                    final Uri? link = url is String ? Uri.tryParse(url) : null;
                    if (link != null) {
                      await launchUrl(
                        link,
                        mode: LaunchMode.externalApplication,
                      );
                    }
                  }),
            disabledReason: 'Working…',
          ),
          if (qr != null && qr.isNotEmpty) SessionQr(data: qr),
          if (checkout != null)
            const Text('Finish paying in the page that opened.'),
        ],
      ];
    },
  );
}

/// A QR on a white card, so a scanner reads it in either theme.
class SessionQr extends StatelessWidget {
  const SessionQr({super.key, required this.data});

  final String data;

  static const double _size = 200;

  @override
  Widget build(BuildContext context) => Center(
    child: ColoredBox(
      color: AppPalette.white,
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.xs),
        child: SizedBox.square(
          dimension: _size,
          child: QrImageView(data: data, semanticsLabel: 'QR code'),
        ),
      ),
    ),
  );
}

/// Web's Recordings panel: each saved part, to download, and for the notary to delete.
class SessionRecordingsSection extends StatelessWidget {
  const SessionRecordingsSection({
    super.key,
    required this.actions,
    required this.appointmentId,
    required this.isHost,
    required this.readBytes,
  });

  final SessionMeetingActions actions;
  final String appointmentId;
  final bool isHost;
  final Future<List<int>> Function(String fileObjectId) readBytes;

  Future<void> _download(String fileObjectId, String name) async {
    final List<int> bytes = await readBytes(fileObjectId);
    final Directory dir = await getTemporaryDirectory();
    final File file = File(
      '${dir.path}/${name.replaceAll(RegExp(r'[\\/:*?"<>|]'), '_')}',
    );
    await file.writeAsBytes(bytes, flush: true);
    await SharePlus.instance.share(
      ShareParams(files: <XFile>[XFile(file.path)]),
    );
  }

  @override
  Widget build(BuildContext context) => SessionSection(
    title: 'Recordings',
    load: () => actions.recordings(appointmentId),
    builder: (BuildContext context, Object? data, run) {
      if (data is! List<Map<String, Object?>>) {
        return const <Widget>[Text('Loading recordings…')];
      }
      if (data.isEmpty) {
        return const <Widget>[
          Text('No recordings yet. Recordings appear here as they\'re saved.'),
        ];
      }
      return <Widget>[
        for (final (int i, Map<String, Object?> row) in data.indexed)
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(row['fileName'] as String? ?? 'Recording ${i + 1}'),
            subtitle: data.length > 1
                ? Text('Part ${i + 1} of ${data.length}')
                : null,
            trailing: Row(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                IconButton(
                  tooltip: 'Download',
                  icon: const Icon(Icons.download),
                  onPressed: run == null
                      ? null
                      : () => run(
                          () => _download(
                            row['fileObjectId']! as String,
                            row['fileName'] as String? ?? 'recording.mp4',
                          ),
                        ),
                ),
                if (isHost)
                  IconButton(
                    tooltip: 'Delete',
                    icon: const Icon(Icons.delete_outline),
                    onPressed: run == null
                        ? null
                        : () async {
                            final bool yes = await QConfirmationDialog.show(
                              context,
                              title: 'Delete this recording?',
                              consequence:
                                  'This removes this recording for everyone. '
                                  'This can\'t be undone.',
                              confirmLabel: 'Delete recording',
                              cancelLabel: 'Keep it',
                            );
                            if (!yes) return;
                            await run(
                              () => actions.deleteRecording(
                                appointmentId,
                                row['fileObjectId']! as String,
                              ),
                            );
                          },
                  ),
              ],
            ),
          ),
      ];
    },
  );
}

/// The notary's "Complete notarization", then the signing link for the principals.
class SessionBookSection extends StatelessWidget {
  const SessionBookSection({
    super.key,
    required this.load,
    required this.statement,
    required this.start,
    required this.signLink,
  });

  /// `status`, `canStart`, `signed` and `assigned`.
  final Future<({String phase, bool canStart, int signed, int assigned})>
  Function()
  load;

  /// The wording the notary confirms, or null when there is nothing to attest.
  final Future<String?> Function() statement;

  /// Records the notary's statement, then opens the book.
  final Future<void> Function() start;
  final String signLink;

  @override
  Widget build(BuildContext context) => SessionSection(
    title: 'Signing',
    load: load,
    poll: const Duration(seconds: 8),
    builder: (BuildContext context, Object? data, run) {
      if (data is! ({String phase, bool canStart, int signed, int assigned})) {
        return const <Widget>[];
      }
      if (data.phase == 'completed') {
        return const <Widget>[
          Text('ENB signing complete. You may end the session.'),
        ];
      }
      if (data.phase == 'notStarted') {
        return <Widget>[
          QButton.primary(
            key: const Key('session-complete-notarization'),
            label: 'Complete notarization',
            onPressed: run == null || !data.canStart
                ? null
                : () => run(() async {
                    final String? text = await statement();
                    if (text == null || !context.mounted) return;
                    final bool? yes = await showDialog<bool>(
                      context: context,
                      builder: (BuildContext dialog) => AlertDialog(
                        scrollable: true,
                        title: const Text('Complete notarization?'),
                        content: Text(text),
                        actions: <Widget>[
                          TextButton(
                            onPressed: () => Navigator.of(dialog).pop(false),
                            child: const Text('Not yet'),
                          ),
                          FilledButton(
                            key: const Key('session-attest-confirm'),
                            onPressed: () => Navigator.of(dialog).pop(true),
                            child: const Text('I confirm'),
                          ),
                        ],
                      ),
                    );
                    if (yes == true) await start();
                  }),
            disabledReason: data.canStart
                ? 'Working…'
                : 'At least one principal must finish signing first.',
          ),
        ];
      }
      return <Widget>[
        Text('ENB signing (${data.signed}/${data.assigned})'),
        Text(
          'Share this with principals: no need to open email.',
          style: Theme.of(context).textTheme.bodySmall,
        ),
        SessionQr(data: signLink),
        QButton.secondary(
          label: 'Copy signing link',
          onPressed: () async =>
              Clipboard.setData(ClipboardData(text: signLink)),
        ),
      ];
    },
  );
}
