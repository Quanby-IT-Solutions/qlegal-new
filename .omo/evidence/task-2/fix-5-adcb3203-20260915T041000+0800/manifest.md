# Task 2 fix round 5 immutable evidence pack

- Commit: `adcb3203a3096818767c77c38b755847c83aa209`
- Captured: `2026-09-15T04:09:01+0800`
- Screen-pack invocation: `NOTARIO_SCREEN_PACK_DIR=/Users/sean/PROJECTS/qlegal-new/.omo/evidence/task-2/fix-5-adcb3203-20260915T041000+0800/current-run flutter test test/design/notario_reference_screen_pack_test.dart`
- Scaled frame-09 invocation: `flutter test test/features/onboarding/id_review_screen_test.dart --plain-name 'frame 09 records exact 100 / 200 / 310% renders'`
- Contract: the main pack contains 65 distinct 780x1688 RGBA PNGs. The scaled-frame09 directory adds exact 780x1688 100%, 200%, and 310% inspection renders.
- Direct inspection: frame 09 at pack 100%, test 100%, 200%, and 310%. At 100% the complete title/large preview/equal actions group is balanced with no measured gap over 96dp. At 200% the complete group remains framed. At 310%, the oversized content has intentional scroll continuation; the separate hit-test regression proves both actions are reachable and invoke their callbacks.
- Supersedes: `.omo/evidence/task-2/fix-5-3a94c819-20260915T040500+0800`, all fix-round-4 packs, and earlier Task 2 visual packs. They remain historical only.

| Filename | Dimensions | SHA256 |
|---|---:|---|
| 01-onboarding-welcome-final.png | 780x1688 | 90b5dc27d4cf8c9ad1e66be3823c0e7f647d0d39bad3509e1605e488d88711d7 |
| 02-onboarding-how-it-works-final.png | 780x1688 | bc132186fb8028441bbdbf387e7fea4fa3bbbeee7a3c6c479aa243a063b73058 |
| 03-onboarding-choose-option-final.png | 780x1688 | 0abb9049a8dd699a2a55b4a36d7f1323bdf311dcd3883b0a6de3b04603f34f8e |
| 04-onboarding-your-name-final.png | 780x1688 | ec819c12c3f316cd66b328916c57405c02640a87f6f15365ed94f90d63eb2947 |
| 05-onboarding-your-email-final.png | 780x1688 | 54e24e0eab76bb0a4881945d11e4ecea3c1b238b9094034f818940bbc6c8b934 |
| 06-onboarding-verify-email-final.png | 780x1688 | 80843ad45be43d6eae32a720387a8932e47170198e608b402d1ed4e35ca2754e |
| 07-onboarding-identity-intro-final.png | 780x1688 | 53b4694c03b25b9b2cd08d0a5cf1ed71ad90ac1073645aafd316dc3e4148b416 |
| 08-onboarding-id-capture-final.png | 780x1688 | 94d20e38fdc1893df35359e40a34082d6ed657cc4d9b03d44dee4807791e511e |
| 09-onboarding-id-review-final.png | 780x1688 | f26bada09b84a1c306f5a167cf735b45fa622dbbb19dc9043acbb578360a71f0 |
| 10-onboarding-liveness-final.png | 780x1688 | f8381fbd1072657055cce8a0eb38603d492234a992987f2407a58d4323592739 |
| 11-onboarding-success-final.png | 780x1688 | 9f91f3f55c496c404d1cfbbc8c0d6871574f2d3e95ad2ad8dbf06c25dbae44c8 |
| 12-onboarding-pending-review-final.png | 780x1688 | 9aef2963b3f0a8cd0bcb301afca53c4181f255219e88a9fd921c8ea3545dcdc5 |
| 13-auth-sign-in-final.png | 780x1688 | 9aaba91d608683977a0f76d91946ab1c877f3562b40a7dde6726ade5d589e959 |
| 14-auth-login-code-final.png | 780x1688 | 33756a842a3ac186520d0e331bcc735014ced1d204076a005a85e23d6fbd1429 |
| 15-auth-mfa-verification-final.png | 780x1688 | 841181c22fa0e8a09f6b785e70d47c139b63e56a875fda71a0df322e94a41c4a |
| 16-auth-account-recovery-final.png | 780x1688 | ebf3cd700e9d3804f36a6d724c4f685cff0bdd86b8c2b74831694bdb4bbb11fa |
| 17-auth-recovery-email-final.png | 780x1688 | ca584d9bf2b5593cd7e8086a179d9ca6563f85536c495c526fce224e2601748d |
| 18-main-home-dashboard-final.png | 780x1688 | 33a9c922b72470c15f87d9f2e8a03882e852ccb104e9e5358a8f80e8abc653fb |
| 19-main-home-empty-final.png | 780x1688 | 1df05493e1a705485592e7809bedf5b773923ea5d39a79151ebc1390b8a5ed5f |
| 20-documents-list-final.png | 780x1688 | 23d24e3b3416c0f545f8056989528f59b746e612c2adeb7ee09ace56cf979912 |
| 21-documents-list-offline-final.png | 780x1688 | afc911e3169bcf718402729d6b5215357c231eece5df8e4987c1d334a52963ce |
| 22-documents-preview-final.png | 780x1688 | b8452068bfa81c3f775b2ffb6296396b553575e9c364ab7beec98d2b2267df38 |
| 23-notifications-centre-final.png | 780x1688 | 74a165ece6d84d54576b2d4c6da316b11e5fbf8d0c6c85744c95145825e3e6a8 |
| 24-help-centre-final.png | 780x1688 | 53a521c6c603391dcbb8ad3aa7a0035ee91d030df1c3cb93cd53cb4f19d07a83 |
| 25-help-topic-final.png | 780x1688 | 32b7eff3a276a454c3daa0019c97e0cfad577745b3ff2f9c7d90aa4a932e2dfb |
| 26-help-support-chat-final.png | 780x1688 | 2b3df5cd3e8b6c8cb931f0e561312fb8a131453dfe58bd08a08d6ba039e8ebe2 |
| 27-help-support-ticket-final.png | 780x1688 | dc67bb329e19584eb8515153c8b4e124c0759f4ff59ef95f4fbdb80999136ee2 |
| 28-request-document-step-final.png | 780x1688 | 07579678f9cb309d151ca71e78fae5c1d74480a3ae6fb4ddc1872ae510c3f63a |
| 29-request-add-document-final.png | 780x1688 | c42b31c34f67576ee549548029041cbc7df10870759bbaa894e0ed5da2040f36 |
| 30-request-capture-pages-final.png | 780x1688 | 82c861ee4491bc343d6d7444e5bd0143285cc3db11362183942ee959ed101943 |
| 31-request-notarial-act-step-final.png | 780x1688 | 813d1400038a6fada296d10fdcd85d160c8b6cc9e582048584093d62b7f660de |
| 32-request-session-mode-step-final.png | 780x1688 | bdbc5fa427fa71683b88a6e6ac025fb28c80a8bb2fab1c8a22ec7d06af2e66b6 |
| 33-request-review-step-final.png | 780x1688 | 474527150c1fef5eaf0a991e34217b4d60f95f5bca1f8ccfeaa7ebb614dddb95 |
| 34-request-sent-final.png | 780x1688 | d8853ff4347b8c5be538b39dccd9a354419fb33716b28531bfb5044881263caa |
| 35-request-notary-quote-final.png | 780x1688 | 8cd5e5fc873bb7abe7613e8d1abfe0d7428fec9570e4b1c23375a7b8e9e3bded |
| 36-payment-handoff-final.png | 780x1688 | 9e3d4cb79b3a8620ecb9cc7adcd83a670c133c2dbf8305460595fdd7755c0d3b |
| 37-payment-success-final.png | 780x1688 | 0617604ff98625f3582202326ef0b4e52e3849d032f18d6a08f341b49a3eb508 |
| 38-booking-link-ready-final.png | 780x1688 | be037ab9f58d2812b7f13707edc71a1f19170d503cb300eb58e61f77f42e552b |
| 39-booking-link-expired-final.png | 780x1688 | 8bfcdfa600dec9d71143ab1bfccf1f3decc783adbc9401f14624aedb32775306 |
| 40-booking-link-unavailable-final.png | 780x1688 | 3a48df6b11809e1bc2608c3c261835cb16d08d451d7dcb39e2fcd7b83ee8742f |
| 41-signing-invitation-ready-final.png | 780x1688 | 608f034ff6054e1823ddfcbe36f400baf07da550cf243ce1a7e1f21d5dea5275 |
| 42-signing-invitation-mismatch-final.png | 780x1688 | ea8ed66efdfd6c632b34ace1f3dd1194229f1d7967672dcd3b223818f694aa44 |
| 43-signing-holding-final.png | 780x1688 | d434454d39344cc77fdbb1de5f373f5693942f548ea718a0a62dfb2182812026 |
| 44-session-lobby-final.png | 780x1688 | 02a33c6ba2ea4ad280e46c0483b8673163c1accc1d41f909bb590ef6c4dcb129 |
| 45-session-live-final.png | 780x1688 | 7163bb16475ed3d125a1c9cf1c9397f7d72bec730849b12367458d434ecffd3b |
| 46-session-review-and-sign-final.png | 780x1688 | 3131a6514857a53998c37b35745edbee963d15af6c5a086bff510281523cad28 |
| 47-session-ended-final.png | 780x1688 | c0b39dc0c0f0820f5b2c781986640d42a2c27c458f10fd27c89060487b572595 |
| 48-delivery-completed-final.png | 780x1688 | 5e7d5b855e96c7437dd2129f5c72c5e5443c199d6da911164b22a502bb088bf8 |
| 49-delivery-notarized-document-final.png | 780x1688 | 5a48ccb9536df5e958e569c62c5f87e2dcf3e6e977e81973ad5f19b8a7ee77fb |
| 50-settings-main-final.png | 780x1688 | 9619735b50289ba069a5debd01d3ebcec8477b0c13f906a4459643dc5fcf8179 |
| 51-settings-appearance-final.png | 780x1688 | fdfbec213ebda83ae6b03c1d16cf1ae182231cb0984a6e128b181618a248ae0f |
| 52-settings-language-final.png | 780x1688 | 9063da5eaf48901876dbd2c4a06b16e829fafa1cf217a0fe9ba49b3c1a362184 |
| 53-settings-notifications-final.png | 780x1688 | 54101e3b5650a06d577bb852d79e2a74314ae8702264d6044cda52f2ca100903 |
| 54-settings-privacy-final.png | 780x1688 | f27fb345c872b8a746268be0bf16fe72b0bfc1d41184232e2fafb1d4fc4773f5 |
| 55-state-camera-permission-denied-final.png | 780x1688 | 52fcf961eb16e68b1132638e675fc6eb5248841cd2dfb1aa77bd355ad1a5ad65 |
| 56-state-id-capture-rejected-final.png | 780x1688 | 0e53fc9d9235a3c4ba8e32788ca043a8d58bc99840535f81aa341479a44f0054 |
| 57-state-loading-final.png | 780x1688 | f85ec601f9cd966984a707cdda5c415ac87eb2af85d50b569ecfa1088f46c1d6 |
| 58-state-error-final.png | 780x1688 | b77cd4e1df34979d2cdbf66717b80fa554e91e717c3b1749ecc20626571567d0 |
| 59-state-connection-required-final.png | 780x1688 | c0f0730de72da21373f02453df7d1b34ba9db3ee26a172decd88e25d3f1fbdc1 |
| 60-state-timeout-warning-final.png | 780x1688 | e335deb4928f8e8d278dd814901c6d6f3d3d6f42ae9ca848b86fa79e23270733 |
| 61-state-timeout-expired-final.png | 780x1688 | 791d9ca6e66f1042feb1cae53754df6a5469b7f348409091b386b260d0a06767 |
| 62-state-feature-unavailable-final.png | 780x1688 | 2a31f68ea14796db025b6a262c9f7413a46f444feaa5a719b768813800036d00 |
| 63-state-maintenance-final.png | 780x1688 | cc301a9f8dc1fb4299e1d816a0001812a7666819a61ab04f53ce537f8ad57716 |
| 64-state-security-notice-final.png | 780x1688 | dd3e501857942065224a1ceaefaf0a0e3376812dbd7f66ec487ae666891ed3bd |
| 65-state-security-explainer-final.png | 780x1688 | 0209634ca6b6c6047b5f01562f4c5e031c2959e3cc912fd3349a2884ab0e8971 |
| id-review-frame09@100.png | 780x1688 | 906f77c837f0e2738688cd11430cee1356f57551141b9fde3d07999d38afccca |
| id-review-frame09@200.png | 780x1688 | 19df97e989bb11082d00b0f50e8e1c43ea80e1d964455fa13935a5d190b046ef |
| id-review-frame09@310.png | 780x1688 | 217f58e75fe6a12caf6cd38cdf8e5e8b139267bfaa0f9d427188c3b148c4e7ac |

