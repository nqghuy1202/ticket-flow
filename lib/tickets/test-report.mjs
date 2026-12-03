// Báo cáo thử của lô và giới hạn ticket sửa: logic thuần, không đụng đĩa, không xem đồng hồ.
// Mọi giá trị (số ticket, tên kịch bản, kết quả, số lượt thử) do người gọi truyền vào.
//
// Ghi trong MỘT tệp `bao-cao-thu.json` nằm trong thư mục lô (cạnh các tệp ticket, tên không theo mẫu `NN-….md`
// nên công cụ đọc lô không nhầm với ticket; cùng kiểu với `moc-lo.json`):
//   { "runs": [ { "ticket": 3, "scenario": "Tạo bản ghi mới", "result": "hong", "attempt": 1,
//                 "evidence": "…", "reason": "…", "errorCode": "luu-khong-hien", "origin": "lo" } ],
//     "doneRounds": [2] }
// - `result`: `dat` | `hong` | `chua-thu`. `evidence` (bằng chứng) bắt buộc khi đạt; `reason` (lý do) bắt buộc khi chưa thử.
// - `errorCode` bắt buộc khi hỏng và chỉ có khi hỏng; `origin` chỉ có khi hỏng: `lo` (lỗi do lô gây ra, mặc định),
//   `co-san` (lỗi có sẵn, không do lô) hoặc `khong-ro` (không rõ nguồn).
// - `attempt`: lượt thử thứ mấy (số nguyên từ 1), do người gọi đếm. Kết quả MỚI NHẤT của một kịch bản là dòng có lượt cao nhất
//   (cùng lượt thì dòng ghi sau thắng); không ghi lượt thấp hơn lượt đã có của cùng kịch bản.
// - `doneRounds`: các lượt đã ghi "vòng thử xong". Có ít nhất một lượt nghĩa là vòng tự thử đã xong (ticket kiểm mắt
//   khai chờ vòng tự thử, xem `awaitsSelfTest` trong ticket.mjs, được tính là tới lượt người).
import { foldLabel, formatTicketNumber } from './ticket.mjs';

/** Tên tệp báo cáo thử trong thư mục lô. */
export const REPORT_FILE = 'bao-cao-thu.json';

/** Kết quả một kịch bản: khoá chuẩn ghi trong tệp (người dùng gõ `dat`, `đạt`, `hong`, `hỏng`, `chua-thu`, `chưa thử`). */
export const TEST_RESULTS = Object.freeze(['dat', 'hong', 'chua-thu']);

/** Nguồn của lỗi hỏng: do lô gây ra, có sẵn trước lô, không rõ nguồn. */
export const ERROR_ORIGINS = Object.freeze(['lo', 'co-san', 'khong-ro']);

const ORIGIN_ALIASES = Object.freeze({ 'khong-ro-nguon': 'khong-ro' });

const foldKey = (s) => foldLabel(s).replace(/[\s_]+/g, '-');
const stripTicks = (s) => String(s ?? '').replace(/`/g, '').replace(/\s+/g, ' ').trim();
const fmt = (n) => (n === null || n === undefined ? '??' : formatTicketNumber(n));

/** Kết quả gõ vào → khoá chuẩn; không hợp lệ → null. */
export function normalizeTestResult(raw) {
  const key = foldKey(raw ?? '');
  return TEST_RESULTS.includes(key) ? key : null;
}

/** Nguồn lỗi gõ vào → khoá chuẩn; không hợp lệ → null. */
export function normalizeErrorOrigin(raw) {
  const key = foldKey(raw ?? '');
  const mapped = ORIGIN_ALIASES[key] ?? key;
  return ERROR_ORIGINS.includes(mapped) ? mapped : null;
}

/** Khoá so sánh mã lỗi: không phân biệt hoa thường, dấu, khoảng trắng thừa, dấu `code`. */
export const errorCodeKey = (code) => foldLabel(stripTicks(code));

const scenarioKey = (ticket, scenario) => `${ticket}|${foldLabel(scenario)}`;

const isCount = (v) => Number.isInteger(v) && v >= 1;

/**
 * Kiểm một dòng kết quả. Trả dòng đã chuẩn hoá (khoá lạ bị bỏ; trường trống bị bỏ).
 * @param {{ ticket?: number, scenario?: string, result?: string, attempt?: number, evidence?: string, reason?: string, errorCode?: string, origin?: string }} input
 * @returns {{ ok: true, run: object } | { ok: false, errors: string[] }}
 */
export function validateRun(input) {
  const errors = [];
  const src = input !== null && typeof input === 'object' && !Array.isArray(input) ? input : {};
  if (!Number.isInteger(src.ticket) || src.ticket < 0) errors.push(`số ticket phải là số nguyên từ 0 trở lên: ${JSON.stringify(src.ticket)}`);
  const scenario = typeof src.scenario === 'string' ? src.scenario.replace(/\s+/g, ' ').trim() : '';
  if (scenario === '') errors.push('tên kịch bản không được trống');
  const result = normalizeTestResult(src.result);
  if (result === null) errors.push(`kết quả phải là một trong: ${TEST_RESULTS.join(', ')}: ${JSON.stringify(src.result)}`);
  if (!isCount(src.attempt)) errors.push(`lượt thử phải là số nguyên từ 1 trở lên: ${JSON.stringify(src.attempt)}`);

  const evidence = typeof src.evidence === 'string' ? src.evidence.trim() : '';
  const reason = typeof src.reason === 'string' ? src.reason.trim() : '';
  const errorCode = stripTicks(src.errorCode);
  const hasOrigin = src.origin !== undefined && src.origin !== null;
  const origin = hasOrigin ? normalizeErrorOrigin(src.origin) : 'lo';
  if (hasOrigin && origin === null) errors.push(`nguồn lỗi phải là một trong: ${ERROR_ORIGINS.join(', ')}: ${JSON.stringify(src.origin)}`);

  if (result === 'hong' && errorCode === '') errors.push('kết quả hỏng phải có mã lỗi');
  if (result !== null && result !== 'hong') {
    if (errorCode !== '') errors.push(`mã lỗi chỉ ghi khi kết quả hỏng (kết quả là ${result})`);
    if (hasOrigin) errors.push(`nguồn lỗi chỉ ghi khi kết quả hỏng (kết quả là ${result})`);
  }
  if (result === 'dat' && evidence === '') errors.push('kết quả đạt phải có bằng chứng');
  if (result === 'chua-thu' && reason === '') errors.push('kết quả chưa thử phải có lý do');
  if (errors.length) return { ok: false, errors };

  const run = { ticket: src.ticket, scenario, result, attempt: src.attempt };
  if (evidence) run.evidence = evidence;
  if (reason) run.reason = reason;
  if (result === 'hong') {
    run.errorCode = errorCode;
    run.origin = origin;
  }
  return { ok: true, run };
}

/**
 * Kiểm và chuẩn hoá báo cáo. `runs` và `doneRounds` luôn là danh sách (có thể rỗng).
 * @returns {{ ok: true, report: { runs: object[], doneRounds: number[] } } | { ok: false, errors: string[] }}
 */
export function validateReport(input) {
  const src = input !== null && typeof input === 'object' && !Array.isArray(input) ? input : null;
  if (!src) return { ok: false, errors: ['báo cáo thử phải là một đối tượng'] };
  const errors = [];
  const report = { runs: [], doneRounds: [] };
  if (src.runs !== undefined && src.runs !== null) {
    if (!Array.isArray(src.runs)) errors.push(`các dòng kết quả phải là danh sách: ${JSON.stringify(src.runs)}`);
    else {
      src.runs.forEach((raw, i) => {
        const checked = validateRun(raw);
        if (checked.ok) report.runs.push(checked.run);
        else errors.push(`dòng kết quả thứ ${i + 1}: ${checked.errors.join('; ')}`);
      });
    }
  }
  if (src.doneRounds !== undefined && src.doneRounds !== null) {
    if (!Array.isArray(src.doneRounds)) errors.push(`các lượt thử đã xong phải là danh sách: ${JSON.stringify(src.doneRounds)}`);
    else {
      for (const n of src.doneRounds) {
        if (!isCount(n)) errors.push(`lượt thử đã xong phải là số nguyên từ 1 trở lên: ${JSON.stringify(n)}`);
        else if (!report.doneRounds.includes(n)) report.doneRounds.push(n);
      }
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true, report };
}

/** Đọc nội dung tệp báo cáo thử. Không phải JSON hợp lệ hay giá trị sai thì báo lỗi, không đoán. */
export function parseReport(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    return { ok: false, errors: [`tệp báo cáo thử không phải JSON: ${err.message}`] };
  }
  return validateReport(data);
}

/**
 * Nối một dòng kết quả vào báo cáo hiện có. Lượt thử không được thấp hơn lượt đã ghi của cùng kịch bản.
 * @param {{ runs: object[], doneRounds: number[] } | null} existing báo cáo đã chuẩn hoá (null nếu chưa có tệp)
 * @param {object} input xem `validateRun`
 */
export function addRun(existing, input) {
  const base = existing ?? { runs: [], doneRounds: [] };
  const checked = validateRun(input);
  if (!checked.ok) return checked;
  const key = scenarioKey(checked.run.ticket, checked.run.scenario);
  const highest = Math.max(0, ...base.runs.filter((r) => scenarioKey(r.ticket, r.scenario) === key).map((r) => r.attempt));
  if (checked.run.attempt < highest) {
    return {
      ok: false,
      errors: [`lượt thử ${checked.run.attempt} thấp hơn lượt ${highest} đã ghi cho kịch bản "${checked.run.scenario}" của ticket ${fmt(checked.run.ticket)}`],
    };
  }
  return { ok: true, report: { runs: [...base.runs, checked.run], doneRounds: [...base.doneRounds] } };
}

/** Ghi "vòng thử xong" ở lượt `attempt` (ghi lại lượt đã có thì không đổi gì). */
export function markRoundDone(existing, attempt) {
  const base = existing ?? { runs: [], doneRounds: [] };
  if (!isCount(attempt)) return { ok: false, errors: [`lượt thử phải là số nguyên từ 1 trở lên: ${JSON.stringify(attempt)}`] };
  return { ok: true, report: { runs: [...base.runs], doneRounds: base.doneRounds.includes(attempt) ? [...base.doneRounds] : [...base.doneRounds, attempt] } };
}

/** Vòng tự thử đã xong chưa: báo cáo có ít nhất một lượt đã ghi xong. */
export const selfTestDone = (report) => (report?.doneRounds?.length ?? 0) > 0;

/** Nội dung tệp báo cáo (JSON thụt hai khoảng trắng, kết thúc bằng xuống dòng). */
export const formatReport = (report) => `${JSON.stringify(report, null, 2)}\n`;

/** Dòng mới nhất của từng kịch bản: lượt cao nhất, cùng lượt thì dòng ghi sau. */
function latestRuns(runs) {
  const latest = new Map();
  for (const run of runs) {
    const key = scenarioKey(run.ticket, run.scenario);
    const prev = latest.get(key);
    if (!prev || run.attempt >= prev.attempt) latest.set(key, run);
  }
  return latest;
}

/**
 * Các ticket sửa của một mã lỗi: ticket khai sinh từ vòng thử và mã lỗi gốc trùng mã (mọi trạng thái đều tính).
 * @param {import('./ticket.mjs').Ticket[]} tickets
 * @param {string} code
 * @param {number} maxFixTickets giới hạn lấy từ cấu hình
 * @returns {{ code: string, count: number, limit: number, fixTickets: number[], allowed: boolean }}
 *   `allowed`: còn được viết thêm ticket sửa (số đã có nhỏ hơn giới hạn).
 */
export function fixTicketLimit(tickets, code, maxFixTickets) {
  const key = errorCodeKey(code);
  const fixTickets = tickets
    .filter((t) => t.fromTestRound && t.originError !== null && errorCodeKey(t.originError) === key && t.number !== null)
    .map((t) => t.number)
    .sort((a, b) => a - b);
  return { code: stripTicks(code), count: fixTickets.length, limit: maxFixTickets, fixTickets, allowed: fixTickets.length < maxFixTickets };
}

/**
 * Tổng hợp báo cáo thử theo lượt thử mới nhất của từng kịch bản.
 * Kịch bản của lô (mục "Kịch bản thử" của ticket) chưa có dòng nào tính là chưa thử (`recorded` false).
 * Kịch bản hỏng mà lỗi có sẵn hoặc không rõ nguồn vẫn tính vào `counts.hong` (kịch bản đó hỏng) nhưng nằm ở `preExisting`
 * và KHÔNG tính vào `openErrors` (lỗi còn mở của lô). Kịch bản có dòng nhưng ticket không còn khai kịch bản đó vẫn được tính.
 * @param {import('./ticket.mjs').Ticket[]} tickets
 * @param {{ runs: object[], doneRounds: number[] } | null} report
 * @param {{ maxFixTickets: number }} options
 */
export function summarizeReport(tickets, report, { maxFixTickets }) {
  const base = report ?? { runs: [], doneRounds: [] };
  const latest = latestRuns(base.runs);
  const universe = [];
  const seen = new Set();
  for (const t of tickets) {
    if (t.number === null) continue;
    for (const s of t.scenarios?.list ?? []) {
      const key = scenarioKey(t.number, s.name);
      if (seen.has(key)) continue;
      seen.add(key);
      universe.push({ key, ticket: t.number, name: s.name });
    }
  }
  for (const run of latest.values()) {
    const key = scenarioKey(run.ticket, run.scenario);
    if (!seen.has(key)) {
      seen.add(key);
      universe.push({ key, ticket: run.ticket, name: run.scenario });
    }
  }

  const counts = { dat: 0, hong: 0, chuaThu: 0, total: universe.length };
  const scenarios = [];
  const open = new Map();
  const preExisting = [];
  for (const u of universe) {
    const run = latest.get(u.key);
    const result = run?.result ?? 'chua-thu';
    if (result === 'dat') counts.dat++;
    else if (result === 'hong') counts.hong++;
    else counts.chuaThu++;
    const entry = {
      ticket: u.ticket,
      name: u.name,
      result,
      recorded: run !== undefined,
      attempt: run?.attempt ?? null,
      ...(run?.evidence ? { evidence: run.evidence } : {}),
      ...(run?.reason ? { reason: run.reason } : {}),
      ...(run?.errorCode ? { errorCode: run.errorCode, origin: run.origin } : {}),
    };
    scenarios.push(entry);
    if (result !== 'hong') continue;
    if (run.origin === 'lo') {
      const key = errorCodeKey(run.errorCode);
      if (!open.has(key)) open.set(key, { code: run.errorCode, scenarios: [] });
      open.get(key).scenarios.push({ ticket: u.ticket, name: u.name, attempt: run.attempt, ...(run.evidence ? { evidence: run.evidence } : {}), ...(run.reason ? { reason: run.reason } : {}) });
    } else {
      preExisting.push({ code: run.errorCode, origin: run.origin, ticket: u.ticket, name: u.name, attempt: run.attempt, ...(run.evidence ? { evidence: run.evidence } : {}), ...(run.reason ? { reason: run.reason } : {}) });
    }
  }
  const openErrors = [...open.values()].map((e) => {
    const limit = fixTicketLimit(tickets, e.code, maxFixTickets);
    return { code: e.code, scenarios: e.scenarios, fixTickets: limit.fixTickets, fixCount: limit.count, limitReached: !limit.allowed };
  });
  return {
    counts,
    scenarios,
    openErrors,
    preExisting,
    maxFixTickets,
    roundDone: selfTestDone(base),
    doneRounds: [...base.doneRounds].sort((a, b) => a - b),
  };
}

const scenarioLine = (s) => `[ticket ${fmt(s.ticket)}] ${s.name} (lượt ${s.attempt})`;

/** In bản tổng hợp báo cáo thử cho người đọc. */
export function formatReportSummary(summary, { hasReport = true } = {}) {
  const { counts } = summary;
  const out = [];
  if (!hasReport) out.push('Chưa có báo cáo thử trong thư mục lô: mọi kịch bản tính là chưa thử.');
  out.push(`Báo cáo thử: ${counts.dat} đạt, ${counts.hong} hỏng, ${counts.chuaThu} chưa thử (tổng ${counts.total} kịch bản, theo lượt thử mới nhất).`);
  out.push(summary.roundDone ? `Vòng thử: đã ghi xong (lượt ${summary.doneRounds.join(', ')}).` : 'Vòng thử: chưa ghi xong.');
  out.push(`Lỗi còn mở của lô (${summary.openErrors.length}):`);
  if (!summary.openErrors.length) out.push('  (không có)');
  for (const e of summary.openErrors) {
    const fixes = e.fixTickets.length ? e.fixTickets.map(fmt).join(', ') : 'chưa có';
    out.push(`  ${e.code} | ${e.scenarios.map(scenarioLine).join('; ')} | ticket sửa: ${fixes} (${e.fixCount}/${summary.maxFixTickets})${e.limitReached ? ' | CHẠM GIỚI HẠN' : ''}`);
  }
  out.push(`Lỗi có sẵn hoặc không rõ nguồn (${summary.preExisting.length}; không tính vào lỗi còn mở):`);
  if (!summary.preExisting.length) out.push('  (không có)');
  for (const e of summary.preExisting) {
    out.push(`  ${e.code} (${e.origin === 'co-san' ? 'có sẵn' : 'không rõ nguồn'}) | ${scenarioLine(e)}${e.evidence ? ` | ${e.evidence}` : ''}`);
  }
  const notTried = summary.scenarios.filter((s) => s.result === 'chua-thu');
  if (notTried.length) {
    out.push(`Kịch bản chưa thử (${notTried.length}):`);
    for (const s of notTried) out.push(`  [ticket ${fmt(s.ticket)}] ${s.name} | ${s.recorded ? s.reason : 'chưa có dòng kết quả nào'}`);
  }
  return out.join('\n');
}

/** In câu trả lời của lệnh hỏi giới hạn ticket sửa. */
export function formatFixLimit(answer) {
  const fixes = answer.fixTickets.length ? ` (${answer.fixTickets.map(fmt).join(', ')})` : '';
  return answer.allowed
    ? `Được viết thêm ticket sửa cho lỗi "${answer.code}": đã có ${answer.count}/${answer.limit} ticket sửa${fixes}.`
    : `KHÔNG được viết thêm ticket sửa cho lỗi "${answer.code}": đã có ${answer.count}/${answer.limit} ticket sửa${fixes}, chạm giới hạn; dừng và ghi vào báo cáo cho người quyết.`;
}
