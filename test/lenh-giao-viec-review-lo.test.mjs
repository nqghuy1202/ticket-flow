// Lệnh `tf-lo.mjs giao-viec-lo` và `cach-review` (review cả lô), cùng lời dặn cổng commit nhẹ của `giao-viec`.
// Chạy CLI như tiến trình con trên lô tạm; không đụng git, mạng hay đồng hồ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const WORKTREE = '/tmp/rv-worktrees/lo-thu';
const LOT = 'lo/lo-thu';
const TARGET = 'main';

function cli(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

const ticketText = (n, status, title, extra = '') =>
  [
    `# ${n}: ${title}`,
    '',
    `**What to build:** Việc ${title}.`,
    '',
    '**Blocked by:** None',
    '',
    `**Status:** ${status}`,
    '',
    '**Vùng chạm:** Lời giao việc',
    '',
    `- [ ] Tiêu chí của ${title}`,
    '',
    extra,
  ].join('\n');

const RESULT = '## Kết quả\n\n**Test:** BAO-CAO-CUA-AGENT-THUC-HIEN\n';

/** Lô tạm: `<repo>/.scratch/lo-thu/issues/*.md`; `specs` false thì không có spec. */
function makeBatch(t, { config, tickets, spec = true }) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-review-lo-')));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  fs.mkdirSync(path.join(repo, '.git'));
  fs.mkdirSync(path.join(repo, '.claude'), { recursive: true });
  if (config !== undefined) fs.writeFileSync(path.join(repo, '.claude', 'ticket-flow.json'), JSON.stringify(config));
  const issues = path.join(repo, '.scratch', 'lo-thu', 'issues');
  fs.mkdirSync(issues, { recursive: true });
  for (const [name, text] of Object.entries(tickets)) fs.writeFileSync(path.join(issues, name), text);
  if (spec) fs.writeFileSync(path.join(repo, '.scratch', 'lo-thu', 'spec.md'), '# spec\n');
  return { repo, issues };
}

const CONFIG3 = { targetBranch: 'main', language: { docs: 'vi', commit: 'en' }, batchReviewThreshold: 3 };

const threeAgentsOneHuman = () => ({
  '01-mot.md': ticketText(1, 'dat', 'MOT-AGENT', RESULT),
  '02-hai.md': ticketText(2, 'ready-for-agent', 'HAI-AGENT'),
  '03-ba.md': ticketText(3, 'ready-for-agent', 'BA-AGENT'),
  '04-nguoi.md': ticketText(4, 'can-nguoi', 'BON-CAN-NGUOI'),
});

const reviewArgs = (issues, extra = []) => ['giao-viec-lo', issues, '--worktree', WORKTREE, '--nhanh-lo', LOT, '--nhanh-dich', TARGET, ...extra];

test('review cả lô: in nguyên văn ba ticket cho agent, bỏ mục kết quả và ticket cần người, có diff ba chấm và yêu cầu ghi số ticket', (t) => {
  const { issues } = makeBatch(t, { config: CONFIG3, tickets: threeAgentsOneHuman() });
  const r = cli(reviewArgs(issues));
  assert.equal(r.code, 0, r.err);
  for (const title of ['MOT-AGENT', 'HAI-AGENT', 'BA-AGENT']) assert.ok(r.out.includes(`Việc ${title}.`), `thiếu ticket ${title}`);
  assert.ok(!r.out.includes('BON-CAN-NGUOI'), 'ticket cần người không được vào lời giao');
  assert.ok(!r.out.includes('BAO-CAO-CUA-AGENT-THUC-HIEN'), 'mục kết quả không được vào lời giao');
  assert.ok(r.out.includes(`git -C "${WORKTREE}" diff "${TARGET}...${LOT}"`), 'thiếu diff ba chấm giữa nhánh đích và nhánh lô');
  assert.match(r.out, /SỐ TICKET ở đầu mỗi dòng tiêu chí/);
  assert.match(r.out, /SỐ TICKET ở mỗi dòng trong khối "Lỗi phải sửa"/);
  assert.match(r.out, /KHÔNG chạy test trong thư mục lô/);
  assert.match(r.out, /Mỗi ghi chú trong hai khối "Ghi chú sửa ngay" và "Ghi chú để sau" bắt đầu bằng `\[ticket NN\]`/);
  assert.match(r.out, /ghi "không rõ ticket" thay cho số/);
  assert.ok(!r.out.includes('Spec của tính năng: lô không có spec'), 'lô có spec không được ghi là không có');
});

test('review cả lô: lô không có spec ghi "lô không có spec"', (t) => {
  const { issues } = makeBatch(t, { config: CONFIG3, tickets: threeAgentsOneHuman(), spec: false });
  const r = cli(reviewArgs(issues));
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /lô không có spec/);
});

test('review cả lô: từ chối lý do trượt và phần trích thêm với mã 2, thiếu tham số bắt buộc cũng mã 2', (t) => {
  const { issues } = makeBatch(t, { config: CONFIG3, tickets: threeAgentsOneHuman() });
  for (const extra of [['--ly-do-truot', 'x'], ['--trich-them', 'x']]) {
    const r = cli(reviewArgs(issues, extra));
    assert.equal(r.code, 2, `${extra[0]}: ${r.err}`);
    assert.equal(r.out, '');
  }
  assert.equal(cli(['giao-viec-lo', issues, '--worktree', WORKTREE, '--nhanh-lo', LOT]).code, 2);
  assert.equal(cli(['giao-viec-lo', issues, '--worktree', 'tuong-doi', '--nhanh-lo', LOT, '--nhanh-dich', TARGET]).code, 2);
});

test('review cả lô: lô không có ticket cho agent báo lỗi, thoát khác 0 và không in lời giao', (t) => {
  const { issues } = makeBatch(t, { config: CONFIG3, tickets: { '01-nguoi.md': ticketText(1, 'can-nguoi', 'CHI-CAN-NGUOI') } });
  const r = cli(reviewArgs(issues));
  assert.equal(r.code, 1);
  assert.ok(!r.out.includes('# Lời giao việc'), 'không được in lời giao');
  assert.ok(!r.out.includes('CHI-CAN-NGUOI'));
  assert.equal(cli(['cach-review', issues]).code, 1);
});

test('cách review: số ticket cho agent bằng ngưỡng là cả lô, ticket cần người không tính; JSON có mode', (t) => {
  const { issues } = makeBatch(t, { config: CONFIG3, tickets: threeAgentsOneHuman() });
  const r = cli(['cach-review', issues, '--json']);
  assert.equal(r.code, 0, r.err);
  const json = JSON.parse(r.out);
  assert.equal(json.mode, 'ca-lo');
  assert.equal(json.agentTickets, 3);
  assert.equal(json.humanTickets, 1);
  assert.equal(json.threshold, 3);
  assert.match(cli(['cach-review', issues]).out, /cả lô/);
});

test('cách review: số ticket cho agent lớn hơn ngưỡng là từng ticket; đổi ngưỡng trong cấu hình đổi kết quả', (t) => {
  const tickets = { ...threeAgentsOneHuman(), '05-nam.md': ticketText(5, 'ready-for-agent', 'NAM-AGENT') };
  const { issues } = makeBatch(t, { config: CONFIG3, tickets });
  const r = cli(['cach-review', issues, '--json']);
  assert.equal(JSON.parse(r.out).mode, 'tung-ticket');
  assert.equal(JSON.parse(r.out).agentTickets, 4);
  assert.match(cli(['cach-review', issues]).out, /từng ticket/);
  const loose = makeBatch(t, { config: { ...CONFIG3, batchReviewThreshold: 4 }, tickets });
  assert.equal(JSON.parse(cli(['cach-review', loose.issues, '--json']).out).mode, 'ca-lo');
});

// --- Cờ cổng commit nhẹ của giao-viec ---
const TICKET = ticketText(3, 'ready-for-agent', 'CONG-NHE');
const implArgs = (form, file, extra = []) => ['giao-viec', file, '--dang', form, '--worktree', '/tmp/gv-worktrees/lo-thu/03', '--nhanh-lo', LOT, '--nhanh-ticket', 'ticket/lo-thu/03', ...extra];

function gateOutput(t, { light, typecheck, form = 'thuc-hien' }) {
  const config = { targetBranch: 'main', testCommand: 'npm test', language: { docs: 'vi', commit: 'en' }, repo: { commitHook: true, lightCommitGate: light } };
  if (typecheck) config.typecheckCommand = typecheck;
  const { issues } = makeBatch(t, { config, tickets: { '03-viec.md': TICKET } });
  const extra = form === 'sua-lai' ? ['--ly-do-truot', 'lỗi thử'] : [];
  const r = cli(implArgs(form, path.join(issues, '03-viec.md'), extra));
  assert.equal(r.code, 0, r.err);
  return r.out;
}

for (const form of ['thuc-hien', 'sua-lai']) {
  test(`cổng commit nhẹ bật (${form}): dặn tự chạy test liên quan và chạy typecheck một lần qua hàng đợi lệnh nặng`, (t) => {
    const out = gateOutput(t, { light: true, typecheck: 'npm run tc-rieng', form });
    assert.match(out, /hook trên nhánh ticket KHÔNG chạy test và typecheck/);
    assert.match(out, /tự chạy test liên quan[^\n]*hàng đợi lệnh nặng/);
    assert.match(out, /typecheck đúng một lần[^\n]*`npm run tc-rieng`[^\n]*hàng đợi lệnh nặng/);
    assert.ok(!out.includes('không chạy riêng các lệnh mà hook commit chạy'), 'lời dặn cũ về hook không còn');
  });

  test(`cổng commit nhẹ tắt (${form}): giữ lời dặn hook hiện tại, không nhắc hàng đợi`, (t) => {
    const out = gateOutput(t, { light: false, typecheck: 'npm run tc-rieng', form });
    assert.ok(out.includes('không chạy riêng các lệnh mà hook commit chạy'));
    assert.ok(out.includes('- Chạy typecheck đúng một lần ngay trước commit, bằng lệnh `npm run tc-rieng`; lỗi thì sửa rồi commit, không chạy lại nhiều lần.'));
    assert.ok(!out.includes('hàng đợi lệnh nặng'));
    assert.ok(!out.includes('cổng commit nhẹ'));
  });
}

test('cổng commit nhẹ bật mà repo không có lệnh typecheck: chỉ nói tự chạy test liên quan, không nhắc typecheck', (t) => {
  const out = gateOutput(t, { light: true, typecheck: '' });
  assert.match(out, /tự chạy test liên quan[^\n]*hàng đợi lệnh nặng/);
  // Dòng báo cáo cố định `Lệnh nặng đã chạy: test … lần, typecheck … lần` luôn có; chỉ soát phần còn lại.
  assert.ok(!/typecheck/i.test(out.replace(/`Lệnh nặng đã chạy:[^`]*`/g, '')), 'không được nhắc typecheck');
});

test('lời giao dạng thực hiện nêu worktree của ticket là nơi làm việc và dặn commit đúng một lần', (t) => {
  const out = gateOutput(t, { light: false });
  assert.ok(out.includes('- Worktree (đường dẫn tuyệt đối): /tmp/gv-worktrees/lo-thu/03'));
  assert.match(out, /Commit trên nhánh ticket `ticket\/lo-thu\/03` đúng MỘT lần cho lượt này/);
});
