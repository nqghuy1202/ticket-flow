// Tuỳ chọn --ra-tep, khối mục tiêu, đường dẫn công cụ, dạng review-lai và câu dặn của sua-lai: chạy CLI thật trên lô tạm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const WORKTREE = '/tmp/lg-worktrees/lo-thu/01';
const GOAL = '# Mục tiêu\n\n## Vấn đề cần giải quyết\n\nTHE-MUC-TIEU-NGUYEN-VAN\n\n## Ngoài phạm vi\n\n- không làm việc X\n';

function cli(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

const TICKET = (n, title) =>
  [`# ${n}: ${title}`, '', `**What to build:** Việc ${title}.`, '', '**Blocked by:** None', '', '**Status:** ready-for-agent', '', '**Vùng chạm:** Lời giao việc', '',
    `- [ ] Tiêu chí một của ${title}`, `- [ ] Tiêu chí hai của ${title}`, ''].join('\n');

/** Lô tạm `<repo>/.scratch/lo-thu/issues/*.md`; `goal` true thì có thẻ mục tiêu cạnh thư mục ticket. */
function makeBatch(t, { goal }) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-ra-tep-')));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  fs.mkdirSync(path.join(repo, '.git'));
  const lot = path.join(repo, '.scratch', 'lo-thu');
  const issues = path.join(lot, 'issues');
  fs.mkdirSync(issues, { recursive: true });
  fs.writeFileSync(path.join(issues, '01-mot.md'), TICKET('01', 'MOT-NGUYEN-VAN'));
  fs.writeFileSync(path.join(issues, '02-hai.md'), TICKET('02', 'HAI-NGUYEN-VAN'));
  if (goal) fs.writeFileSync(path.join(lot, 'muc-tieu.md'), GOAL);
  return { repo, lot, issues, ticket: path.join(issues, '01-mot.md') };
}

const giao = (b, form, ...extra) =>
  cli(['giao-viec', b.ticket, '--dang', form, '--worktree', WORKTREE, '--nhanh-lo', 'lo/lo-thu', '--nhanh-ticket', 'ticket/lo-thu/01', ...extra]);
const giaoLo = (b, ...extra) => cli(['giao-viec-lo', b.issues, '--worktree', '/tmp/lg-worktrees/lo-thu', '--nhanh-lo', 'lo/lo-thu', '--nhanh-dich', 'main', ...extra]);

test('--ra-tep ở dạng thực hiện: đầu ra chuẩn chỉ còn đường dẫn và tóm tắt, tệp chứa lời giao đầy đủ', (t) => {
  const b = makeBatch(t, { goal: true });
  const r = giao(b, 'thuc-hien', '--ra-tep');
  assert.equal(r.code, 0, r.err);
  const lines = r.out.trimEnd().split('\n');
  assert.ok(lines.length <= 6, `đường dẫn cộng tối đa 5 dòng tóm tắt, thấy ${lines.length} dòng:\n${r.out}`);
  const file = path.join(b.lot, 'issues', 'loi-giao', '01-thuc-hien.md');
  assert.ok(lines[0].includes(file), 'dòng đầu nêu đường dẫn tệp');
  assert.ok(fs.existsSync(file));
  const text = fs.readFileSync(file, 'utf8');
  const raw = fs.readFileSync(b.ticket, 'utf8');
  assert.ok(text.includes(raw.trimEnd()), 'nguyên văn ticket');
  assert.match(text, /## Mục tiêu của lô/);
  assert.ok(text.includes('THE-MUC-TIEU-NGUYEN-VAN'), 'thẻ chép nguyên văn');
  assert.ok(text.includes(CLI), 'đường dẫn tuyệt đối của công cụ');
  const report = path.join(b.lot, 'issues', 'bao-cao', '01-thuc-hien.md');
  assert.ok(text.includes(report), 'đường dẫn tệp báo cáo');
  assert.match(text, /trả lời tối đa 10 dòng/);
  assert.ok(r.out.includes(report) && !r.out.includes('## Chỉ dẫn'));
});

test('--ra-tep ghi đè lượt trước (mỗi ticket và mỗi dạng một tệp)', (t) => {
  const b = makeBatch(t, { goal: false });
  assert.equal(giao(b, 'thuc-hien', '--ra-tep').code, 0);
  const file = path.join(b.issues, 'loi-giao', '01-thuc-hien.md');
  fs.appendFileSync(file, 'RAC-CU\n');
  assert.equal(giao(b, 'thuc-hien', '--ra-tep').code, 0);
  assert.ok(!fs.readFileSync(file, 'utf8').includes('RAC-CU'), 'lượt sau ghi đè lượt trước');
});

test('không có --ra-tep: đầu ra là cả lời giao, không tạo thư mục loi-giao', (t) => {
  const b = makeBatch(t, { goal: false });
  const r = giao(b, 'thuc-hien');
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /^# Lời giao việc cho agent thực hiện/);
  assert.ok(r.out.includes('## Chỉ dẫn'));
  assert.ok(!r.out.includes('Tệp báo cáo (đường dẫn tuyệt đối)'), 'không có câu dặn tệp báo cáo');
  assert.ok(!fs.existsSync(path.join(b.issues, 'loi-giao')));
  assert.ok(!fs.existsSync(path.join(b.issues, 'bao-cao')));
  assert.ok(r.out.includes(CLI), 'vẫn ghi đường dẫn tuyệt đối của công cụ');
});

test('lô có thẻ: dạng review, sua-lai và review cả lô có khối mục tiêu kèm câu dặn Ngoài phạm vi', (t) => {
  const b = makeBatch(t, { goal: true });
  const outputs = [
    giao(b, 'review').out,
    giao(b, 'sua-lai', '--ly-do-truot', 'LY-DO-X').out,
    giao(b, 'sua-ghi-chu', '--ghi-chu', 'ghi chú một').out,
    giao(b, 'review-lai', '--ly-do-truot', 'LY-DO-X').out,
    giaoLo(b).out,
  ];
  for (const out of outputs) {
    assert.match(out, /## Mục tiêu của lô/);
    assert.ok(out.includes('THE-MUC-TIEU-NGUYEN-VAN'));
    assert.match(out, /Ngoài phạm vi.*không làm; thấy thì báo/);
    assert.ok(out.includes(CLI), 'đường dẫn công cụ');
  }
});

test('khối mục tiêu nằm ngay sau nguyên văn ticket', (t) => {
  const b = makeBatch(t, { goal: true });
  const out = giao(b, 'thuc-hien').out;
  assert.ok(out.indexOf('HẾT NỘI DUNG TỆP TICKET') < out.indexOf('## Mục tiêu của lô'));
  assert.ok(out.indexOf('## Mục tiêu của lô') < out.indexOf('## Cấu hình liên quan'));
});

test('lô không có thẻ: không có khối mục tiêu ở mọi dạng', (t) => {
  const b = makeBatch(t, { goal: false });
  for (const out of [giao(b, 'thuc-hien').out, giao(b, 'review').out, giao(b, 'review-lai', '--ly-do-truot', 'X').out, giaoLo(b).out]) {
    assert.ok(out.length > 100);
    assert.ok(!out.includes('## Mục tiêu của lô'));
  }
});

test('review cả lô --ra-tep: tệp lo-review.md, báo cáo lo-review.md, tóm tắt ngắn', (t) => {
  const b = makeBatch(t, { goal: true });
  const r = giaoLo(b, '--ra-tep');
  assert.equal(r.code, 0, r.err);
  const lines = r.out.trimEnd().split('\n');
  assert.ok(lines.length <= 6);
  const file = path.join(b.issues, 'loi-giao', 'lo-review.md');
  assert.ok(lines[0].includes(file));
  const text = fs.readFileSync(file, 'utf8');
  assert.ok(text.includes(path.join(b.issues, 'bao-cao', 'lo-review.md')));
  assert.match(text, /trả lời tối đa 10 dòng/);
  assert.match(text, /## Mục tiêu của lô/);
  assert.ok(r.out.includes('Số ticket: 2') && r.out.includes('Số tiêu chí: 4'));
});

test('sua-lai có câu dặn chỉ sửa đúng các lỗi nêu trong lý do trượt', (t) => {
  const b = makeBatch(t, { goal: false });
  const out = giao(b, 'sua-lai', '--ly-do-truot', 'LY-DO-X').out;
  assert.ok(out.includes('Chỉ sửa đúng các lỗi nêu trong lý do trượt, không sửa thêm chỗ khác.'));
  assert.ok(!giao(b, 'thuc-hien').out.includes('không sửa thêm chỗ khác'));
});

test('review-lai thiếu lý do trượt thoát 2; có lý do thì nêu hai việc soát và chuyện vấn đề mới', (t) => {
  const b = makeBatch(t, { goal: false });
  const missing = giao(b, 'review-lai');
  assert.equal(missing.code, 2);
  assert.equal(missing.out, '');
  assert.equal(giao(b, 'review-lai', '--ly-do-truot', '   ').code, 2);
  const r = giao(b, 'review-lai', '--ly-do-truot', 'LY-DO-CU-NGUYEN-VAN');
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /^# Lời giao việc cho agent review lại/);
  assert.ok(r.out.includes('LY-DO-CU-NGUYEN-VAN'));
  assert.match(r.out, /chỉ soát đúng hai việc/);
  assert.match(r.out, /đã hết chưa/);
  assert.match(r.out, /có làm hỏng thêm gì không/);
  assert.match(r.out, /không do lần sửa gây ra thì ghi lại để sau, không tính là trượt/);
  assert.equal(giao(b, 'thuc-hien', '--ly-do-truot', 'X').code, 2, 'lý do trượt vẫn không dùng cho dạng khác');
});
