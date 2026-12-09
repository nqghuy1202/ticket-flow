// Luật mới của công cụ kiểm lô: mục "Ví dụ đã chốt" của ticket logic, mục "Tài liệu ghép phải sửa" đi vào lời giao việc,
// lô không có spec. Chạy `bin/tf-lo.mjs` như tiến trình con trên lô tạm. Không mạng, không git, không thời gian thực.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const FACTS = '## Sự kiện đã kiểm\n\n- Có 3 lệnh-con trong `bin/tf-lo.mjs`.\n- Commit lúc kiểm: 9a46010\n\n';
const CASES = '## Ca hỏng\n\n| Ca | Mong đợi |\n| --- | --- |\n| tệp rỗng | báo lỗi, thoát 1 |\n\n';

/** Lô tạm (ngoài mọi repo git): `lo/issues/<tệp>` và, nếu `spec` đúng, `lo/spec.md`. Trả về { root, issues }. */
function makeLot(t, files, { spec = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-luat-moi-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const issues = path.join(root, 'issues');
  fs.mkdirSync(issues);
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(issues, name), content);
  if (spec) fs.writeFileSync(path.join(root, 'spec.md'), '# spec\n');
  return { root, issues };
}

function tf(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** Ticket loại `kind`, trạng thái `status`, `extra` là các mục thêm. */
function ticket(n, { kind = 'logic', status = 'ready-for-agent', extra = '' } = {}) {
  return (
    `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** ${status}\n\n` +
    `**Vùng chạm:** Lô ticket\n\n**Loại việc:** ${kind}\n\n${extra}- [ ] một tiêu chí\n`
  );
}

const logicBody = (examples) => CASES + examples + FACTS;
const errorsOf = (dir) => JSON.parse(tf(['kiem', dir, '--json']).stdout).errors;
const codes = (errs) => errs.map((e) => `${e.file}:${e.code}`);

// Tiêu chí 2
test('ticket logic sẵn sàng hoặc cần người thiếu mục "Ví dụ đã chốt": thoát 1, lỗi nêu số ticket', (t) => {
  const { issues } = makeLot(t, {
    '01-ready.md': ticket('01', { extra: logicBody('') }),
    '02-can-nguoi.md': ticket('02', { status: 'can-nguoi', extra: logicBody('') }),
  });
  const r = tf(['kiem', issues]);
  assert.equal(r.code, 1, r.stdout);
  assert.match(r.stdout, /ticket 01 loại logic cần mục "Ví dụ đã chốt"/);
  assert.match(r.stdout, /ticket 02 loại logic cần mục "Ví dụ đã chốt"/);
  assert.deepEqual(codes(errorsOf(issues)), ['01-ready.md:thieu-vi-du', '02-can-nguoi.md:thieu-vi-du']);
});

test('mục "Ví dụ đã chốt" có đề mục nhưng rỗng (không dòng, chỉ dòng trống, "Không có") cũng là lỗi như thiếu mục', (t) => {
  const { issues } = makeLot(t, {
    '01-trong.md': ticket('01', { extra: logicBody('## Ví dụ đã chốt\n\n') }),
    '02-khong-co.md': ticket('02', { extra: logicBody('## Ví dụ đã chốt\n\nKhông có\n\n') }),
  });
  assert.equal(tf(['kiem', issues]).code, 1);
  assert.deepEqual(codes(errorsOf(issues)), ['01-trong.md:thieu-vi-du', '02-khong-co.md:thieu-vi-du']);
});

test('mục có ít nhất một dòng ví dụ, hoặc dòng "không có quy tắc có đơn vị", là hợp lệ (đề mục hay nhãn đậm)', (t) => {
  const { issues } = makeLot(t, {
    '01-vi-du.md': ticket('01', { extra: logicBody('## Ví dụ đã chốt\n\n- Mức 5, ticket có 6 tiêu chí: thoát 0 và một cảnh báo.\n\n') }),
    '02-khong-don-vi.md': ticket('02', { extra: logicBody('## Ví dụ đã chốt\n\n- Không có quy tắc có đơn vị\n\n') }),
    '03-dong-tran.md': ticket('03', { extra: logicBody('## Ví dụ đã chốt\n\nKhông có quy tắc có đơn vị.\n\n') }),
    '04-nhan-dam.md': ticket('04', { extra: logicBody('**Ví dụ đã chốt:** mức 5, 6 tiêu chí: cảnh báo\n\n') }),
  });
  const r = tf(['kiem', issues]);
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual(errorsOf(issues), []);
});

test('ticket logic đã ở trạng thái đạt, hỏng, bị chặn (lô cũ) hoặc đang chạy không bị xét mục "Ví dụ đã chốt"', (t) => {
  const { issues } = makeLot(t, {
    '01-dat.md': ticket('01', { status: 'dat', extra: logicBody('') }),
    '02-hong.md': ticket('02', { status: 'hong', extra: logicBody('') }),
    '03-bi-chan.md': ticket('03', { status: 'bi-chan', extra: logicBody('') }),
  });
  const r = tf(['kiem', issues]);
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual(errorsOf(issues), []);
});

test('ticket loại khác không có mục "Ví dụ đã chốt" vẫn hợp lệ', (t) => {
  const { issues } = makeLot(t, {
    '01-them-moi.md': ticket('01', { kind: 'thêm mới', extra: FACTS }),
    '02-tai-lieu.md': ticket('02', { kind: 'tài liệu' }),
  });
  assert.equal(tf(['kiem', issues]).code, 0);
});

// Tiêu chí 1 (kịch bản thử): thêm ticket logic thiếu ví dụ vào lô có ticket dài thì từ 0 sang 1.
test('lô có ticket dài thoát 0 kèm cảnh báo; thêm ticket logic thiếu ví dụ thì thoát 1 và frontier không chạy', (t) => {
  const long = ticket('01', { kind: 'thêm mới', extra: FACTS }).replace('- [ ] một tiêu chí', Array.from({ length: 6 }, (_, i) => `- [ ] tiêu chí ${i}`).join('\n'));
  const { issues } = makeLot(t, { '01-dai.md': long });
  const first = tf(['kiem', issues]);
  assert.equal(first.code, 0, first.stdout);
  assert.equal((first.stdout.match(/6 tiêu chí, vượt mức gợi ý 3/g) ?? []).length, 1);
  fs.writeFileSync(path.join(issues, '02-logic.md'), ticket('02', { extra: logicBody('') }));
  const second = tf(['kiem', issues]);
  assert.equal(second.code, 1);
  assert.match(second.stdout, /ticket 02 loại logic cần mục "Ví dụ đã chốt"/);
});

// Tiêu chí 4
test('mục "Tài liệu ghép phải sửa" đi nguyên văn vào lời giao việc dạng thực hiện và sửa lại, không vào dạng review', (t) => {
  const docs = '- `docs/cach-dung.md`: mục "Lệnh kiểm"\n- `README.md`: bảng lệnh (dòng 12)';
  const { issues } = makeLot(t, { '01-a.md': ticket('01', { kind: 'thêm mới', extra: `## Tài liệu ghép phải sửa\n\n${docs}\n\n${FACTS}` }) });
  const base = ['giao-viec', path.join(issues, '01-a.md'), '--worktree', '/tmp/wt', '--nhanh-lo', 'lo/x', '--nhanh-ticket', 'ticket/x/01'];
  const exec = tf([...base, '--dang', 'thuc-hien']);
  assert.equal(exec.code, 0, exec.stderr);
  const heading = '## Tài liệu ghép phải sửa (từ ticket)';
  assert.ok(exec.stdout.includes(heading));
  assert.ok(exec.stdout.slice(exec.stdout.indexOf(heading)).includes(docs), 'nội dung mục phải nằm nguyên văn trong khối riêng');
  const redo = tf([...base, '--dang', 'sua-lai', '--ly-do-truot', 'test đỏ']);
  assert.ok(redo.stdout.slice(redo.stdout.indexOf(heading)).includes(docs));
  assert.ok(!tf([...base, '--dang', 'review']).stdout.includes(heading));
});

test('ticket không có mục "Tài liệu ghép phải sửa" hoặc mục rỗng thì lời giao việc không có khối đó', (t) => {
  const { issues } = makeLot(t, {
    '01-a.md': ticket('01', { kind: 'thêm mới', extra: FACTS }),
    '02-b.md': ticket('02', { kind: 'thêm mới', extra: `## Tài liệu ghép phải sửa\n\n${FACTS}` }),
  });
  for (const f of ['01-a.md', '02-b.md']) {
    const r = tf(['giao-viec', path.join(issues, f), '--dang', 'thuc-hien', '--worktree', '/tmp/wt', '--nhanh-lo', 'lo/x', '--nhanh-ticket', 'ticket/x/01']);
    assert.equal(r.code, 0, r.stderr);
    assert.ok(!r.stdout.includes('Tài liệu ghép phải sửa (từ ticket)'), f);
  }
});

// Tiêu chí 5
test('lô không có spec: kiem thoát 0, lời giao việc cả ba dạng ghi "lô không có spec"; có spec thì không ghi', (t) => {
  const noSpec = makeLot(t, { '01-a.md': ticket('01', { kind: 'thêm mới', extra: FACTS }) }, { spec: false });
  assert.equal(tf(['kiem', noSpec.issues]).code, 0);
  const args = (issues, form) => ['giao-viec', path.join(issues, '01-a.md'), '--dang', form, '--worktree', '/tmp/wt', '--nhanh-lo', 'lo/x', '--nhanh-ticket', 'ticket/x/01', ...(form === 'sua-lai' ? ['--ly-do-truot', 'đỏ'] : [])];
  for (const form of ['thuc-hien', 'review', 'sua-lai']) {
    const r = tf(args(noSpec.issues, form));
    assert.equal(r.code, 0, `${form}: ${r.stderr}`);
    assert.match(r.stdout, /lô không có spec/, form);
  }
  const withSpec = makeLot(t, { '01-a.md': ticket('01', { kind: 'thêm mới', extra: FACTS }) });
  for (const form of ['thuc-hien', 'review', 'sua-lai']) {
    assert.doesNotMatch(tf(args(withSpec.issues, form)).stdout, /lô không có spec/, form);
  }
});
