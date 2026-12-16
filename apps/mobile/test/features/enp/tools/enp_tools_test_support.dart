import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/presentation/tools/enp_tools_client.dart';

/// A scripted [EnpToolsClient]: answers from fields, records every write.
class FakeEnpTools extends EnpToolsClient {
  FakeEnpTools() : super(Dio());

  List<EnpRecording> recs = <EnpRecording>[];
  List<EnpRecordingExtension> exts = <EnpRecordingExtension>[];
  List<EnpBillingAccount> accounts = <EnpBillingAccount>[];
  EnpBillingAccountDetail? detail;
  EnpQreditBalance balance = const EnpQreditBalance(
    available: 0,
    pendingApproval: 0,
    debt: 0,
  );
  EnpClientInviteLink link = const EnpClientInviteLink(
    inviteUrl: '',
    displayName: '',
  );
  Object? failWith;

  final List<String> calls = <String>[];

  void _maybeFail() {
    if (failWith != null) throw failWith!;
  }

  @override
  Future<List<EnpRecording>> recordings() async {
    _maybeFail();
    return recs;
  }

  @override
  Future<List<EnpRecordingExtension>> recordingExtensions() async => exts;

  @override
  Future<String> recordingUrl(String fileObjectId) async {
    calls.add('url:$fileObjectId');
    return 'https://files.example/$fileObjectId';
  }

  @override
  Future<void> deleteRecording(
    String appointmentId,
    String fileObjectId,
  ) async {
    calls.add('delete:$appointmentId:$fileObjectId');
    recs = recs
        .where((EnpRecording r) => r.fileObjectId != fileObjectId)
        .toList();
  }

  @override
  Future<EnpRecordingExtension> createExtension(
    String appointmentId,
    String fileObjectId,
  ) async {
    calls.add('extend:$appointmentId:$fileObjectId');
    return const EnpRecordingExtension(
      paymentIntentId: 'pi-1',
      appointmentId: 'a1',
      fileObjectId: 'f1',
      appointmentTitle: 'Deed of Sale',
      amountPhp: 50,
      proofStatus: 'awaiting_proof',
    );
  }

  @override
  Future<EnpRecordingExtension> cancelExtension(String paymentIntentId) async {
    calls.add('cancel-ext:$paymentIntentId');
    return createExtension('a1', 'f1');
  }

  @override
  Future<EnpBillingMode> billingMode() async =>
      const EnpBillingMode(useFirmApi: false, readOnly: false);

  @override
  Future<List<EnpBillingAccount>> billingAccounts({bool firm = false}) async {
    _maybeFail();
    return accounts;
  }

  @override
  Future<EnpBillingAccountDetail> billingAccount(
    String accountId, {
    bool firm = false,
  }) async {
    _maybeFail();
    return detail!;
  }

  @override
  Future<void> grantBillingAccount({
    required String companyName,
    String? notes,
    bool firm = false,
  }) async {
    calls.add('grant:$companyName:${notes ?? ''}');
  }

  @override
  Future<void> setBillingRetainer({
    required String accountId,
    required int monthlyAmountPhp,
    required String coverage,
    required String startsOn,
    bool firm = false,
  }) async {
    calls.add('retainer:$accountId:$monthlyAmountPhp:$coverage');
  }

  @override
  Future<void> updateRetainerCoverage(
    String accountId,
    String coverage, {
    bool firm = false,
  }) async {
    calls.add('coverage:$accountId:$coverage');
  }

  @override
  Future<void> endRetainer(String accountId, {bool firm = false}) async {
    calls.add('end:$accountId');
  }

  @override
  Future<EnpQreditBalance> qreditBalance() async {
    _maybeFail();
    return balance;
  }

  @override
  Future<EnpVoucherResult> redeemVoucher(String code) async {
    calls.add('redeem:$code');
    if (code == 'BADBAD') {
      throw DioException(
        requestOptions: RequestOptions(path: '/vouchers/redeem'),
        response: Response<Object?>(
          requestOptions: RequestOptions(path: '/vouchers/redeem'),
          statusCode: 400,
          data: <String, Object?>{'message': 'Voucher not found'},
        ),
      );
    }
    return const EnpVoucherResult(
      qredits: 10,
      availableTokens: 15,
      debtRepaid: 0,
    );
  }

  @override
  Future<EnpClientInviteLink> clientJoinLink() async {
    _maybeFail();
    return link;
  }
}

EnpRecording rec({
  required String id,
  required String appointmentId,
  required String title,
  required DateTime linkedAt,
  DateTime? accessUntil,
  int run = 1,
}) => EnpRecording(
  id: id,
  appointmentId: appointmentId,
  appointmentTitle: title,
  fileObjectId: 'file-$id',
  fileName: '$id.mp4',
  linkedAt: linkedAt,
  accessUntil: accessUntil,
  sessionRun: run,
);

Future<void> pumpTools(
  WidgetTester tester, {
  required FakeEnpTools tools,
  required Widget screen,
  Size size = const Size(390, 1600),
}) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [enpToolsClientProvider.overrideWithValue(tools)],
      child: MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: screen,
      ),
    ),
  );
  await tester.pumpAndSettle();
}
