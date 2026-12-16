import 'dart:async';

import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/create/create_strings.dart';
import 'package:mobile/features/enp/presentation/create/enp_upload_for_client_api.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Opens the searchable client list (web `GET /document-review-requests/enp/clients`) as a
/// bottom sheet and returns the chosen client, or null when dismissed.
Future<EnpClientOption?> showEnpClientPicker(BuildContext context) =>
    showModalBottomSheet<EnpClientOption>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (BuildContext _) => const _ClientPickerSheet(),
    );

class _ClientPickerSheet extends ConsumerStatefulWidget {
  const _ClientPickerSheet();

  @override
  ConsumerState<_ClientPickerSheet> createState() => _ClientPickerSheetState();
}

class _ClientPickerSheetState extends ConsumerState<_ClientPickerSheet> {
  AppL10n get l10n => context.l10n;

  final TextEditingController _query = TextEditingController();
  Timer? _debounce;
  List<EnpClientOption> _rows = const <EnpClientOption>[];
  bool _loading = true;
  String? _error;
  int _seq = 0;

  @override
  void initState() {
    super.initState();
    unawaited(_load(''));
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _query.dispose();
    super.dispose();
  }

  Future<void> _load(String q) async {
    final int mine = ++_seq;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final List<EnpClientOption> rows = await ref
          .read(enpUploadForClientApiProvider)
          .clients(q);
      if (!mounted || mine != _seq) return;
      setState(() {
        _rows = rows;
        _loading = false;
      });
    } on Object catch (error) {
      if (!mounted || mine != _seq) return;
      setState(() {
        _loading = false;
        _error = enpError(error);
      });
    }
  }

  void _onChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(
      const Duration(milliseconds: 300),
      () => unawaited(_load(value)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final double height = MediaQuery.sizeOf(context).height * 0.8;
    return SizedBox(
      height: height,
      child: Padding(
        padding: EdgeInsets.only(
          left: AppSpacing.md,
          right: AppSpacing.md,
          bottom: MediaQuery.viewInsetsOf(context).bottom,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Semantics(
              header: true,
              child: Text(
                UploadForClientStrings.clientSheetTitle(l10n),
                style: theme.textTheme.titleLarge?.copyWith(
                  color: AppPalette.navy,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            TextField(
              key: const Key('enp-client-search'),
              controller: _query,
              autofocus: true,
              textInputAction: TextInputAction.search,
              onChanged: _onChanged,
              decoration: QFormField.decoration(
                context,
                hint: UploadForClientStrings.clientSearchHint(l10n),
                suffixIcon: const Icon(Icons.search),
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            Expanded(child: _body(theme)),
          ],
        ),
      ),
    );
  }

  Widget _body(ThemeData theme) {
    if (_loading && _rows.isEmpty) {
      return const QSkeletonRows(count: 5);
    }
    if (_error != null) {
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Text(
              UploadForClientStrings.clientLoadFailed(l10n),
              style: theme.textTheme.bodyMedium?.copyWith(
                color: AppSurfaces.formError,
              ),
            ),
            TextButton(
              onPressed: () => unawaited(_load(_query.text)),
              child: Text(UploadForClientStrings.retry(l10n)),
            ),
          ],
        ),
      );
    }
    if (_rows.isEmpty) {
      return Center(
        child: Text(
          _query.text.trim().isEmpty
              ? UploadForClientStrings.clientSearchPrompt(l10n)
              : UploadForClientStrings.clientNoMatch(l10n),
          textAlign: TextAlign.center,
          style: theme.textTheme.bodyMedium?.copyWith(
            color: AppSemanticColors.textSecondary,
          ),
        ),
      );
    }
    return ListView.separated(
      itemCount: _rows.length,
      separatorBuilder: (BuildContext _, int _) =>
          Divider(height: 1, color: theme.colorScheme.outlineVariant),
      itemBuilder: (BuildContext context, int i) {
        final EnpClientOption c = _rows[i];
        return ListTile(
          key: Key('enp-client-${c.id}'),
          minTileHeight: AppSizing.minTouchTarget,
          contentPadding: EdgeInsets.zero,
          leading: CircleAvatar(
            backgroundColor: AppPalette.lightBlue,
            foregroundColor: AppPalette.royalBlue,
            child: Text(c.name.isEmpty ? '?' : c.name[0].toUpperCase()),
          ),
          title: Text(c.name, maxLines: 1, overflow: TextOverflow.ellipsis),
          subtitle: c.email.isEmpty
              ? null
              : Text(c.email, maxLines: 1, overflow: TextOverflow.ellipsis),
          onTap: () => Navigator.of(context).pop(c),
        );
      },
    );
  }
}
