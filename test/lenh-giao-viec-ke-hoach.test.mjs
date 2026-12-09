// Lời giao việc theo kế hoạch: chép nguyên văn ba mục, các câu dặn, cổng commit nhẹ, lời dặn review, tệp hai agent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const WORKTREE = '/tmp/gv-kh/lo-thu/03';

const PLAN = ['- `lib/a.mjs`: `ham`, `Ky`', '- `test/a.test.mjs`: đầu vào x, kết quả y', '- Commit lúc lập: 9a48881'];
const IMPACT = ['- `lib/b.mjs`: `ham` — phải sửa theo', '- `lib/c.mjs`: `ham` — phải giữ (test: `test/c.test.mjs`)', '- Cách tìm: grep -rn "ham" lib bin'];
const SAMPLES = ['- cấu trúc dòng thật: `a|b|c`'];
const section = (name, lines) => ['', `## ${name}`, '', ...lines];

function ticketText({ withSections }) {
  return [
    '# 03: Việc thử',
    '',
    '**What to build:** Làm thử.',
    '',
    '**Blocked by:** None',
    '',
    '**Status:** ready-for-agent',
    '',
    '**Vùng chạm:** Lô ticket',
    '',
    ...(withSections ? [...section('Kế hoạch thực hiện', PLAN), ...section('Vùng ảnh hưởng', IMPACT), ...section('Mẫu thật đã xem', SAMPLES)] : []),
    '',
    '- [ ] Tiêu chí một',
    '',
  ].join('\n');
}

function makeRepo(t, { withSections, config }) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tf-gv-kh-')));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  fs.mkdirSync(path.join(repo, '.git'));
  fs.mkdirSync(path.join(repo, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(repo, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', testCommand: 'npm test', ...(config ?? {}) }));
  const issues = path.join(repo, '.scratch', 'lo-thu', 'issues');
  fs.mkdirSync(issues, { recursive: true });
  const file = path.join(issues, '03-viec.md');
  fs.writeFileSync(file, ticketText({ withSections }));
  return file;
}

function run(file, form) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const extra = form === 'sua-lai' ? ['--ly-do-truot', 'lỗi thử'] : [];
  const r = spawnSync(process.execPath, [CLI, 'giao-viec', file, '--dang', form, '--worktree', WORKTREE, '--nhanh-lo', 'lo/lo-thu', '--nhanh-ticket', 'ticket/lo-thu/03', ...extra], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}

for (const form of ['thuc-hien', 'sua-lai']) {
  test(`${form}: chép nguyên văn ba mục và dặn làm theo kế hoạch, ca hỏng, ví dụ, phải sửa theo, phải giữ`, (t) => {
    const out = run(makeRepo(t, { withSections: true }), form);
    for (const heading of ['Kế hoạch thực hiện (từ ticket)', 'Vùng ảnh hưởng (từ ticket)', 'Mẫu thật đã xem (từ ticket)']) {
      assert.ok(out.includes(`## ${heading}`), `${form}: thiếu khối ${heading}`);
    }
    for (const line of [...PLAN, ...IMPACT, ...SAMPLES]) assert.ok(out.includes(line), `${form}: thiếu nguyên văn ${line}`);
    assert.match(out, /Làm theo khối "Kế hoạch thực hiện"/);
    assert.match(out, /Lệch kế hoạch/);
    assert.match(out, /bảng ca hỏng/);
    assert.match(out, /ví dụ đã chốt/);
    assert.match(out, /phải sửa theo/);
    assert.match(out, /phải giữ/);
  });

  test(`${form}: ticket không có ba mục thì không có khối và không có câu dặn kế hoạch`, (t) => {
    const out = run(makeRepo(t, { withSections: false }), form);
    for (const heading of ['Kế hoạch thực hiện (từ ticket)', 'Vùng ảnh hưởng (từ ticket)', 'Mẫu thật đã xem (từ ticket)']) {
      assert.ok(!out.includes(heading), `${form}: không được có khối ${heading}`);
    }
    assert.ok(!out.includes('Làm theo khối "Kế hoạch thực hiện"'));
    assert.ok(!out.includes('Làm theo khối "Vùng ảnh hưởng"'));
  });

  test(`${form}: cổng commit nhẹ bật thì dặn chạy test vùng ảnh hưởng và lint tệp đã sửa; tắt thì không`, (t) => {
    const on = run(makeRepo(t, { withSections: true, config: { repo: { lightCommitGate: true } } }), form);
    assert.match(on, /chạy các test kê trong khối "Vùng ảnh hưởng"/);
    assert.match(on, /chạy lint trên các tệp đã sửa/);
    const off = run(makeRepo(t, { withSections: true, config: { repo: { lightCommitGate: false } } }), form);
    assert.ok(!off.includes('chạy các test kê trong khối "Vùng ảnh hưởng"'));
    assert.ok(!off.includes('chạy lint trên các tệp đã sửa'));
  });
}

test('dạng review: tự tìm lại nơi gọi, đối chiếu ca hỏng và ví dụ, hai nhóm ghi chú, không có khối kế hoạch', (t) => {
  const out = run(makeRepo(t, { withSections: true }), 'review');
  assert.match(out, /Tự tìm lại nơi gọi và phụ thuộc/);
  assert.match(out, /bảng ca hỏng và từng ví dụ đã chốt/);
  assert.match(out, /"Ghi chú sửa ngay"/);
  assert.match(out, /"Ghi chú để sau"/);
  assert.ok(!out.includes('Kế hoạch thực hiện (từ ticket)'));
});

test('review cả lô: có cùng các câu dặn', (t) => {
  const file = makeRepo(t, { withSections: true });
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, 'giao-viec-lo', path.dirname(file), '--worktree', WORKTREE, '--nhanh-lo', 'lo/lo-thu', '--nhanh-dich', 'main'], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Tự tìm lại nơi gọi và phụ thuộc/);
  assert.match(r.stdout, /bảng ca hỏng và từng ví dụ đã chốt/);
  assert.match(r.stdout, /"Ghi chú sửa ngay"/);
  assert.match(r.stdout, /"Ghi chú để sau"/);
});

const read = (f) => fs.readFileSync(path.join(PACKAGE_ROOT, 'agents', f), 'utf8');

test('tệp agent thực hiện: làm theo kế hoạch, bảng tự soát theo ca hỏng và ví dụ, mục Lệch kế hoạch, mức suy luận không đổi', () => {
  const md = read('implementer.md');
  assert.match(md, /làm theo kế hoạch/);
  assert.match(md, /Vùng ảnh hưởng/);
  assert.match(md, /từng ví dụ đã chốt[^\n]*"đã thấy đỏ"/);
  assert.match(md, /- Lệch kế hoạch:/);
  assert.match(md, /^effort: medium$/m);
});

test('tệp agent review: ba việc mới, ba lý do trượt mới, hai khối ghi chú, danh mục kiểm còn nguyên', () => {
  const md = read('reviewer.md');
  assert.match(md, /Ba việc bắt buộc khi ticket có kế hoạch/);
  assert.match(md, /Ba lý do trượt khi ticket có kế hoạch/);
  assert.match(md, /^- Ghi chú sửa ngay: </m);
  assert.match(md, /^- Ghi chú để sau: </m);
  assert.match(md, /Nhóm bảo mật \(bốn mục\)/);
  assert.match(md, /Nhóm hiệu năng \(ba mục\)/);
  assert.match(md, /^effort: high$/m);
});
