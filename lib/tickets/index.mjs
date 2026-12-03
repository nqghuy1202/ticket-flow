// Module logic ticket: logic thuần, không đụng git, mạng hay đĩa.
// Người gọi đọc tệp rồi truyền { name, content }; lệnh dòng lệnh mỏng ở `bin/tf-lo.mjs`.
export {
  DEFAULT_STATUS,
  FIELD_LABELS,
  RESULT_HEADINGS,
  STATUS_ALIASES,
  TICKET_KINDS,
  TICKET_STATUSES,
  findResultSection,
  foldArea,
  foldLabel,
  formatTicketNumber,
  isTicketFileName,
  normalizeKind,
  normalizeStatus,
  parseAreas,
  parseBlockedBy,
  parseTicket,
  splitLines,
} from './ticket.mjs';
export { collectScenarios, formatScenarios, parseScenarioSection } from './scenarios.mjs';
export {
  ERROR_ORIGINS,
  REPORT_FILE,
  TEST_RESULTS,
  addRun,
  errorCodeKey,
  fixTicketLimit,
  formatFixLimit,
  formatReport,
  formatReportSummary,
  markRoundDone,
  normalizeErrorOrigin,
  normalizeTestResult,
  parseReport,
  selfTestDone,
  summarizeReport,
  validateReport,
  validateRun,
} from './test-report.mjs';
export { ASSIGNMENT_FORMS, EXTRA_HEADING, FAILURE_HEADING, buildAssignment } from './assignment.mjs';
export { BATCH_ERROR_CODES, BATCH_WARNING_CODES, DEFAULT_MAX_CRITERIA, formatBatch, readBatch, validateBatch, warnBatch } from './batch.mjs';
export { batchState, blockedByBroken, formatBatchState, frontier, runnableTickets, sharedAreas, summarize } from './frontier.mjs';
export { RESULT_FIELDS, STATUSES_NEEDING_REASON, formatResultSection, tickCriteria, validateResult, writeResult } from './write.mjs';
export { CHECK_RESULTS, MARKS_FILE, formatMarks, normalizeCheckResult, parseMarks, updateMarks, validateMarks } from './marks.mjs';
export {
  TIMELINE_FILE,
  TIMELINE_PHASES,
  TIMELINE_PHASE_NAMES,
  closePhase,
  formatPhaseSeconds,
  formatTimeline,
  normalizeTimelinePhase,
  openPhase,
  parseTimeline,
  phaseSeconds,
  validateTimeline,
} from './timeline.mjs';
export { formatSilence, silentAgents, validateSilenceInput } from './silence.mjs';
export {
  MAP_ERROR_CODES,
  extractAreas,
  formatExtract,
  formatMapArea,
  formatMapErrors,
  formatMapList,
  formatStaleAreas,
  matchesPattern,
  normalizeChangedFile,
  parseMap,
  staleAreas,
} from './map.mjs';
export {
  FAILURE_KINDS,
  FAILURE_KIND_NAMES,
  PHASES,
  PHASE_NAMES,
  aggregateBatch,
  aggregateMetrics,
  batchMetrics,
  formatBatchSummary,
  formatMetricLines,
  formatMetricsSummary,
  normalizeFailureKind,
  overTarget,
  readExtraMetrics,
  readMetrics,
  validateMetrics,
} from './metrics.mjs';
