// Lệnh `tf-lo.mjs giao-viec`: ba dạng lời giao việc. Chạy CLI như tiến trình con trên lô tạm và cấu hình tạm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const WORKTREE = '/tmp/gv-worktrees/lo-thu/03';
const LOT = 'lo/lo-thu';
const BRANCH = 'ticket/lo-thu/03';

/** Dựng repo tạm: `<repo>/.claude/ticket-flow.json`, `<repo>/.scratch/lo-thu/issues/03-viec.md`; trả đường dẫn. */
function makeRepo(t, { config, ticket, map, updatedMap, spec = '# spec\n' }) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-giao-viec-')));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  fs.mkdirSync(path.join(repo, '.git'));
  fs.mkdirSync(path.join(repo, '.claude'), { recursive: true });
  if (config !== undefined) fs.writeFileSync(path.join(repo, '.claude', 'ticket-flow.json'), JSON.stringify(config));
  const batch = path.join(repo, '.scratch', 'lo-thu', 'issues');
  fs.mkdirSync(batch, { recursive: true });
  const ticketFile = path.join(batch, '03-viec.md');
  fs.writeFileSync(ticketFile, ticket);
  if (spec !== null) fs.writeFileSync(path.join(repo, '.scratch', 'lo-thu', 'spec.md'), spec);
  if (map !== undefined) fs.writeFileSync(path.join(repo, 'ban-do.md'), map);
  if (updatedMap !== undefined) fs.writeFileSync(path.join(repo, '.scratch', 'lo-thu', 'ban-do-cap-nhat.md'), updatedMap);
  return { repo, ticketFile };
}

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, 'giao-viec', ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

const base = (form, ticketFile, extra = []) => [ticketFile, '--dang', form, '--worktree', WORKTREE, '--nhanh-lo', LOT, '--nhanh-ticket', BRANCH, ...extra];

// Ticket có hàng rào mã, khoảng trắng cuối dòng, tab và chữ có dấu: nguyên văn phải đi qua không đổi.
const TICKET = [
  '# 03: Việc thử lời giao việc',
  '',
  '**What to build:** Làm việc thử.  ',
  '',
  '**Blocked by:** None',
  '',
  '**Status:** ready-for-agent',
  '',
  '**Vùng chạm:** Lời giao việc, Công cụ đọc lô',
  '',
  '```sh',
  'echo "ví dụ"\t# có tab',
  '```',
  '',
  '- [ ] Tiêu chí một',
  '- [ ] Tiêu chí hai',
  '',
].join('\n');

const RESULT_BLOCK = '## Kết quả\n\n**Test:** BAO-CAO-CUA-AGENT-THUC-HIEN\n';

const FULL_CONFIG = {
  targetBranch: 'main',
  testCommand: 'npm run kiem-thu-rieng',
  language: { docs: 'vi', commit: 'en' },
  repo: {
    commitHook: true,
    hookChecks: ['npm run lint-rieng'],
    docCoupling: true,
    docCouplingRule: 'Sửa lib/** thì sửa docs/ghep.md',
    docUpdateTiming: 'cuoi-lo',
    webUi: true,
    astryx: true,
  },
};

// Bản đồ do gói lập: vùng "Lời giao việc" có lệnh test riêng; "Công cụ đọc lô" cũng có.
const MAP = [
  '# Bản đồ hệ thống',
  '**Commit:** 34580bc',
  '',
  '## Lời giao việc',
  '**Mô tả:** sinh lời giao việc',
  '**Đường dẫn:** lib/tickets/assignment.mjs',
  '**Tệp chính:** lib/tickets/assignment.mjs',
  '**Quy ước:** chỉ logic thuần',
  '**Lệnh test:** node --test test/VUNG-GIAO-VIEC.test.mjs',
  '',
  '## Công cụ đọc lô',
  '**Mô tả:** CLI',
  '**Đường dẫn:** bin/tf-lo.mjs',
  '**Tệp chính:** bin/tf-lo.mjs',
  '**Quy ước:** lệnh-con mới thêm vào COMMANDS',
  '**Lệnh test:** node --test test/VUNG-CONG-CU.test.mjs',
  '',
  '## Vùng không liên quan',
  '**Mô tả:** không dính',
  '**Đường dẫn:** skills/',
  '**Tệp chính:** skills/x.md',
  '**Quy ước:** KHONG-DUOC-TRICH',
  '**Lệnh test:** node --test test/KHONG-LIEN-QUAN.test.mjs',
  '',
].join('\n');

test('dạng thực hiện: nguyên văn ticket, đường dẫn tuyệt đối, worktree, hai nhánh, trường cấu hình', (t) => {
  const { ticketFile } = makeRepo(t, { config: FULL_CONFIG, ticket: TICKET });
  const r = run(base('thuc-hien', ticketFile));
  assert.equal(r.code, 0, r.err);
  assert.ok(r.out.includes(TICKET), 'nguyên văn tệp ticket phải có trong đầu ra, không đổi một ký tự');
  assert.ok(r.out.includes(ticketFile) && path.isAbsolute(ticketFile), 'đường dẫn tuyệt đối của tệp ticket');
  for (const v of [WORKTREE, LOT, BRANCH]) assert.ok(r.out.includes(v), `thiếu ${v}`);
  assert.ok(r.out.includes('npm run kiem-thu-rieng'), 'lệnh test');
  assert.match(r.out, /Hook commit[^\n]*: bật/);
  assert.ok(r.out.includes('npm run lint-rieng'), 'lệnh kiểm của hook');
  assert.ok(r.out.includes('Sửa lib/** thì sửa docs/ghep.md'), 'quy tắc tài liệu ghép nguyên văn');
  assert.match(r.out, /repo\.docUpdateTiming[^\n]*cuoi-lo/);
  assert.match(r.out, /Giao diện web[^\n]*bật; Astryx[^\n]*bật/);
  assert.ok(r.out.includes(path.join(PACKAGE_ROOT, 'docs', 'quy-tac-giao-dien.md')), 'repo có giao diện web thì chỉ tới bộ quy tắc giao diện');
  assert.ok(r.out.includes(path.join(path.dirname(path.dirname(ticketFile)), 'spec.md')), 'đường dẫn tuyệt đối của spec');
  assert.match(r.out, /Tài liệu cần cập nhật/, 'chế độ cuối lô dặn báo mục tài liệu cần cập nhật');
});

test('dạng thực hiện: cấu hình tắt thì không dặn Astryx, giao diện web hay sửa tài liệu cùng commit', (t) => {
  const { ticketFile } = makeRepo(t, { config: { targetBranch: 'main' }, ticket: TICKET });
  const r = run(base('thuc-hien', ticketFile));
  assert.equal(r.code, 0, r.err);
  assert.ok(r.out.includes(TICKET));
  assert.match(r.out, /Hook commit[^\n]*: tắt/);
  assert.match(r.out, /không có lệnh kiểm của hook/);
  assert.match(r.out, /không khai \(tự chọn test liên quan/);
  assert.doesNotMatch(r.out, /quy-tac-giao-dien/);
  assert.doesNotMatch(r.out, /Repo dùng Astryx/);
  assert.doesNotMatch(r.out, /Tài liệu cần cập nhật/);
});

test('dạng thực hiện: ghép tài liệu cùng commit thì dặn sửa tài liệu trong cùng commit', (t) => {
  const config = { targetBranch: 'main', repo: { docCoupling: true, docUpdateTiming: 'cung-commit' } };
  const { ticketFile } = makeRepo(t, { config, ticket: TICKET });
  const r = run(base('thuc-hien', ticketFile));
  assert.match(r.out, /cập nhật trong cùng commit/);
  assert.doesNotMatch(r.out, /KHÔNG sửa tài liệu ghép/);
});

test('dạng thực hiện: không có cấu hình thì dùng mặc định và nói rõ', (t) => {
  const { ticketFile } = makeRepo(t, { ticket: TICKET });
  const r = run(base('thuc-hien', ticketFile));
  assert.equal(r.code, 0, r.err);
  assert.ok(r.out.includes(TICKET));
  assert.match(r.out, /dùng giá trị mặc định/);
});

test('dạng thực hiện: cấu hình sai ở bất kỳ trường nào thì thoát 2, không in lời giao việc', (t) => {
  const { ticketFile } = makeRepo(t, { config: { targetBranch: 'main', maxFixAttempts: 'ba' }, ticket: TICKET });
  const r = run(base('thuc-hien', ticketFile));
  assert.equal(r.code, 2);
  assert.match(r.err, /maxFixAttempts/);
  assert.equal(r.out, '');
});

test('ticket đang chạy song song được liệt kê kèm worktree; tham số sai thì thoát 2', (t) => {
  const { ticketFile } = makeRepo(t, { config: FULL_CONFIG, ticket: TICKET });
  const ok = run(base('thuc-hien', ticketFile, ['--chay-song-song', '06=/tmp/gv-worktrees/lo-thu/06', '--chay-song-song', '05=/tmp/gv-worktrees/lo-thu/05']));
  assert.equal(ok.code, 0, ok.err);
  assert.ok(ok.out.includes('- 06: worktree /tmp/gv-worktrees/lo-thu/06'));
  assert.ok(ok.out.includes('- 05: worktree /tmp/gv-worktrees/lo-thu/05'));
  const none = run(base('thuc-hien', ticketFile));
  assert.match(none.out, /Không có ticket nào đang chạy song song/);
  for (const bad of ['06', '=/abs/path', '06=tuong-doi/06', '06=']) {
    const r = run(base('thuc-hien', ticketFile, ['--chay-song-song', bad]));
    assert.equal(r.code, 2, bad);
    assert.equal(r.out, '');
  }
});

test('dạng review: đường dẫn tệp ticket gốc, quy tắc tài liệu ghép, cờ giao diện, lệnh xem thay đổi giữa hai nhánh', (t) => {
  const { ticketFile } = makeRepo(t, { config: FULL_CONFIG, ticket: TICKET });
  const r = run(base('review', ticketFile));
  assert.equal(r.code, 0, r.err);
  assert.ok(r.out.includes(ticketFile), 'đường dẫn tệp ticket gốc');
  assert.ok(r.out.includes('Sửa lib/** thì sửa docs/ghep.md'));
  assert.match(r.out, /Giao diện web[^\n]*bật; Astryx[^\n]*bật/);
  assert.ok(r.out.includes(`git -C "${WORKTREE}" diff "${LOT}...${BRANCH}"`), 'lệnh xem thay đổi ba chấm giữa nhánh lô và nhánh ticket');
  assert.ok(!r.out.includes(`diff "${LOT}..${BRANCH}"`), 'không dùng diff hai chấm');
  assert.ok(r.out.includes(TICKET), 'ticket nguyên văn khi chưa có mục kết quả');
  assert.match(r.out, /đối chiếu mọi con số, tên/);
  assert.doesNotMatch(r.out, /npm run kiem-thu-rieng/, 'review không được đưa lệnh test đầy đủ');
});

test('dạng review: không có tham số nào đưa báo cáo của agent thực hiện vào', (t) => {
  const { ticketFile } = makeRepo(t, { config: FULL_CONFIG, ticket: TICKET });
  for (const extra of [['--bao-cao', 'BAO-CAO'], ['--trich-them', 'X'], ['--chay-song-song', '06=/abs/06'], ['--ly-do-truot', 'X'], ['--ban-do', ticketFile]]) {
    const r = run(base('review', ticketFile, extra));
    assert.equal(r.code, 2, extra.join(' '));
    assert.equal(r.out, '');
    assert.ok(!r.out.includes('BAO-CAO'));
  }
  const help = spawnSync(process.execPath, [CLI, '--help'], { encoding: 'utf8' }).stdout;
  const usage = help.split('\n').find((l) => l.trim().startsWith('giao-viec '));
  assert.ok(usage && !/bao-cao/.test(usage), 'cách dùng không nêu tham số báo cáo');
});

test('dạng review: mục "## Kết quả" do người điều phối ghi (có thể mang báo cáo của agent thực hiện) bị bỏ, phần còn lại nguyên văn', (t) => {
  const withResult = `${TICKET}\n${RESULT_BLOCK}`;
  const { ticketFile } = makeRepo(t, { config: FULL_CONFIG, ticket: withResult });
  const review = run(base('review', ticketFile));
  assert.equal(review.code, 0, review.err);
  assert.ok(!review.out.includes('BAO-CAO-CUA-AGENT-THUC-HIEN'));
  assert.ok(review.out.includes(TICKET));
  const impl = run(base('thuc-hien', ticketFile));
  assert.ok(impl.out.includes(withResult), 'dạng thực hiện giữ nguyên văn toàn bộ tệp');
});

test('dạng sửa lại: thiếu hoặc trống lý do trượt thì thoát lỗi', (t) => {
  const { ticketFile } = makeRepo(t, { config: FULL_CONFIG, ticket: TICKET });
  for (const extra of [[], ['--ly-do-truot', ''], ['--ly-do-truot', '  \n ']]) {
    const r = run(base('sua-lai', ticketFile, extra));
    assert.equal(r.code, 2, JSON.stringify(extra));
    assert.equal(r.out, '');
    assert.match(r.err, /ly-do-truot/);
  }
});

test('dạng sửa lại: lý do trượt xuất hiện nguyên văn trong một khối riêng; dạng khác không nhận lý do', (t) => {
  const { ticketFile } = makeRepo(t, { config: FULL_CONFIG, ticket: TICKET });
  const reason = 'Lỗi phải sửa:\n- tests/a.test.mjs dòng 12: đỏ\n```\nAssertionError: 1 !== 2\n```\n  thụt lề giữ nguyên';
  const r = run(base('sua-lai', ticketFile, ['--ly-do-truot', reason]));
  assert.equal(r.code, 0, r.err);
  assert.ok(r.out.includes(reason), 'lý do nguyên văn');
  const heading = r.out.indexOf('## Lý do trượt (nguyên văn)');
  const begin = r.out.indexOf('BẮT ĐẦU LÝ DO TRƯỢT');
  const end = r.out.indexOf('HẾT LÝ DO TRƯỢT');
  assert.ok(heading >= 0 && heading < begin && begin < r.out.indexOf(reason) && r.out.indexOf(reason) < end, 'lý do nằm trong khối có đề mục và dấu đánh dấu riêng');
  assert.ok(r.out.includes(TICKET), 'vẫn có nguyên văn ticket');
  assert.match(r.out, /LƯỢT SỬA LẠI/);
  assert.match(r.out, /commit MỚI/);
  for (const form of ['thuc-hien', 'review']) {
    const other = run(base(form, ticketFile, ['--ly-do-truot', 'x']));
    assert.equal(other.code, 2, form);
  }
});

test('phần trích bản đồ riêng đưa qua --trich-them nằm trong khối đánh dấu là phần người điều phối thêm', (t) => {
  const { ticketFile } = makeRepo(t, { config: FULL_CONFIG, ticket: TICKET });
  const excerpt = '## Vùng riêng\n**Lệnh test:** make test-rieng\n  thụt lề';
  const r = run(base('thuc-hien', ticketFile, ['--trich-them', excerpt]));
  assert.equal(r.code, 0, r.err);
  const heading = r.out.indexOf('## Phần người điều phối thêm');
  const begin = r.out.indexOf('BẮT ĐẦU PHẦN NGƯỜI ĐIỀU PHỐI THÊM');
  const end = r.out.indexOf('HẾT PHẦN NGƯỜI ĐIỀU PHỐI THÊM');
  const at = r.out.indexOf(excerpt);
  assert.ok(heading >= 0 && heading < begin && begin < at && at < end, 'phần trích nằm trong khối được đánh dấu');
  // Không truyền thì không có khối.
  const none = run(base('thuc-hien', ticketFile));
  assert.doesNotMatch(none.out, /Phần người điều phối thêm/);
  // Dạng sửa lại cũng nhận.
  const fix = run(base('sua-lai', ticketFile, ['--ly-do-truot', 'x', '--trich-them', excerpt]));
  assert.ok(fix.out.includes(excerpt));
});

test('bản đồ do gói lập và ticket khai vùng: phần trích theo vùng tự có, vùng khác không bị trích', (t) => {
  const config = { ...FULL_CONFIG, repo: { ...FULL_CONFIG.repo, systemMap: 'ban-do.md' } };
  const { ticketFile } = makeRepo(t, { config, ticket: TICKET, map: MAP });
  const r = run(base('thuc-hien', ticketFile));
  assert.equal(r.code, 0, r.err);
  assert.ok(r.out.includes('node --test test/VUNG-GIAO-VIEC.test.mjs'));
  assert.ok(r.out.includes('node --test test/VUNG-CONG-CU.test.mjs'));
  assert.ok(r.out.includes('lệnh-con mới thêm vào COMMANDS'), 'đủ quy ước của vùng');
  assert.ok(r.out.includes('commit 34580bc'));
  assert.ok(!r.out.includes('KHONG-DUOC-TRICH'), 'vùng ticket không khai không được trích');
  assert.doesNotMatch(r.out, /Phần người điều phối thêm/, 'phần trích tự động không nằm trong khối người điều phối thêm');
  assert.match(r.out, /Lệnh test" của vùng/, 'dặn xác định test liên quan bằng lệnh test của vùng');
});

test('bản đồ cập nhật cạnh lô thắng bản đồ trong repo; --ban-do thắng cả hai', (t) => {
  const config = { ...FULL_CONFIG, repo: { ...FULL_CONFIG.repo, systemMap: 'ban-do.md' } };
  const updated = MAP.replace('VUNG-GIAO-VIEC', 'BAN-DO-CAP-NHAT');
  const { repo, ticketFile } = makeRepo(t, { config, ticket: TICKET, map: MAP, updatedMap: updated });
  const a = run(base('thuc-hien', ticketFile, ['--repo', repo]));
  assert.ok(a.out.includes('BAN-DO-CAP-NHAT') && !a.out.includes('VUNG-GIAO-VIEC'));
  const explicit = path.join(repo, 'ban-do-khac.md');
  fs.writeFileSync(explicit, MAP.replace('VUNG-GIAO-VIEC', 'BAN-DO-THAM-SO'));
  const b = run(base('thuc-hien', ticketFile, ['--repo', repo, '--ban-do', explicit]));
  assert.ok(b.out.includes('BAN-DO-THAM-SO') && !b.out.includes('BAN-DO-CAP-NHAT'));
  const missing = run(base('thuc-hien', ticketFile, ['--repo', repo, '--ban-do', path.join(repo, 'khong-co.md')]));
  assert.equal(missing.code, 2);
});

test('không có phần trích: ticket không khai vùng, vùng không có trong bản đồ, bản đồ riêng của repo, repo không có bản đồ', (t) => {
  const config = { ...FULL_CONFIG, repo: { ...FULL_CONFIG.repo, systemMap: 'ban-do.md' } };
  const noAreas = TICKET.replace('**Vùng chạm:** Lời giao việc, Công cụ đọc lô\n\n', '');
  const a = makeRepo(t, { config, ticket: noAreas, map: MAP });
  const rNoAreas = run(base('thuc-hien', a.ticketFile, ['--repo', a.repo]));
  assert.match(rNoAreas.out, /Không có phần trích bản đồ: ticket không khai vùng chạm/);
  assert.ok(!rNoAreas.out.includes('VUNG-GIAO-VIEC'));

  const unknown = TICKET.replace('Lời giao việc, Công cụ đọc lô', 'Vùng chưa từng có');
  const b = makeRepo(t, { config, ticket: unknown, map: MAP });
  const rUnknown = run(base('thuc-hien', b.ticketFile, ['--repo', b.repo]));
  assert.match(rUnknown.out, /chưa có trong bản đồ: Vùng chưa từng có/);

  const c = makeRepo(t, { config, ticket: TICKET, map: '# Kiến trúc\nBản đồ viết tay không có dòng commit.\n' });
  const rOwn = run(base('thuc-hien', c.ticketFile, ['--repo', c.repo]));
  assert.match(rOwn.out, /không do gói lập/);
  assert.match(rOwn.out, /Phần người điều phối thêm|khối "Phần người điều phối thêm"/);
  assert.doesNotMatch(rOwn.out, /Lệnh test:\*\*/);

  const d = makeRepo(t, { config: FULL_CONFIG, ticket: TICKET });
  const rNone = run(base('thuc-hien', d.ticketFile, ['--repo', d.repo]));
  assert.match(rNone.out, /Không có phần trích bản đồ: repo không có bản đồ hệ thống/);
});

test('tệp ticket không tồn tại hoặc tham số thiếu/sai thì thoát 2 (gọi sai), không in lời giao việc', (t) => {
  const { ticketFile } = makeRepo(t, { config: FULL_CONFIG, ticket: TICKET });
  const missing = run(base('thuc-hien', path.join(path.dirname(ticketFile), '99-khong-co.md')));
  assert.equal(missing.code, 2);
  assert.equal(missing.out, '');
  assert.match(missing.err, /Không phải tệp/);
  const cases = [
    ['thiếu --dang', [ticketFile, '--worktree', WORKTREE, '--nhanh-lo', LOT, '--nhanh-ticket', BRANCH]],
    ['dạng lạ', base('lam-bua', ticketFile)],
    ['thiếu --worktree', [ticketFile, '--dang', 'thuc-hien', '--nhanh-lo', LOT, '--nhanh-ticket', BRANCH]],
    ['worktree tương đối', [ticketFile, '--dang', 'thuc-hien', '--worktree', 'tuong/doi', '--nhanh-lo', LOT, '--nhanh-ticket', BRANCH]],
    ['worktree có ..', [ticketFile, '--dang', 'thuc-hien', '--worktree', '/a/../b', '--nhanh-lo', LOT, '--nhanh-ticket', BRANCH]],
    ['thiếu nhánh lô', [ticketFile, '--dang', 'thuc-hien', '--worktree', WORKTREE, '--nhanh-ticket', BRANCH]],
    ['thiếu nhánh ticket', [ticketFile, '--dang', 'thuc-hien', '--worktree', WORKTREE, '--nhanh-lo', LOT]],
    ['nhánh ticket trống', [ticketFile, '--dang', 'thuc-hien', '--worktree', WORKTREE, '--nhanh-lo', LOT, '--nhanh-ticket', ' ']],
  ];
  for (const [name, args] of cases) {
    const r = run(args);
    assert.equal(r.code, 2, name);
    assert.equal(r.out, '', name);
  }
});

test('--json trả văn bản lời giao việc; cùng đầu vào cho cùng đầu ra (không đọc đồng hồ)', (t) => {
  const { ticketFile } = makeRepo(t, { config: FULL_CONFIG, ticket: TICKET });
  const a = run(base('thuc-hien', ticketFile));
  const b = run(base('thuc-hien', ticketFile));
  assert.equal(a.out, b.out);
  const j = run(base('thuc-hien', ticketFile, ['--json']));
  const parsed = JSON.parse(j.out);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.form, 'thuc-hien');
  assert.equal(parsed.ticket, ticketFile);
  assert.equal(`${parsed.text}\n`, a.out);
});

test('tệp ticket có kiểu xuống dòng CRLF và không có dòng cuối vẫn đi nguyên văn', (t) => {
  const crlf = TICKET.replace(/\n/g, '\r\n').replace(/\r\n$/, '');
  const { ticketFile } = makeRepo(t, { config: FULL_CONFIG, ticket: crlf });
  const r = run(base('thuc-hien', ticketFile));
  assert.equal(r.code, 0, r.err);
  assert.ok(r.out.includes(crlf));
});
