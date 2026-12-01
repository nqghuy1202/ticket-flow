// Phát hiện agent treo: agent nào đang im lặng quá ngưỡng và cần được hỏi lại.
// Logic thuần: mọi thời điểm là epoch giây (số nguyên không âm) do người gọi truyền vào; module không xem đồng hồ,
// không gọi git và không đụng đĩa.
//
// Quy tắc:
//   im lặng = bây-giờ − hoạt-động-gần-nhất
//   cần hỏi lại khi im lặng > ngưỡng (đúng bằng ngưỡng KHÔNG tính)
//     VÀ chưa được hỏi trong lần im lặng này, tức không có "đã-hỏi-lúc" hoặc đã-hỏi-lúc < hoạt-động-gần-nhất.
//   Agent có hoạt động mới sau lần hỏi thì được tính lại từ đầu (đã-hỏi-lúc < hoạt-động-gần-nhất).
import { foldLabel } from './ticket.mjs';

const isEpoch = (v) => Number.isSafeInteger(v) && v >= 0;

/**
 * Kiểm đầu vào của phát hiện treo; trả danh sách lý do lỗi (rỗng nếu hợp lệ).
 * @param {{ now: number, agents: { name: string, lastActivityAt: number, askedAt?: number | null }[], thresholdSeconds: number }} input
 * @returns {string[]}
 */
export function validateSilenceInput(input) {
  const errors = [];
  const { now, agents, thresholdSeconds } = input ?? {};
  const nowOk = isEpoch(now);
  if (!nowOk) errors.push(`thời điểm hiện tại phải là số giây epoch nguyên từ 0 trở lên: ${JSON.stringify(now)}`);
  if (!(Number.isSafeInteger(thresholdSeconds) && thresholdSeconds > 0)) {
    errors.push(`ngưỡng im lặng phải là số nguyên giây từ 1 trở lên: ${JSON.stringify(thresholdSeconds)}`);
  }
  if (!Array.isArray(agents) || agents.length === 0) {
    errors.push('cần ít nhất một agent');
    return errors;
  }
  const seen = new Set();
  for (const agent of agents) {
    const name = typeof agent?.name === 'string' ? agent.name.trim() : '';
    if (name === '') {
      errors.push('tên agent không được trống');
      continue;
    }
    const key = foldLabel(name);
    if (seen.has(key)) errors.push(`tên agent bị trùng: ${name}`);
    seen.add(key);
    const last = agent.lastActivityAt;
    if (!isEpoch(last)) {
      errors.push(`hoạt động gần nhất của ${name} phải là số giây epoch nguyên từ 0 trở lên: ${JSON.stringify(last)}`);
    } else if (nowOk && last > now) {
      errors.push(`hoạt động gần nhất của ${name} (${last}) nằm sau thời điểm hiện tại (${now})`);
    }
    const asked = agent.askedAt;
    if (asked !== undefined && asked !== null) {
      if (!isEpoch(asked)) {
        errors.push(`thời điểm đã hỏi lại của ${name} phải là số giây epoch nguyên từ 0 trở lên: ${JSON.stringify(asked)}`);
      } else if (nowOk && asked > now) {
        errors.push(`thời điểm đã hỏi lại của ${name} (${asked}) nằm sau thời điểm hiện tại (${now})`);
      }
    }
  }
  return errors;
}

/**
 * Tìm agent đang im lặng quá ngưỡng và chưa được hỏi trong lần im lặng này.
 * @param {{ now: number, agents: { name: string, lastActivityAt: number, askedAt?: number | null }[], thresholdSeconds: number }} input
 * @returns {{ ok: true, now: number, thresholdSeconds: number,
 *     agents: { name: string, silentSeconds: number, askedAt: number | null, needsAsk: boolean }[],
 *     ask: { name: string, silentSeconds: number }[] }
 *   | { ok: false, errors: string[] }}
 */
export function silentAgents(input) {
  const errors = validateSilenceInput(input);
  if (errors.length > 0) return { ok: false, errors };
  const { now, thresholdSeconds } = input;
  const agents = input.agents.map((a) => {
    const silentSeconds = now - a.lastActivityAt;
    const askedAt = a.askedAt ?? null;
    const alreadyAsked = askedAt !== null && askedAt >= a.lastActivityAt;
    return { name: a.name.trim(), silentSeconds, askedAt, needsAsk: silentSeconds > thresholdSeconds && !alreadyAsked };
  });
  const ask = agents.filter((a) => a.needsAsk).map(({ name, silentSeconds }) => ({ name, silentSeconds }));
  return { ok: true, now, thresholdSeconds, agents, ask };
}

/** Kết quả ở dạng chữ: liệt kê agent cần hỏi lại, hoặc nói không agent nào cần. */
export function formatSilence(result, { thresholdSource } = {}) {
  const source = thresholdSource ? ` (${thresholdSource})` : '';
  const head = `Ngưỡng im lặng ${result.thresholdSeconds} giây${source}; đã xét ${result.agents.length} agent.`;
  if (result.ask.length === 0) return `${head}\nKhông agent nào cần hỏi lại.`;
  return [head, 'Agent cần hỏi lại:', ...result.ask.map((a) => `- ${a.name}: im lặng ${a.silentSeconds} giây`)].join('\n');
}
