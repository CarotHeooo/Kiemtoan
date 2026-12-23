# Bản đồ module (sinh từ mã thật)

Thứ tự dưới đây là thứ tự nạp trong index.html. KHÔNG đổi thứ tự nếu chưa chạy test.

## Frontend

### js-core-state.js
(khai báo / cấu hình, không có hàm cấp cao)

### js-core-utils.js
uid, fmtMoney, fmtDate, esc, safeImgSrc, escJs, todayISO, isOverdue, toast, openConfirm, closeModal, loadPrefs, savePrefsLocal, getApiKey, setApiKey, getEffectiveModel, _aiProviderLabel, _hasCloudSessionReady, _getEffectiveHeaderAiProvider, _ensureCloudAiStatusChecked, updateHeaderStatus

### js-data-db.js
openDB, dbGetAll, dbPut, dbDelete, dbClear, addLog

### js-data-sample-data.js
getSampleData, isSampleSeedSkipped, seedIfEmpty, resetToSampleData

### js-ui-navigation-dashboard.js
goHome, switchTab, switchScanTab, onRefreshDashboardClick, refreshDashboard, renderCharts, renderOverdueList, statusBadgeClass

### js-auditing-audits-findings.js
renderAudits, openAuditModal, saveAudit, deleteCurrentAudit, openAuditDetail, updateChecklistResult, renderFindings, openFindingModal, saveFinding, deleteCurrentFinding

### js-smart-scan-camera.js
toggleLiveCamera, setCamStatus, updateCamQualityChips, updateCamHoldBar, initCamTorchCapability, toggleCamTorch, toggleCamBatchMode, computeFrameDiff, computeFrameDocMetrics, getSmartGuidance, startAutoDocDetect, stopAutoDocDetect, captureDocToMiniPreview, manualCapturePreview, dismissMiniPreviewAndScanNext, proceedFromMiniPreview, stopLiveCamera, hasAnyAiKey, enrichAuditAnomalies, hasVisionAiKey, captureFromVideo

### js-smart-scan-import-image.js
unlockScanPicker, openScanPicker, classifyUploadedFile, handleDocxImport, routeUniversalFiles, onScanInputChange, handleFilesSelected, compressImageDataUrl, compressCanvasToDataUrl, addScanPage, clearScanQueue, renderScanQueue, selectScanPage, removeScanPage, renderActiveCanvas, applySmartPaperClean, setScanFilterMode, rotateCurrentImage, cropCurrentImage, toggleContrast, resetCurrentImage

### js-smart-scan-ocr-extraction.js
_maskToken, maskSensitiveText, detectPromptInjection, unmaskSensitiveText, parseAIJson, runAiExtraction, runTesseractOcr, heuristicParseVietnamese, applyExtractedResult, renderConfidenceTags, onScanFieldEdit, validateScanLogic, saveScannedDocument, draftFindingFromScan

### js-documents-documents.js
renderDocs, openDocDetail, renderCrossCheckPicker, getSelectedCrossCheckDocs, runLocalCrossCheck, _normVendorName, isAuditLocked, buildDocPartyKey

### js-auditing-data-quality.js
calcMaterialityLevels, getAuditMateriality, projectMisstatement, computeTraceabilityBlindSpots, evalMathMismatch, normalizeSourceLocations, runDataQualityAudit, runFinancialAnalysis, runSmartReconciliation, buildAuditIntelligenceSummary, openAuditIntelModal

### js-auditing-anomaly.js
computeCrossCheckAuditFacts, runAiCrossCheck, runAnomalyScan, createFindingFromAnomaly, aiDraftFindingInModal

### js-ai-assistant.js
_fmtAiMsgHtml, renderAssistantChat, askQuickPrompt, retrieveSmartLibraryContext, buildAuditIntelligenceBrief, selectSmartAuditContext, sendAssistantMsg

### js-ui-settings.js
renderSettings, populateModelSelect, onProviderChange, onModelSelectChange, saveSettings, savePrefsSilent, toggleKeyVisibility, deleteApiKey, applyThemeFromSelect, applyTheme, confirmSeedReset, confirmClearAll, renderLogs, clearLogs, populateAuditSelects, renderAll

### js-auditing-phase2-views.js
migrateDataDefaults, seedPhase2IfEmpty, updateHeaderRolePill, renderOverdueTrendChart

### js-auditing-procedures.js
saveAuditMateriality, saveAuditHours, openProcModal, saveProcedure, deleteCurrentProc, createFindingFromProc, suggestProceduresAI, confirmAddAiProcedures

### js-auditing-sampling.js
mulberry32, openSamplingModal, loadDocsIntoSampling, runSamplingCalculation, saveSamplingToAudit

### js-reports-reviews-reports.js
renderReviewsView, openTaskModal, saveAssignedTask, updateTaskStatus, submitForReview, openReviewAction, submitReviewAction, initReportsView, onReportConfigChange, saveReportDraftFields, renderReportPreview, aiDraftReportSections, exportReportDoc

### js-auditing-risk-planning.js
riskTier, renderHeatmap, toggleHmCell, clearHmFilter, renderRiskUniverse, openRiskModal, updateRiskScorePreview, saveRiskItem, deleteCurrentRisk, renderAnnualPlanBoard, onPlanDrop, movePlanToQuarter, autoProposeAnnualPlan, createAuditFromPlan

### js-documents-contract-crop-search.js
loadRawOcrToContract, runContractSummary, openPerspectiveCrop, resetCropCorners, bindCropEvents, drawCropOverlay, applyPerspectiveCrop, openGlobalSearch, runGlobalSearch

### js-security-pin-roles.js
sha256Hex, renderPhase2Settings, onRoleChange, _bytesToB64, _b64ToBytes, _timingSafeEq, hashPinPbkdf2, verifyPinHash, savePinCode, removePinCode, checkPinOnStart, unlockWithPin, exportLogsFile

### js-auditing-finding-qa.js
createFindingFromAnomalyIdx, renderFindingQaWarnings

### js-auditing-analytics-rcm.js
parseDelimitedText, handleAnalyticsFile, loadSampleAnalyticsCsv, computeBenford, runFullPopulationAnalytics, createFindingFromAnalytics, populateRcmAuditSelects, renderRcmView, openRcmModal, saveRcmItem, deleteCurrentRcm, bytesToBase64Chunked, deriveAesKey, encryptBackupPayload, decryptBackupPayload, renderBackupReminder, seedRcmIfEmpty

### js-modules-programs-staff-cases-library.js
_updateAnaLoadedFilesBar, checkStorageQuota, renderProgramLibrary, applyProgramTemplate, renderStaffView, openStaffModal, saveStaff, deleteCurrentStaff, renderCasesView, openCaseModal, saveCase, deleteCurrentCase, renderLibraryView, openLibModal, saveLib, deleteCurrentLib, seedV4IfEmpty

### js-ai-providers.js
getAiPool, saveAiPool, onPoolProviderChange, addPoolKey, removePoolKey, renderAiPoolList, callSingleProvider, confirmAiDataSend, renderSimpleAiMarkdown, checkCloudAiStatus, testPrimaryAi

### js-data-excel-backup.js
computeSha256Hex, populateSingleAuditSelect, exportAuditExcelWorkbook, exportSingleAuditBackup, verifyBackupFileChecksum

### js-documents-pdf-zip-sla.js
handlePdfImport, exportAuditDossierZip, computeSlaBuckets, renderSlaTracker, exportSlaFollowupExcel

### js-auditing-rootcause-minutes.js
renderRootCauseSummary, exportExitMeetingMinutes

### js-data-legal-library.js
seedLegalLibrary

### js-ui-smart-alerts-tabbar.js
evaluateFindingQuality, runFindingChallenge, computeSmartAlerts, toggleDashboardMore, toggleCompactExtra, renderSmartAlerts, getTabHideDelay, hideTabBar, showTabBarTemporarily, initAutoHideTabBar

### js-auditing-enterprise-detectors.js
detectStructuringPatterns, runStructuringDetector, buildContradictionMatrix, runContradictionMatrix, _normalizeTokensVi, detectRepeatFindings, openRepeatFindingsPanel, buildOfflinePushback, runAuditeePushbackSim

### js-auditing-intelligence.js
getRiskThresholds, classifyRiskScore, computeResidualScore, switchIntelTab, renderIntelligenceHub, toggleRiskThresholdPanel, saveRiskThresholds, resetRiskThresholds, renderRiskIntelligence, detectLatentRisks, runLatentRiskDiscovery, exportRiskIntelExcel, evaluateEvidenceQuality8, runEvidenceGapAnalysisLogic, renderEvidenceIntelligence, verifyAllEvidenceIntegrity, runEvidenceGapAnalysis, exportEvidenceIntelExcel, renderRcaModule, loadRcaForSelectedFinding, renderFishboneSvg, computeFaultTreeOutcome, evaluateFaultTreeUi, saveRcaAnalysis, runAiRcaAssist, exportRcaExcel

### js-auditing-traceability.js
createProcedureRecord, resolveProcedureChain, evaluateTraceabilityGaps, suggestTraceabilityLinks, confirmSuggestedLink, createProcedureFromRcm, createSampleFromProcedure, scanDocForProcedure, createFindingFromSampleException, updateProcedureField, switchAuditDetailTab, submitQuickProcedure, buildTraceMatrixRows, exportTraceMatrixExcel, renderAuditTraceabilityPane

### js-cloud-cloud-core.js
normalizeCloudUrl, getCloudRememberPref, setCloudRememberPref, getCloudSession, setCloudSession, toggleCloudPassVisibility, getCloudSyncConfig, persistCloudSyncConfig, setCloudSyncStatus, loadCloudSyncUI, saveCloudSyncConfig, cloudApiFetch, collectAllCloudStoresData, refreshAppFromIndexedDB, testCloudSyncConnection, renderCloudBackupsList, loadCloudBackupsList, cloudBackupNow, cloudRestoreBackup

### js-cloud-cloud-sync.js
collectAppStateItemsForCloud, applyAppStateItemFromCloud, clearLocalDataForAccountSwitch, getCloudTombstones, saveCloudTombstones, recordCloudTombstone, getCloudBaseTsMap, saveCloudBaseTsMap, cloudSyncPush, cloudSyncPull

### js-cloud-r2-files.js
getR2FilesHistory, saveR2FilesHistory, _arrayBufToBase64, _fmtBytes, renderR2FilesList, uploadEvidenceBlobToR2, uploadSelectedEvidenceToR2, downloadEvidenceFromR2, renderProjectionUI

### js-data-guide-autobackup.js
renderGuide, filterGuide, auditBackupPayload, listAuditAutoBackups, createAuditAutoBackup, renderAuditAutoBackupStatus, restoreAuditAutoBackup, computeSelfReviewSummary, renderSelfReviewCard

### js-app-init.js
exportAllInOneBackup, formatVndShort, buildTelegramSummaryReport, copyTelegramReport, setupTelegramWebhookFromApp, checkTelegramWebhookInfo, sendTelegramReport, escCloud, updateHeaderUserBadge, closeHeaderUserMenu, renderHeaderUserDropdown, closeHeaderUserMenuSafe, toggleHeaderUserMenu, switchSettingsTab, openCloudAccountPanel, showCloudAuthGate, hideCloudAuthGate, toggleGatePassVisibility, gateLoginSubmit, initCloudAuthGate, renderCloudAccountUI, cloudLoginAccount, cloudRefreshAccount, cloudLogoutAccount, cloudCreateTelegramLinkCode, cloudTestTelegramLink, cloudUnlinkTelegram, showForceChangePassword, hideForceChangePassword, performChangePassword, submitForceChangePassword, submitSettingsChangePassword, adminResetUserPassword, adminLoadUsersList, adminCreateUserAccount, adminToggleUser

## File lớn chưa tách (giữ nguyên)
- accounting-pro.js: phân hệ kế toán, window.AccountingPro
- smart-scan-accounting.js: Smart Scan kế toán
- expert-system.js, expert-library.js: hệ chuyên gia và thư viện

## Backend (src/ → worker.js)
- src/00-config.js: cấu hình/router
- src/10-http-security.js: corsHeaders, jsonResp, timingSafeEqualStr, bearerToken, isAuthToken, sha256Hex, bytesToBase64, base64ToBytes
- src/20-database.js: tableColumns, ensureSchema, writeLog
- src/30-ratelimit-session.js: checkAiRateLimit, createSession, getSessionAccount, readJson
- src/40-upload-validation.js: verifyUploadBytes, appUrl
- src/50-telegram-api.js: tgApi, sendTelegramTo, editTelegramTo, notifyAccount, btn, menuRow, cbData, shortText
- src/60-telegram-screens.js: overviewScreen, statsScreen, listScreen, detailScreen, backupsScreen, logsScreen, searchScreen, createRecord
- src/70-telegram-accounting.js: fmtVndTg, isIsoDateTg, loadAccountingSnapshot, accKeyboard, accountingSummaryScreen, accountingTaxScreen, accountingCheckScreen, aiScreen
- src/80-telegram-webhook.js: setupTelegram, getLinkedAccount, routeTelegramCallback, isDuplicateTgUpdate, handleTelegram
- src/90-auth-admin.js: handleBootstrap, handleLogin, handleAdminUsers
- src/95-ai-providers.js: getCloudAiProviders, callCloudAiProvider
- src/99-router.js: cấu hình/router
