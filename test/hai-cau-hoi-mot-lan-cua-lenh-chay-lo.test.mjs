// Hai câu hỏi một lần của lệnh chạy lô: hỏi về môi trường thử trống (hoi-moi-truong-thu, ghi-tra-loi-moi-truong-thu)
// và nhánh lô lỗi thời (bat-dau-phien --repo). Chạy CLI như tiến trình con trên lô và repo git tạm; chỉ git cục bộ, giờ truyền cố định.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext } from '../lib/check/index.mjs';
import { readMainWithSplits } from '../lib/check/tep-tach.mjs';
import { MARKS_FILE, STALE_LOT_ANSWERS, needsTestEnvQuestion, parseMarks, staleLotFlag, updateMarks } from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

function run(args) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env: cleanEnv(), encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}
const json = (args) => {
  const r = run([...args, '--json']);
  return { code: r.code, out: r.stdout ? JSON.parse(r.stdout) : null, stderr: r.stderr };
};

const SCENARIO = `## Kịch bản thử

### Xem trang chủ
1. Mở trang chủ
**Kết quả mong đợi:** Thấy chân trang
`;
const ticket = (n, extra = '') => `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** ready-for-agent\n\n${extra}\n- [ ] một tiêu chí\n`;

/** Repo tạm có cấu hình (nhánh đích main, môi trường thử `target`) và lô `.scratch/<tính-năng>/issues`. */
function makeRepo(t, { target = '', withConfig = true, scenario = true } = {}) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-hai-cau-hoi-')));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  if (withConfig) {
    fs.mkdirSync(path.join(repo, '.claude'), { recursive: true });
    const login = target ? 'tu-dang-nhap' : '';
    fs.writeFileSync(path.join(repo, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', testCommand: '', testEnv: { target, login, allowWrite: false } }));
  }
  const dir = path.join(repo, '.scratch', 'tinh-nang', 'issues');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, '01-a.md'), ticket('01', scenario ? SCENARIO : ''));
  return { repo, dir };
}

const git = (repo, ...args) => execFileSync('git', ['-C', repo, ...args], { env: cleanEnv(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
function initGit(repo) {
  git(repo, 'init', '-q', '-b', 'main');
  git(repo, 'config', 'user.email', 't@example.com');
  git(repo, 'config', 'user.name', 't');
  git(repo, 'config', 'commit.gpgsign', 'false');
  fs.writeFileSync(path.join(repo, 'x.txt'), '0');
  git(repo, 'add', 'x.txt');
  git(repo, 'commit', '-q', '-m', 'init');
}
const commit = (repo, n) => {
  fs.writeFileSync(path.join(repo, 'x.txt'), String(n));
  git(repo, 'commit', '-q', '-am', `c${n}`);
};

// ---------------------------------------------------------------------------
// Tiêu chí 1: lệnh con chỉ đọc hoi-moi-truong-thu.

test('hoi-moi-truong-thu: cần hỏi khi có kịch bản thử, địa chỉ trống, chưa trả lời; không ghi gì', (t) => {
  const { dir } = makeRepo(t);
  const before = fs.readdirSync(dir).sort();
  const r = json(['hoi-moi-truong-thu', dir]);
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.out.ask, true);
  assert.equal(r.out.scenarioCount, 1);
  assert.deepEqual(fs.readdirSync(dir).sort(), before);
});

test('hoi-moi-truong-thu: lô không có kịch bản thử, hoặc địa chỉ đã khai thì không cần hỏi, kèm lý do', (t) => {
  const none = makeRepo(t, { scenario: false });
  const a = json(['hoi-moi-truong-thu', none.dir]);
  assert.equal(a.out.ask, false);
  assert.match(a.out.reason, /kịch bản/);
  const set = makeRepo(t, { target: 'http://localhost:3000' });
  const b = json(['hoi-moi-truong-thu', set.dir, '--repo', set.repo]);
  assert.equal(b.out.ask, false);
  assert.match(b.out.reason, /địa chỉ/);
});

test('hoi-moi-truong-thu: repo không có tệp cấu hình coi địa chỉ là trống, vẫn trả lời, thoát 0', (t) => {
  const { dir } = makeRepo(t, { withConfig: false });
  const r = json(['hoi-moi-truong-thu', dir]);
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.out.ask, true);
});

test('hoi-moi-truong-thu: sau chay-tiep thì không hỏi; dung-khai mà địa chỉ trống thì vẫn hỏi', (t) => {
  const { dir } = makeRepo(t);
  assert.equal(run(['ghi-tra-loi-moi-truong-thu', dir, '--tra-loi', 'dung-khai']).code, 0);
  assert.equal(json(['hoi-moi-truong-thu', dir]).out.ask, true);
  assert.equal(run(['ghi-tra-loi-moi-truong-thu', dir, '--tra-loi', 'chay-tiep']).code, 0);
  const r = json(['hoi-moi-truong-thu', dir]);
  assert.equal(r.out.ask, false);
  assert.equal(r.out.answer, 'chay-tiep');
});

test('needsTestEnvQuestion: đủ ba điều kiện mới hỏi', () => {
  assert.equal(needsTestEnvQuestion({ scenarioCount: 2, target: '', answer: null }).ask, true);
  assert.equal(needsTestEnvQuestion({ scenarioCount: 0, target: '', answer: null }).ask, false);
  assert.equal(needsTestEnvQuestion({ scenarioCount: 2, target: 'http://x', answer: null }).ask, false);
  assert.equal(needsTestEnvQuestion({ scenarioCount: 2, target: '', answer: 'chay-tiep' }).ask, false);
  assert.equal(needsTestEnvQuestion({ scenarioCount: 2, target: '', answer: 'dung-khai' }).ask, true);
});

// ---------------------------------------------------------------------------
// Tiêu chí 2: lệnh con ghi câu trả lời.

test('ghi-tra-loi-moi-truong-thu: lưu giá trị vào tệp mốc, còn sau lệnh ghi mốc khác, ghi lại thay cũ, ghi lặp không đổi tệp', (t) => {
  const { dir } = makeRepo(t);
  const file = path.join(dir, MARKS_FILE);
  assert.equal(run(['ghi-tra-loi-moi-truong-thu', dir, '--tra-loi', 'dung-khai']).code, 0);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).testEnvAnswer, 'dung-khai');
  assert.equal(run(['bat-dau-lo', dir, '--gio', '1000']).code, 0);
  const marks = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(marks.testEnvAnswer, 'dung-khai');
  assert.equal(marks.startedAt, 1000);
  assert.equal(run(['ghi-tra-loi-moi-truong-thu', dir, '--tra-loi', 'chay-tiep']).code, 0);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).testEnvAnswer, 'chay-tiep');
  const same = fs.readFileSync(file, 'utf8');
  assert.equal(run(['ghi-tra-loi-moi-truong-thu', dir, '--tra-loi', 'chay-tiep']).code, 0);
  assert.equal(fs.readFileSync(file, 'utf8'), same);
});

test('ghi-tra-loi-moi-truong-thu: giá trị lạ hoặc thiếu thoát 2, không ghi gì', (t) => {
  const { dir } = makeRepo(t);
  assert.equal(run(['ghi-tra-loi-moi-truong-thu', dir, '--tra-loi', 'co']).code, 2);
  assert.equal(run(['ghi-tra-loi-moi-truong-thu', dir]).code, 2);
  assert.equal(fs.existsSync(path.join(dir, MARKS_FILE)), false);
});

test('ghi-tra-loi-moi-truong-thu: tệp mốc hỏng thoát 2, không ghi đè', (t) => {
  const { dir } = makeRepo(t);
  fs.writeFileSync(path.join(dir, MARKS_FILE), '{hỏng');
  assert.equal(run(['ghi-tra-loi-moi-truong-thu', dir, '--tra-loi', 'chay-tiep']).code, 2);
  assert.equal(fs.readFileSync(path.join(dir, MARKS_FILE), 'utf8'), '{hỏng');
});

test('tệp mốc cũ không có câu trả lời đọc được, coi là chưa trả lời; giá trị lạ trong tệp bị từ chối', (t) => {
  const old = parseMarks('{"startedAt":5,"fullChecks":[]}');
  assert.equal(old.ok, true);
  assert.equal(old.marks.testEnvAnswer, undefined);
  assert.equal(parseMarks('{"testEnvAnswer":"co"}').ok, false);
  assert.equal(updateMarks(old.marks, { testEnvAnswer: 'chay-tiep' }).marks.testEnvAnswer, 'chay-tiep');
  const { dir } = makeRepo(t);
  fs.writeFileSync(path.join(dir, MARKS_FILE), '{"startedAt":5,"fullChecks":[]}');
  assert.equal(json(['hoi-moi-truong-thu', dir]).out.ask, true);
});

// ---------------------------------------------------------------------------
// Tiêu chí 3 và 4: nhánh lô lỗi thời trong bat-dau-phien.

test('staleLotFlag: 59 commit có cờ, 0 không có cờ', () => {
  assert.deepEqual(staleLotFlag(59), { ask: true, behind: 59 });
  assert.deepEqual(staleLotFlag(0), { ask: false, behind: 0 });
});

test('bat-dau-phien --repo: lần đầu không tính; lần hai báo nhánh lô sau nhánh đích 3 commit kèm cờ', (t) => {
  const { repo, dir } = makeRepo(t);
  initGit(repo);
  git(repo, 'branch', 'lo/tinh-nang');
  for (const n of [1, 2, 3]) commit(repo, n);
  const first = json(['bat-dau-phien', dir, '--gio', '1000', '--repo', repo]);
  assert.equal(first.code, 0, first.stderr);
  assert.equal(first.out.staleLot, undefined);
  assert.doesNotMatch(run(['bat-dau-phien', dir, '--gio', '1001']).stdout, /commit/);
  const second = json(['bat-dau-phien', dir, '--gio', '1002', '--repo', repo]);
  assert.equal(second.code, 0, second.stderr);
  assert.equal(second.out.staleLot.computed, true);
  assert.equal(second.out.staleLot.behind, 3);
  assert.equal(second.out.staleLot.ask, true);
  const text = run(['bat-dau-phien', dir, '--gio', '1003', '--repo', repo]).stdout;
  assert.match(text, /Cần hỏi gộp nhánh đích \(3 commit\)/);
});

test('bat-dau-phien --repo: nhánh lô bằng nhánh đích thì không có cờ', (t) => {
  const { repo, dir } = makeRepo(t);
  initGit(repo);
  git(repo, 'branch', 'lo/tinh-nang');
  run(['bat-dau-phien', dir, '--gio', '1000', '--repo', repo]);
  const r = json(['bat-dau-phien', dir, '--gio', '1001', '--repo', repo]);
  assert.equal(r.out.staleLot.behind, 0);
  assert.equal(r.out.staleLot.ask, false);
  assert.doesNotMatch(r.stdout ?? '', /Cần hỏi/);
});

test('bat-dau-phien --repo: nhánh lô chưa tồn tại thì báo không tính được, không cờ, thoát 0, vẫn ghi phiên', (t) => {
  const { repo, dir } = makeRepo(t);
  initGit(repo);
  run(['bat-dau-phien', dir, '--gio', '1000', '--repo', repo]);
  const r = json(['bat-dau-phien', dir, '--gio', '1001', '--repo', repo]);
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.out.staleLot.computed, false);
  assert.equal(r.out.staleLot.ask, undefined);
  assert.match(run(['bat-dau-phien', dir, '--gio', '1002', '--repo', repo]).stdout, /Không tính được số commit/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, MARKS_FILE), 'utf8')).startedAt, 1000);
});

test('bat-dau-phien --repo: nhánh đích trong cấu hình có ký tự lạ thì không tính được, không qua shell, thoát 0', (t) => {
  const { repo, dir } = makeRepo(t);
  initGit(repo);
  git(repo, 'branch', 'lo/tinh-nang');
  const evil = path.join(repo, 'evil');
  fs.writeFileSync(path.join(repo, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: `main;touch ${evil}`, testCommand: '', testEnv: { target: '', login: '', allowWrite: false } }));
  run(['bat-dau-phien', dir, '--gio', '1000', '--repo', repo]);
  const r = json(['bat-dau-phien', dir, '--gio', '1001', '--repo', repo]);
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.out.staleLot.computed, false);
  assert.equal(fs.existsSync(evil), false);
});

test('bat-dau-phien không truyền --repo: không tính, không báo', (t) => {
  const { repo, dir } = makeRepo(t);
  initGit(repo);
  git(repo, 'branch', 'lo/tinh-nang');
  commit(repo, 1);
  run(['bat-dau-phien', dir, '--gio', '1000']);
  const r = json(['bat-dau-phien', dir, '--gio', '1001']);
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.out.staleLot, undefined);
});

// ---------------------------------------------------------------------------
// Nhớ câu trả lời về nhánh lô lỗi thời (ghi-tra-loi-nhanh-lo-cu).

test('ghi-tra-loi-nhanh-lo-cu: lưu giá trị, còn sau lệnh ghi mốc khác và không mất câu trả lời môi trường thử, ghi lặp không đổi tệp', (t) => {
  const { dir } = makeRepo(t);
  const file = path.join(dir, MARKS_FILE);
  assert.deepEqual([...STALE_LOT_ANSWERS], ['gop', 'khong-gop']);
  assert.equal(run(['ghi-tra-loi-moi-truong-thu', dir, '--tra-loi', 'chay-tiep']).code, 0);
  assert.equal(run(['ghi-tra-loi-nhanh-lo-cu', dir, '--tra-loi', 'gop']).code, 0);
  assert.equal(run(['ghi-tra-loi-nhanh-lo-cu', dir, '--tra-loi', 'khong-gop']).code, 0);
  assert.equal(run(['bat-dau-lo', dir, '--gio', '1000']).code, 0);
  assert.equal(run(['ghi-tra-loi-moi-truong-thu', dir, '--tra-loi', 'dung-khai']).code, 0);
  const marks = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(marks.staleLotAnswer, 'khong-gop');
  assert.equal(marks.testEnvAnswer, 'dung-khai');
  assert.equal(marks.startedAt, 1000);
  const same = fs.readFileSync(file, 'utf8');
  const again = json(['ghi-tra-loi-nhanh-lo-cu', dir, '--tra-loi', 'khong-gop']);
  assert.equal(again.code, 0);
  assert.equal(again.out.changed, false);
  assert.equal(fs.readFileSync(file, 'utf8'), same);
});

test('ghi-tra-loi-nhanh-lo-cu: giá trị lạ hoặc thiếu thoát 2, tệp mốc hỏng thoát 2, không ghi gì', (t) => {
  const { dir } = makeRepo(t);
  assert.equal(run(['ghi-tra-loi-nhanh-lo-cu', dir, '--tra-loi', 'co']).code, 2);
  assert.equal(run(['ghi-tra-loi-nhanh-lo-cu', dir]).code, 2);
  assert.equal(fs.existsSync(path.join(dir, MARKS_FILE)), false);
  fs.writeFileSync(path.join(dir, MARKS_FILE), '{hỏng');
  assert.equal(run(['ghi-tra-loi-nhanh-lo-cu', dir, '--tra-loi', 'gop']).code, 2);
  assert.equal(fs.readFileSync(path.join(dir, MARKS_FILE), 'utf8'), '{hỏng');
});

test('tệp mốc cũ đọc được như chưa trả lời nhánh lô; giá trị lạ trong tệp bị coi là hỏng', () => {
  const old = parseMarks('{"startedAt":5,"fullChecks":[]}');
  assert.equal(old.ok, true);
  assert.equal(old.marks.staleLotAnswer, undefined);
  assert.equal(parseMarks('{"staleLotAnswer":"co"}').ok, false);
  assert.equal(updateMarks(old.marks, { staleLotAnswer: 'gop' }).marks.staleLotAnswer, 'gop');
});

test('staleLotFlag: 59 commit chưa trả lời có cờ, khong-gop không cờ nhưng còn số 59, gop có cờ', () => {
  assert.deepEqual(staleLotFlag(59), { ask: true, behind: 59 });
  assert.deepEqual(staleLotFlag(59, null), { ask: true, behind: 59 });
  assert.deepEqual(staleLotFlag(59, 'khong-gop'), { ask: false, behind: 59, answer: 'khong-gop' });
  assert.deepEqual(staleLotFlag(59, 'gop'), { ask: true, behind: 59 });
  assert.deepEqual(staleLotFlag(0, 'gop'), { ask: false, behind: 0 });
});

test('bat-dau-phien --repo: sau khi ghi khong-gop thì tắt cờ, vẫn nêu 3 commit và câu trả lời; gop thì vẫn có cờ', (t) => {
  const { repo, dir } = makeRepo(t);
  initGit(repo);
  git(repo, 'branch', 'lo/tinh-nang');
  for (const n of [1, 2, 3]) commit(repo, n);
  run(['bat-dau-phien', dir, '--gio', '1000', '--repo', repo]);
  assert.equal(json(['bat-dau-phien', dir, '--gio', '1001', '--repo', repo]).out.staleLot.ask, true);
  assert.equal(run(['ghi-tra-loi-nhanh-lo-cu', dir, '--tra-loi', 'gop']).code, 0);
  assert.equal(json(['bat-dau-phien', dir, '--gio', '1002', '--repo', repo]).out.staleLot.ask, true);
  assert.equal(run(['ghi-tra-loi-nhanh-lo-cu', dir, '--tra-loi', 'khong-gop']).code, 0);
  const r = json(['bat-dau-phien', dir, '--gio', '1003', '--repo', repo]);
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.out.staleLot.ask, false);
  assert.equal(r.out.staleLot.behind, 3);
  assert.equal(r.out.staleLot.answer, 'khong-gop');
  const text = run(['bat-dau-phien', dir, '--gio', '1004', '--repo', repo]).stdout;
  assert.match(text, /3 commit/);
  assert.match(text, /đã trả lời không gộp/);
  assert.doesNotMatch(text, /Cần hỏi/);
});

test('bat-dau-phien --repo: đã trả lời khong-gop mà nhánh lô không tồn tại thì vẫn báo không tính được, không cờ', (t) => {
  const { repo, dir } = makeRepo(t);
  initGit(repo);
  run(['bat-dau-phien', dir, '--gio', '1000', '--repo', repo]);
  run(['ghi-tra-loi-nhanh-lo-cu', dir, '--tra-loi', 'khong-gop']);
  const r = json(['bat-dau-phien', dir, '--gio', '1001', '--repo', repo]);
  assert.equal(r.out.staleLot.computed, false);
  assert.equal(r.out.staleLot.ask, undefined);
});

test('trợ giúp của công cụ liệt kê ghi-tra-loi-nhanh-lo-cu', () => {
  assert.match(run(['--help']).stdout + run(['--help']).stderr, /ghi-tra-loi-nhanh-lo-cu/);
});

test('lời lệnh chạy lô gọi ghi-tra-loi-nhanh-lo-cu sau câu hỏi, bỏ câu chỉ nhớ trong phiên; tài liệu nêu lệnh con mới', () => {
  const begin = readMainWithSplits(createContext(PACKAGE_ROOT));
  assert.match(begin, /tf-lo\.mjs" ghi-tra-loi-nhanh-lo-cu "<lô>" --tra-loi <câu-trả-lời>/);
  assert.doesNotMatch(begin, /Không nhắc lại câu hỏi này trong cùng phiên/);
  const guide = fs.readFileSync(path.join(PACKAGE_ROOT, 'docs', 'huong-dan.md'), 'utf8');
  assert.match(guide, /`tf-lo ghi-tra-loi-nhanh-lo-cu`/);
});
