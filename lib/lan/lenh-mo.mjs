// Thân các lệnh-con mở làn của `bin/tf-lan.mjs`: kiem, duyet, nhan, xem, hoi, tra-loi.
// Mỗi lệnh là { options, run(ctx) } với ctx = { dir, feature, values, gio, toolPath }; run trả { exitCode, json, text }.
// Mã thoát: 0 được, 1 từ chối vì điều kiện chưa đạt, 2 gọi sai hoặc dữ liệu hỏng (ném UsageError).
import fs from 'node:fs';
import path from 'node:path';
import { CONFIG_FILE, DEFAULTS, resolveConfig } from '../config/index.mjs';
import { goalApprovalState, goalCardFingerprint } from '../tickets/muc-tieu.mjs';
import { findingLines, openFindings } from './dieu-kien.mjs';
import { UsageError } from './loi.mjs';
import { PAGE_FILE, parsePage, sizeOfWork } from './trang.mjs';
import { appendEvent, checkGio, foldEvents, measure, readLog, targetSecondsFor } from './trang-thai.mjs';
import { ensureLane } from './worktree.mjs';

/** Tên hai tệp lời giao trong thư mục tính năng. */
export const ASSIGNMENT_FILES = Object.freeze({ implementer: 'mot-lan.loi-giao-thuc-hien.md', reviewer: 'mot-lan.loi-giao-review.md' });

const ok = (text, json = {}) => ({ exitCode: 0, json: { ok: true, ...json, text }, text });
const refuse = (text, json = {}) => ({ exitCode: 1, json: { ok: false, ...json, text }, text });

const minutes = (seconds) => `${Number((seconds / 60).toFixed(1))} phút`;
const SIZE_NAMES = { nho: 'việc nhỏ', vua: 'việc vừa' };

export function readPage(dir) {
  const file = path.join(dir, PAGE_FILE);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new UsageError(`không có trang duyệt ${file}`);
  return fs.readFileSync(file, 'utf8');
}

function findRepoRoot(start) {
  let cur = path.resolve(start);
  for (;;) {
    if (fs.existsSync(path.join(cur, '.git'))) return cur;
    const parent = path.dirname(cur);
    if (parent === cur) return null;
    cur = parent;
  }
}

/** Gốc repo để đọc cấu hình: `--checkout-chinh`, hoặc repo chứa thư mục tính năng. */
export function repoRoot(dir, values) {
  if (values['checkout-chinh'] === undefined) return findRepoRoot(dir);
  const root = path.resolve(values['checkout-chinh']);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) throw new UsageError(`--checkout-chinh không phải thư mục: ${root}`);
  return root;
}

/** Cấu hình đã kiểm của repo; không có tệp cấu hình thì mặc định. Cấu hình sai thì ném UsageError. */
export function loadConfig(root) {
  const file = root === null ? null : path.join(root, CONFIG_FILE);
  if (file === null || !fs.existsSync(file)) return { ...DEFAULTS };
  const resolved = resolveConfig(fs.readFileSync(file, 'utf8'));
  if (resolved.errors?.length) throw new UsageError(`cấu hình ${file} sai: ${resolved.errors[0].field}: ${resolved.errors[0].message}`);
  return resolved.config;
}

/** Tình trạng duyệt của trang so với nhật ký: 'chua-duyet' | 'da-duyet' | 'da-doi'. */
export function approvalOf(pageText, state) {
  return goalApprovalState(pageText, state.dauVanTay === null ? null : JSON.stringify({ dauVanTay: state.dauVanTay }));
}

const formatErrors = (errors) => errors.map((e) => `- ${e}`).join('\n');

/** Nội dung lời giao: chỉ đường dẫn trang, worktree, nhánh, công cụ, lệnh test theo tệp và các cờ của repo mà agent phải theo. */
export function assignmentText({ role, pagePath, worktree, branch, toolPath, config }) {
  const repo = config.repo ?? {};
  const perFile = typeof config.submitTestCommand === 'string' && config.submitTestCommand.trim() !== '' ? config.submitTestCommand.trim() : null;
  const lines = [
    `# Lời giao làn: ${role === 'reviewer' ? 'reviewer' : 'agent thực hiện'}`,
    '',
    `- Trang duyệt (chỉ đọc): ${pagePath}`,
    `- Worktree: ${worktree}`,
    `- Nhánh: ${branch}`,
    `- Công cụ: node ${toolPath} <lệnh-con> <thư mục tính năng> (\`xem\` cho biết trạng thái để chạy tiếp)`,
    perFile === null
      ? `- Lệnh test theo tệp: repo chưa khai (\`submitTestCommand\`); chạy riêng các tệp test của mốc theo cách repo dùng${config.testCommand ? ` (lệnh test đầy đủ \`${config.testCommand}\`, không chạy trọn bộ)` : ''}`
      : `- Lệnh test theo tệp (chạy ở gốc worktree): \`${perFile} <tệp test của mốc>\``,
    `- Ghép code với tài liệu (\`repo.docCoupling\`): ${repo.docCoupling ? 'bật' : 'tắt'}${repo.docCoupling ? `; sửa tài liệu ghép ${repo.docUpdateTiming === 'cuoi-lo' ? 'ở cuối' : 'cùng commit'}` : ''}`,
    `- Cổng commit nhẹ (\`repo.lightCommitGate\`): ${repo.lightCommitGate ? 'bật, hook trên nhánh làn không chạy test và typecheck' : 'tắt'}`,
    `- Ngôn ngữ commit (\`language.commit\`): ${config.language?.commit ?? DEFAULTS.language.commit}`,
  ];
  return `${lines.join('\n')}\n`;
}

export const COMMANDS = {
  kiem: {
    summary: 'kiểm trang, in lỗi từng dòng',
    options: {},
    run({ dir }) {
      const page = parsePage(readPage(dir));
      if (!page.ok) return refuse(`Trang sai (${page.errors.length} lỗi):\n${formatErrors(page.errors)}`, { errors: page.errors });
      const size = sizeOfWork(page.milestones.length);
      return ok(`Trang hợp lệ: ${page.milestones.length} mốc (${SIZE_NAMES[size]}).`, { milestones: page.milestones.length, size });
    },
  },

  duyet: {
    summary: 'duyệt trang: ghi dấu vân tay và bắt đầu tính giờ',
    options: {},
    run({ dir, gio }) {
      const text = readPage(dir);
      const page = parsePage(text);
      if (!page.ok) return refuse(`Không duyệt, trang sai (${page.errors.length} lỗi):\n${formatErrors(page.errors)}`, { errors: page.errors });
      const state = foldEvents(readLog(dir));
      if (approvalOf(text, state) === 'da-duyet') return ok(`Trang đã duyệt và không đổi: không ghi gì (bắt đầu tính giờ ở ${state.batDau}).`, { changed: false, batDau: state.batDau });
      appendEvent(dir, { gio, loai: 'duyet', dauVanTay: goalCardFingerprint(text) });
      const batDau = foldEvents(readLog(dir)).batDau;
      return ok(`Đã duyệt trang (${page.milestones.length} mốc); bắt đầu tính giờ ở ${batDau}${batDau === gio ? '' : ' (giữ giờ bắt đầu cũ vì worktree đã mở)'}.`, { changed: true, batDau });
    },
  },

  nhan: {
    summary: 'mở worktree của làn rồi ghi lời giao cho agent thực hiện và reviewer',
    options: { 'checkout-chinh': { type: 'string' } },
    run({ dir, feature, values, gio, toolPath }) {
      if (values['checkout-chinh'] === undefined) throw new UsageError('thiếu --checkout-chinh <gốc>');
      const root = repoRoot(dir, values);
      const text = readPage(dir);
      const events = readLog(dir);
      const state = foldEvents(events);
      const approval = approvalOf(text, state);
      if (approval === 'chua-duyet') return refuse('Trang chưa duyệt: chạy `duyet` trước. Không tạo nhánh hay worktree.');
      if (approval === 'da-doi') return refuse('Trang đã đổi sau khi duyệt: duyệt lại bằng `duyet`. Không tạo nhánh hay worktree.');
      checkGio(events, gio);
      const config = loadConfig(root);
      const lane = ensureLane({ mainRoot: root, feature, targetBranch: config.targetBranch, depDirs: config.depDirs });
      if (!lane.ok) return refuse(lane.error);

      const files = {};
      for (const [role, name] of Object.entries(ASSIGNMENT_FILES)) {
        const file = path.join(dir, name);
        files[role] = file;
        if (!fs.existsSync(file)) {
          fs.writeFileSync(file, assignmentText({ role, pagePath: path.join(dir, PAGE_FILE), worktree: lane.worktree, branch: lane.branch, toolPath, config }));
        }
      }
      if (!state.daMo) appendEvent(dir, { gio, loai: 'nhan', nhanh: lane.branch, worktree: lane.worktree });
      const lines = [`Làn ${lane.action === 'da-co' ? 'đã có sẵn' : 'đã mở'}: ${lane.worktree} (nhánh ${lane.branch})`, `Lời giao agent thực hiện: ${files.implementer}`, `Lời giao reviewer: ${files.reviewer}`];
      return ok(lines.join('\n'), { action: lane.action, worktree: lane.worktree, branch: lane.branch, files });
    },
  },

  xem: {
    summary: 'in mốc xong, phần còn lại, phát hiện chưa xử lý, phút đã dùng, phút chờ và đích',
    options: { 'checkout-chinh': { type: 'string' } },
    run({ dir, values, gio }) {
      const text = readPage(dir);
      const events = readLog(dir);
      const state = foldEvents(events);
      if (state.batDau === null) return refuse('Làn chưa duyệt: chạy `duyet` trước.');
      const findings = openFindings(events);
      const page = parsePage(text);
      const config = loadConfig(repoRoot(dir, values));
      const codes = page.milestones.map((m) => m.code);
      const done = codes.filter((c) => state.mocXong.includes(c));
      const rest = codes.filter((c) => !state.mocXong.includes(c));
      const size = sizeOfWork(codes.length);
      const target = targetSecondsFor(size, config);
      const m = measure(state, gio, target ?? 0);
      const approval = approvalOf(text, state);
      const verdict = target === null ? 'chưa có đích (số mốc ngoài 1 đến 5)' : state.xong === null ? (m.withinTarget ? 'trong đích' : 'vượt đích') : m.withinTarget ? 'đạt' : 'trượt';
      const lines = [
        `Mốc xong: ${done.length}/${codes.length}${done.length ? ` (${done.join(', ')})` : ''}`,
        `Còn lại: ${rest.length ? rest.join(', ') : 'không'}`,
        `Phát hiện chưa xử lý: ${findings.length}`,
        ...findingLines(findings),
        `Đã dùng: ${minutes(m.usedSeconds)} (${m.usedSeconds} giây); chờ: ${minutes(m.waitSeconds)} (${m.waitSeconds} giây)`,
        `Đích: ${target === null ? 'không có' : `${minutes(target)} (${SIZE_NAMES[size]})`}: ${verdict}`,
      ];
      if (state.dangCho) lines.push(`Đang chờ người dùng trả lời: ${state.cau}`);
      if (approval === 'da-doi') lines.push('Cảnh báo: trang đã đổi sau khi duyệt.');
      return ok(lines.join('\n'), {
        approval,
        milestones: { total: codes.length, done, rest },
        findingsOpen: findings.length,
        findings,
        usedSeconds: m.usedSeconds,
        waitSeconds: m.waitSeconds,
        targetSeconds: target,
        size,
        withinTarget: target === null ? null : m.withinTarget,
        finished: state.xong !== null,
        waiting: state.dangCho,
      });
    },
  },

  hoi: {
    summary: 'mở khoảng chờ người dùng',
    options: { cau: { type: 'string' } },
    run({ dir, values, gio }) {
      if (typeof values.cau !== 'string' || values.cau.trim() === '') throw new UsageError('thiếu --cau "<câu hỏi>"');
      const state = foldEvents(readLog(dir));
      if (state.batDau === null) return refuse('Làn chưa duyệt: chưa có gì để hỏi.');
      if (state.dangCho) return refuse('Đang chờ người dùng trả lời câu trước: không mở thêm khoảng chờ.');
      appendEvent(dir, { gio, loai: 'hoi', cau: values.cau.trim() });
      return ok('Đã mở khoảng chờ người dùng.', { waitingSince: gio });
    },
  },

  'tra-loi': {
    summary: 'đóng khoảng chờ người dùng',
    options: { 'noi-dung': { type: 'string' } },
    run({ dir, values, gio }) {
      if (typeof values['noi-dung'] !== 'string' || values['noi-dung'].trim() === '') throw new UsageError('thiếu --noi-dung "<trả lời>"');
      const state = foldEvents(readLog(dir));
      if (!state.dangCho) return refuse('Không có khoảng chờ nào đang mở: không ghi gì.');
      appendEvent(dir, { gio, loai: 'tra-loi', noiDung: values['noi-dung'].trim() });
      return ok(`Đã đóng khoảng chờ (${Math.max(0, gio - state.choTu)} giây).`, { waitedSeconds: Math.max(0, gio - state.choTu) });
    },
  },
};
