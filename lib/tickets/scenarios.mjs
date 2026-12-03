// Mục "Kịch bản thử" của ticket và danh sách kịch bản của cả lô: logic thuần, không đụng đĩa.
//
// Dạng mục (đề mục `## Kịch bản thử` hoặc nhãn đậm `**Kịch bản thử:**`; mỗi kịch bản một đề mục `###`):
//
//   ## Kịch bản thử
//   ### Quản trị viên tạo bản ghi mới
//   **Vai trò:** quản trị viên              (bỏ dòng này, hoặc ghi "Không", nếu không cần đăng nhập)
//   **Các bước:**                           (nhãn này tuỳ chọn; các dòng liệt kê đứng sau tên kịch bản đều là bước)
//   1. Mở trang danh sách
//   2. Bấm "Lưu" (ghi dữ liệu)              (đuôi "(ghi dữ liệu)", "[ghi dữ liệu]" hay "(ghi)" đánh dấu bước ghi dữ liệu)
//   **Kết quả mong đợi:** bản ghi hiện ở đầu danh sách
//
// Ticket không có hành vi nhìn thấy được thì ghi: `## Kịch bản thử` rồi "Không có kịch bản thử. Lý do: …".
// Không viết bước dạng `- [ ] …`: dòng đó bị đọc là tiêu chí của ticket và đóng mục. Dùng số thứ tự hoặc gạch đầu dòng.
// Ticket không có mục này (ticket cũ) không bị kiểm thêm.
//
// Lưu ý: tệp này và `ticket.mjs` nhập lẫn nhau; mọi chỗ gọi `foldLabel` đều nằm trong hàm, không ở mức module.
import { foldLabel, formatTicketNumber } from './ticket.mjs';

/** Nhãn dòng trong một kịch bản (khoá nhãn đã qua `foldLabel`) → phần. */
const PART_LABELS = Object.freeze({
  'vai tro': 'role',
  role: 'role',
  'cac buoc': 'steps',
  buoc: 'steps',
  steps: 'steps',
  'ket qua mong doi': 'expected',
  'ket qua': 'expected',
  expected: 'expected',
  'expected result': 'expected',
});

const FENCE = /^\s{0,3}(`{3,}|~{3,})/;
const SCENARIO_HEADING = /^\s{0,3}#{3,6}\s+(.*?)(?:\s+#+)?\s*$/;
const BOLD_LABEL_LINE = /^\s*(?:[-*+]\s+)?\*\*([^*]+?)\*\*\s*:?\s*(.*)$/;
const PLAIN_LABEL_LINE = /^\s*(?:[-*+]\s+)?([^:*\n]{1,40}?)\s*:\s*(.*)$/;
const LIST_ITEM = /^\s*(?:\d+[.)]|[-*+])\s+(.*\S)\s*$/;
/** Đuôi đánh dấu bước ghi dữ liệu. */
const WRITE_MARK = /\s*[([]\s*(?:ghi dữ liệu|ghi|write)\s*[)\]]/iu;
const NO_SCENARIO = /^(?:[-*+]\s+)?(?:\*\*)?\s*khong co kich ban thu\b\W*(.*)$/;

/**
 * Nhãn của dòng: { part, value } khi dòng bắt đầu bằng nhãn vai trò / các bước / kết quả mong đợi, không thì null.
 * Nhãn dạng đậm nhận cả khi dấu hai chấm nằm trong hoặc ngoài phần đậm; nhãn thường ("Vai trò: …") cần dấu hai chấm.
 */
function partLabel(line) {
  const m = BOLD_LABEL_LINE.exec(line) ?? PLAIN_LABEL_LINE.exec(line);
  if (!m) return null;
  const part = PART_LABELS[foldLabel(m[1].replace(/:\s*$/, ''))];
  return part ? { part, value: m[2].trim() } : null;
}

const stripTicks = (s) => s.replace(/`/g, '').trim();

/** Bước từ các dòng của phần "các bước": mỗi mục liệt kê là một bước, dòng khác nối vào bước trước. */
function parseSteps(lines) {
  const steps = [];
  for (const raw of lines) {
    const item = LIST_ITEM.exec(raw);
    const text = (item ? item[1] : raw).trim();
    if (!text) continue;
    if (!item && steps.length) {
      steps[steps.length - 1] += ` ${text}`;
    } else {
      steps.push(text);
    }
  }
  return steps.map((raw) => {
    const writes = WRITE_MARK.test(raw);
    return { text: raw.replace(WRITE_MARK, '').replace(/\s+/g, ' ').trim(), writes };
  });
}

/** Vai trò từ giá trị đã ghi: trống hoặc "không…" / "none" = không cần đăng nhập (null). */
function parseRole(lines) {
  const text = stripTicks(lines.join(' ').replace(/\s+/g, ' '));
  const folded = foldLabel(text);
  if (!folded || /^(khong\b|none\b|n\/a$|-+$)/.test(folded)) return null;
  return text;
}

/**
 * Đọc mục "Kịch bản thử".
 * @param {{ lines: string[], lineIndexes: number[], line: number }} field mục đã gom của ticket
 * @returns {{ scenarios: ScenarioSection, errors: { code: string, message: string, line: number }[] }}
 *
 * @typedef {{ name: string, role: string | null, steps: { text: string, writes: boolean }[], expected: string, line: number }} Scenario
 * @typedef {{ none: boolean, reason: string, list: Scenario[] }} ScenarioSection
 *   `none`: mục ghi "Không có kịch bản thử" (kèm `reason`); `role` null = không cần đăng nhập; `line` là dòng 1-based của đề mục kịch bản.
 */
export function parseScenarioSection(field) {
  const errors = [];
  const fail = (code, message, line) => errors.push({ code, message, line });
  const preamble = [];
  const blocks = [];
  let fence = null;
  field.lines.forEach((raw, i) => {
    const f = FENCE.exec(raw);
    if (f) {
      if (!fence) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
      return;
    }
    const h = fence ? null : SCENARIO_HEADING.exec(raw);
    if (h) {
      blocks.push({ name: stripTicks(h[1]), lines: [], line: (field.lineIndexes[i] ?? field.line) + 1 });
    } else if (blocks.length) {
      blocks[blocks.length - 1].lines.push(raw);
    } else {
      preamble.push(raw);
    }
  });

  // "Không có kịch bản thử" + lý do.
  const preambleText = preamble.map((l) => l.trim()).filter(Boolean);
  const noneLine = preambleText.findIndex((l) => NO_SCENARIO.test(foldLabel(l)));
  const none = noneLine !== -1;
  let reason = '';
  if (none) {
    // Lấy lý do từ bản gốc (giữ dấu): phần sau cụm "không có kịch bản thử" cùng dòng, rồi các dòng sau.
    const original = preambleText[noneLine];
    let end = 0;
    while (end < original.length && !foldLabel(original.slice(0, end)).replace(/[^a-z ]/g, '').includes('khong co kich ban thu')) end++;
    reason = [original.slice(end), ...preambleText.slice(noneLine + 1)]
      .join(' ')
      .replace(/^[\s:.,;\-–—*]+/, '')
      .replace(/^(?:lý do|ly do|vì|because)(?=[\s:\-–—]|$)\s*[:\-–—]?\s*/iu, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!reason) fail('kich-ban-thieu-ly-do', 'ticket ghi "Không có kịch bản thử" nhưng thiếu lý do, vd "Không có kịch bản thử. Lý do: chỉ đổi tài liệu"', field.line + 1);
  }

  const list = blocks.map((b) => {
    const parts = { role: [], steps: [], expected: [] };
    let part = 'steps';
    for (const raw of b.lines) {
      if (!raw.trim() || FENCE.test(raw)) continue;
      const lab = partLabel(raw);
      if (lab) {
        part = lab.part;
        if (lab.value) parts[part].push(lab.value);
        continue;
      }
      // Vai trò là một giá trị ngắn: mục liệt kê ngay sau đó là các bước.
      if (part === 'role' && LIST_ITEM.test(raw)) part = 'steps';
      parts[part].push(raw);
    }
    const expected = parts.expected
      .map((l) => (LIST_ITEM.exec(l)?.[1] ?? l).trim())
      .filter(Boolean)
      .join('\n');
    return { name: b.name, role: parseRole(parts.role), steps: parseSteps(parts.steps), expected, line: b.line };
  });

  for (const s of list) {
    if (s.steps.length === 0) fail('kich-ban-thieu-buoc', `kịch bản "${s.name}" thiếu bước (liệt kê các bước đánh số dưới đề mục kịch bản)`, s.line);
    if (s.expected === '') fail('kich-ban-thieu-ket-qua', `kịch bản "${s.name}" thiếu kết quả mong đợi (dòng "**Kết quả mong đợi:** …")`, s.line);
  }
  if (none && list.length > 0) {
    fail('kich-ban-mau-thuan', 'mục "Kịch bản thử" vừa ghi "Không có kịch bản thử" vừa có kịch bản; chỉ giữ một', field.line + 1);
  }
  if (!none && list.length === 0) {
    fail('kich-ban-trong', 'mục "Kịch bản thử" không có kịch bản nào (mỗi kịch bản một đề mục "### Tên") và không ghi "Không có kịch bản thử" kèm lý do', field.line + 1);
  }
  return { scenarios: { none, reason, list }, errors };
}

/**
 * Danh sách kịch bản của cả lô, gom theo vai trò (so không phân biệt hoa thường và dấu; giữ cách viết gặp đầu tiên).
 * Nhóm không cần đăng nhập (`role` null) đứng đầu; các vai trò còn lại theo thứ tự gặp trong lô (ticket sắp theo số).
 * @param {import('./ticket.mjs').Ticket[]} tickets
 */
export function collectScenarios(tickets) {
  const noLogin = { role: null, loginRequired: false, scenarios: [] };
  const roles = new Map();
  const noScenarios = [];
  const withoutSection = [];
  for (const t of tickets) {
    if (!t.scenarios) {
      withoutSection.push({ ticket: t.number, file: t.file, title: t.title });
      continue;
    }
    if (t.scenarios.none) noScenarios.push({ ticket: t.number, file: t.file, title: t.title, reason: t.scenarios.reason });
    for (const s of t.scenarios.list) {
      const item = {
        ticket: t.number,
        file: t.file,
        title: t.title,
        name: s.name,
        steps: s.steps,
        expected: s.expected,
        writes: s.steps.some((x) => x.writes),
      };
      if (s.role === null) {
        noLogin.scenarios.push(item);
        continue;
      }
      const key = foldLabel(s.role);
      if (!roles.has(key)) roles.set(key, { role: s.role, loginRequired: true, scenarios: [] });
      roles.get(key).scenarios.push(item);
    }
  }
  const groups = [...(noLogin.scenarios.length ? [noLogin] : []), ...roles.values()];
  return { groups, noScenarios, withoutSection };
}

/** In danh sách kịch bản của lô cho người đọc. */
export function formatScenarios(collected) {
  const fmt = (n) => (n === null ? '??' : formatTicketNumber(n));
  const out = [];
  const total = collected.groups.reduce((n, g) => n + g.scenarios.length, 0);
  out.push(`Lô có ${total} kịch bản thử.`);
  for (const g of collected.groups) {
    out.push('', g.loginRequired ? `Vai trò: ${g.role}` : 'Không cần đăng nhập');
    for (const s of g.scenarios) {
      out.push(`  [ticket ${fmt(s.ticket)}] ${s.name}${s.writes ? ' (có ghi dữ liệu)' : ''}`);
      s.steps.forEach((step, i) => out.push(`    ${i + 1}. ${step.text}${step.writes ? ' [ghi dữ liệu]' : ''}`));
      out.push(`    Mong đợi: ${s.expected.replace(/\n/g, ' / ')}`);
    }
  }
  if (collected.noScenarios.length) {
    out.push('', 'Ticket không có kịch bản thử:');
    for (const n of collected.noScenarios) out.push(`  [ticket ${fmt(n.ticket)}] ${n.reason}`);
  }
  if (collected.withoutSection.length) {
    out.push('', `Ticket chưa có mục "Kịch bản thử": ${collected.withoutSection.map((x) => fmt(x.ticket)).join(', ')}`);
  }
  return out.join('\n');
}
