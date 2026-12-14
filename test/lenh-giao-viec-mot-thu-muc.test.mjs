// Lời giao việc một thư mục, bỏ số song song: `giao-viec` và `frontier` của `bin/tf-lo.mjs`.
// Chạy CLI thật như tiến trình con trên repo tạm và lô tạm; không mạng, không git, không đồng hồ.
// Nhóm "khoá hiện trạng" xanh trước và sau thay đổi; nhóm còn lại đỏ khi chưa có thay đổi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const WORKTREE = '/tmp/gv-mot/lo-thu';
const LOT = 'lo/lo-thu';
const BRANCH = 'ticket/lo-thu/03';

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

const TICKET = [
  '# 03: Việc thử',
  '',
  '**What to build:** Làm việc thử.',
  '',
  '**Blocked by:** None',
  '',
  '**Status:** ready-for-agent',
  '',
  '**Vùng chạm:** Lời giao việc',
  '',
  '- [ ] Tiêu chí một',
  '',
].join('\n');
const RESULT_BLOCK = '## Kết quả\n\n**Test:** BAO-CAO-CUA-AGENT-THUC-HIEN\n';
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
].join('\n');

/** Repo tạm: cấu hình, lô `lo-thu` với ticket 03, spec, bản đồ cập nhật. Trả { repo, issues, ticketFile }. */
function makeRepo(t, { config, ticket = TICKET } = {}) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-mot-thu-muc-')));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  fs.mkdirSync(path.join(repo, '.git'));
  fs.mkdirSync(path.join(repo, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(repo, '.claude', 'ticket-flow.json'), JSON.stringify(config ?? { targetBranch: 'main', testCommand: 'npm run kiem-rieng' }));
  const issues = path.join(repo, '.scratch', 'lo-thu', 'issues');
  fs.mkdirSync(issues, { recursive: true });
  const ticketFile = path.join(issues, '03-viec.md');
  fs.writeFileSync(ticketFile, ticket);
  fs.writeFileSync(path.join(repo, '.scratch', 'lo-thu', 'spec.md'), '# spec\n');
  fs.writeFileSync(path.join(repo, '.scratch', 'lo-thu', 'ban-do-cap-nhat.md'), MAP);
  return { repo, issues, ticketFile };
}

const assign = (form, ticketFile, extra = []) =>
  run(['giao-viec', ticketFile, '--dang', form, '--worktree', WORKTREE, '--nhanh-lo', LOT, '--nhanh-ticket', BRANCH, ...extra]);
const REASON = ['--ly-do-truot', 'LY-DO-TRUOT-NGUYEN-VAN'];
const FORMS = [['thuc-hien', []], ['review', []], ['sua-lai', REASON]];

// ---- Khoá hiện trạng (xanh trước và sau) ----

test('khoá: ba dạng vẫn chứa nguyên văn ticket (review bỏ mục kết quả), đường dẫn tuyệt đối của ticket và spec, cấu hình, phần trích bản đồ', (t) => {
  const { ticketFile } = makeRepo(t);
  const spec = path.join(path.dirname(path.dirname(ticketFile)), 'spec.md');
  for (const [form, extra] of FORMS) {
    const withResult = TICKET + '\n' + RESULT_BLOCK;
    fs.writeFileSync(ticketFile, withResult);
    const r = assign(form, ticketFile, extra);
    assert.equal(r.code, 0, `${form}: ${r.err}`);
    assert.ok(r.out.includes(ticketFile), `${form}: đường dẫn ticket`);
    assert.ok(r.out.includes(TICKET.trimEnd()), `${form}: nguyên văn ticket`);
    if (form === 'review') {
      assert.ok(!r.out.includes('BAO-CAO-CUA-AGENT-THUC-HIEN'), 'review bỏ mục kết quả');
    } else {
      assert.ok(r.out.includes('BAO-CAO-CUA-AGENT-THUC-HIEN'), `${form}: giữ mục kết quả`);
      assert.ok(r.out.includes(spec), `${form}: spec`);
      assert.ok(r.out.includes('npm run kiem-rieng'), `${form}: lệnh test`);
      assert.ok(r.out.includes('node --test test/VUNG-GIAO-VIEC.test.mjs'), `${form}: phần trích bản đồ`);
    }
  }
});

test('khoá: dạng sửa lại có mục lý do trượt nguyên văn; lệnh-con vẫn thoát 2 khi ticket không đọc được hay thiếu thông tin', (t) => {
  const { ticketFile, issues } = makeRepo(t);
  const r = assign('sua-lai', ticketFile, REASON);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /## Lý do trượt \(nguyên văn\)/);
  assert.ok(r.out.includes('LY-DO-TRUOT-NGUYEN-VAN'));
  const missing = assign('thuc-hien', path.join(issues, '99-khong-co.md'));
  assert.equal(missing.code, 2);
  assert.equal(missing.out, '');
  const noReason = assign('sua-lai', ticketFile);
  assert.equal(noReason.code, 2);
  assert.equal(noReason.out, '');
});

function lot(t, specs) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-frontier-mot-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [n, { status = 'ready-for-agent', blocked = 'None', areas = '' }] of Object.entries(specs)) {
    fs.writeFileSync(
      path.join(dir, `${n}-t.md`),
      `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** ${blocked}\n\n**Status:** ${status}\n\n${areas ? `**Vùng chạm:** ${areas}\n\n` : ''}- [ ] một\n`,
    );
  }
  return dir;
}
const front = (dir) => {
  const r = run(['frontier', dir, '--json']);
  assert.equal(r.code, 0, r.out + r.err);
  return JSON.parse(r.out);
};
const nums = (list) => list.map((x) => x.number);

test('khoá: frontier vẫn xếp theo vùng, báo ticket nên ghi bị chặn và lô đã xong', (t) => {
  const byArea = lot(t, { '01': { status: 'dang-chay', areas: 'A' }, '02': { areas: 'A' } });
  const a = front(byArea);
  assert.deepEqual(nums(a.frontier), []);
  assert.deepEqual(nums(a.held), [2]);
  const broken = lot(t, { '01': { status: 'hong' }, '02': { blocked: '01' } });
  assert.deepEqual(nums(front(broken).markBlocked), [2]);
  const finished = lot(t, { '01': { status: 'dat' } });
  assert.equal(front(finished).done, true);
});

// ---- Hành vi mới (đỏ khi chưa có thay đổi) ----

const TYPECHECK_CONFIG = { targetBranch: 'main', testCommand: 'npm run kiem-rieng', typecheckCommand: 'npm run tc-rieng' };

function addFact(issues, ticketRef, text) {
  const r = run(['su-kien-them', issues, '--ticket', ticketRef, '--su-kien', text]);
  assert.equal(r.code, 0, r.out + r.err);
}

test('dạng thực hiện và sửa lại: không còn bước gộp nhánh lô, không còn mục ticket song song', (t) => {
  const { ticketFile } = makeRepo(t);
  for (const [form, extra] of [['thuc-hien', []], ['sua-lai', REASON]]) {
    const r = assign(form, ticketFile, extra);
    assert.equal(r.code, 0, r.err);
    assert.doesNotMatch(r.out, /gộp nhánh lô/i, `${form}: không dặn gộp nhánh lô`);
    assert.doesNotMatch(r.out, /kéo nhánh lô/i, `${form}: không dặn kéo nhánh lô`);
    assert.doesNotMatch(r.out, /Ticket đang chạy song song/, `${form}: không có mục song song`);
    assert.doesNotMatch(r.out, /chạy song song/, `${form}: không nhắc song song`);
  }
});

test('dạng thực hiện và sửa lại: luật thời hạn 600000 ms, cấm vòng chờ, không chạy lint và toàn bộ test', (t) => {
  const { ticketFile } = makeRepo(t);
  for (const [form, extra] of [['thuc-hien', []], ['sua-lai', REASON]]) {
    const r = assign(form, ticketFile, extra);
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /600000 ms/, `${form}: thời hạn`);
    assert.match(r.out, /lệnh commit/, `${form}: lệnh commit`);
    for (const word of ['sleep', 'pgrep']) assert.ok(r.out.includes(`\`${word}\``), `${form}: cấm ${word}`);
    assert.match(r.out, /không chạy lint/i, `${form}: không chạy lint`);
    assert.match(r.out, /toàn bộ bộ test/, `${form}: không chạy toàn bộ test`);
  }
});

test('lệnh typecheck của cấu hình được in đúng lệnh, chạy đúng một lần ngay trước commit; cấu hình trống thì bỏ câu', (t) => {
  const withTc = makeRepo(t, { config: TYPECHECK_CONFIG });
  for (const [form, extra] of [['thuc-hien', []], ['sua-lai', REASON]]) {
    const r = assign(form, withTc.ticketFile, extra);
    assert.equal(r.code, 0, r.err);
    assert.ok(r.out.includes('`npm run tc-rieng`'), `${form}: lệnh typecheck`);
    assert.match(r.out, /typecheck[^\n]*đúng một lần[^\n]*trước/, `${form}: đúng một lần trước commit`);
  }
  const without = makeRepo(t);
  const r = assign('thuc-hien', without.ticketFile);
  // Dòng báo cáo cố định `Lệnh nặng đã chạy: test … lần, typecheck … lần` luôn có; chỉ soát phần còn lại.
  assert.doesNotMatch(r.out.replace(/`Lệnh nặng đã chạy:[^`]*`/g, ''), /typecheck/i);
});

test('mục sự kiện đã xác nhận lấy từ sổ của repo: chỉ sự kiện đã xác nhận; không có thì bỏ mục', (t) => {
  const { ticketFile, issues } = makeRepo(t);
  const empty = assign('thuc-hien', ticketFile);
  assert.doesNotMatch(empty.out, /Sự kiện đã xác nhận/);
  addFact(issues, 'lo-thu/01', 'SU-KIEN-DA-XAC-NHAN');
  addFact(issues, 'lo-thu/02', 'SU-KIEN-DA-XAC-NHAN');
  addFact(issues, 'lo-thu/01', 'SU-KIEN-CHO-XAC-NHAN');
  for (const [form, extra] of [['thuc-hien', []], ['sua-lai', REASON]]) {
    const r = assign(form, ticketFile, extra);
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /## Sự kiện đã xác nhận/, `${form}: có mục`);
    assert.ok(r.out.includes('SU-KIEN-DA-XAC-NHAN'), `${form}: sự kiện đã xác nhận`);
    assert.ok(!r.out.includes('SU-KIEN-CHO-XAC-NHAN'), `${form}: không đưa sự kiện chờ xác nhận`);
  }
  const review = assign('review', ticketFile);
  assert.ok(!review.out.includes('SU-KIEN-DA-XAC-NHAN'), 'review không có mục sự kiện');
});

test('dạng review: chạy test liên quan ngay trong thư mục lô, chỉ đọc, không còn bản sao tạm', (t) => {
  const { ticketFile } = makeRepo(t);
  const r = assign('review', ticketFile);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /test liên quan ngay trong thư mục lô/);
  assert.match(r.out, /chỉ đọc/i);
  assert.doesNotMatch(r.out, /thư mục tạm/);
  assert.doesNotMatch(r.out, /bản sao/);
});

test('tham số số song song cũ thoát 2 kèm lời báo đã bỏ, không in gì ra stdout', (t) => {
  const { ticketFile, issues } = makeRepo(t);
  const a = assign('thuc-hien', ticketFile, ['--chay-song-song', '06=/tmp/x/06']);
  assert.equal(a.code, 2);
  assert.equal(a.out, '');
  assert.match(a.err.split('\n\n')[0], /--chay-song-song đã bỏ khỏi lệnh-con giao-viec/);
  const b = run(['frontier', issues, '--song-song', '3']);
  assert.equal(b.code, 2);
  assert.equal(b.out, '');
  assert.match(b.err.split('\n\n')[0], /--song-song đã bỏ khỏi lệnh-con frontier/);
  const c = run(['frontier', issues, '--song-song=2']);
  assert.equal(c.code, 2);
  assert.match(c.err.split('\n\n')[0], /--song-song đã bỏ/);
});

test('frontier giao từng ticket một: tối đa một ticket khi chưa có ticket chạy, không ticket nào khi đã có', (t) => {
  const idle = lot(t, { '01': { areas: 'A' }, '02': { areas: 'B' }, '03': {} });
  const a = front(idle);
  assert.deepEqual(nums(a.frontier), [1]);
  assert.deepEqual(nums(a.runnable), [1, 2, 3]);
  const busy = lot(t, { '01': { status: 'dang-chay', areas: 'A' }, '02': { areas: 'B' } });
  const b = front(busy);
  assert.deepEqual(nums(b.frontier), []);
  assert.deepEqual(nums(b.runnable), [2]);
});
