// Sổ sự kiện của repo (`su-kien-them`, `su-kien-go`, `su-kien-xem` của `bin/tf-lo.mjs`): tệp markdown nằm trong thư mục làm việc
// chứa thư mục lô, dùng chung mọi lô. Chạy công cụ thật bằng Node trên thư mục tạm; không mạng, không git, không đồng hồ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** Thư mục làm việc tạm có sẵn một thư mục lô `lo-a`; trả `{ dir, ledger }`. */
function makeWork(t) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-so-su-kien-'));
  t.after(() => fs.rmSync(work, { recursive: true, force: true }));
  const dir = path.join(work, 'lo-a');
  fs.mkdirSync(dir);
  return { work, dir, ledger: path.join(work, 'su-kien-cua-repo.md') };
}

const add = (dir, ticket, fact) => run(['su-kien-them', dir, '--ticket', ticket, ...(fact.startsWith('-') ? [`--su-kien=${fact}`] : ['--su-kien', fact])]);
const remove = (dir, ticket, fact, reason) => run(['su-kien-go', dir, '--ticket', ticket, '--su-kien', fact, '--ly-do', reason]);
const view = (dir, ...extra) => run(['su-kien-xem', dir, '--json', ...extra]);
const facts = (dir, ...extra) => {
  const r = view(dir, ...extra);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  return JSON.parse(r.stdout).facts;
};
const message = (r) => r.stderr.split('\n\n')[0];
const ok = (r) => assert.equal(r.code, 0, r.stdout + r.stderr);

/** Từ chối: thoát 2 và tệp sổ giữ nguyên (kể cả không tạo tệp). */
function assertRejected(env, r, pattern) {
  const before = fs.existsSync(env.ledger) ? fs.readFileSync(env.ledger, 'utf8') : null;
  assert.equal(r.code, 2, r.stdout + r.stderr);
  if (pattern) assert.match(message(r), pattern);
  assert.equal(fs.existsSync(env.ledger) ? fs.readFileSync(env.ledger, 'utf8') : null, before);
}

const FACT = 'chạy test bằng node --test';

test('kịch bản: hai ticket khác nhau xác nhận một sự kiện, lần xem đầu chờ xác nhận, lần sau đã xác nhận với hai ticket', (t) => {
  const env = makeWork(t);
  ok(add(env.dir, 'lo-a/01', FACT));
  const first = facts(env.dir);
  assert.equal(first.length, 1);
  assert.equal(first[0].state, 'cho-xac-nhan');
  assert.deepEqual(first[0].tickets, ['lo-a/01']);
  ok(add(env.dir, 'lo-a/03', FACT));
  const second = facts(env.dir);
  assert.equal(second.length, 1);
  assert.equal(second[0].state, 'da-xac-nhan');
  assert.deepEqual(second[0].tickets, ['lo-a/01', 'lo-a/03']);
  assert.ok(fs.existsSync(env.ledger));
  assert.deepEqual(fs.readdirSync(env.dir), [], 'sổ nằm ngoài thư mục lô');
});

test('cùng ticket thêm lại hay khác hoa thường và khoảng trắng: không tính thêm xác nhận, thoát 0, báo đã có', (t) => {
  const env = makeWork(t);
  ok(add(env.dir, 'lo-a/01', FACT));
  const before = fs.readFileSync(env.ledger, 'utf8');
  const again = add(env.dir, 'lo-a/01', `  CHẠY test   bằng NODE --test `);
  ok(again);
  assert.match(again.stdout, /đã gặp/);
  assert.equal(fs.readFileSync(env.ledger, 'utf8'), before);
  ok(add(env.dir, 'lo-a/02', '  Chạy TEST bằng node   --test'));
  const list = facts(env.dir);
  assert.equal(list.length, 1, 'khác hoa thường hay khoảng trắng là một sự kiện');
  assert.equal(list[0].state, 'da-xac-nhan');
  assert.equal(list[0].text, FACT, 'giữ nguyên văn lần thêm đầu');
});

test('gỡ sự kiện đổi trạng thái thành đã gỡ kèm ticket và lý do, dòng vẫn còn', (t) => {
  const env = makeWork(t);
  ok(add(env.dir, 'lo-a/01', FACT));
  ok(remove(env.dir, 'lo-b/02', FACT.toUpperCase(), 'repo đã đổi sang vitest'));
  const list = facts(env.dir);
  assert.equal(list.length, 1);
  assert.equal(list[0].state, 'da-go');
  assert.equal(list[0].removedBy, 'lo-b/02');
  assert.equal(list[0].reason, 'repo đã đổi sang vitest');
  assert.deepEqual(list[0].tickets, ['lo-a/01']);
  assert.match(fs.readFileSync(env.ledger, 'utf8'), /repo đã đổi sang vitest/);
  // sự kiện đã gỡ không được xác nhận lại và không đổi sổ
  const before = fs.readFileSync(env.ledger, 'utf8');
  assertRejected(env, add(env.dir, 'lo-a/05', FACT), /đã bị gỡ/);
  assert.equal(fs.readFileSync(env.ledger, 'utf8'), before);
});

test('gỡ sự kiện không có trong sổ: thoát 2, nêu không tìm thấy, không ghi', (t) => {
  const env = makeWork(t);
  assertRejected(env, remove(env.dir, 'lo-a/01', FACT, 'sai'), /không tìm thấy/);
  assert.equal(fs.existsSync(env.ledger), false);
  ok(add(env.dir, 'lo-a/01', FACT));
  assertRejected(env, remove(env.dir, 'lo-a/01', 'sự kiện khác', 'sai'), /không tìm thấy/);
  assertRejected(env, remove(env.dir, 'lo-a/01', FACT, '   '), /lý do gỡ không được rỗng/);
  assertRejected(env, remove(env.dir, 'abc', FACT, 'sai'), /<lô>\/<NN>/);
});

test('sự kiện rỗng, nhiều dòng, quá 200 ký tự, ticket sai dạng: thoát 2, tệp sổ không đổi', (t) => {
  const env = makeWork(t);
  assertRejected(env, add(env.dir, 'lo-a/01', ''), /rỗng/);
  assertRejected(env, add(env.dir, 'lo-a/01', '   '), /rỗng/);
  assertRejected(env, add(env.dir, 'lo-a/01', 'dòng một\ndòng hai'), /một dòng/);
  assertRejected(env, add(env.dir, 'lo-a/01', 'a'.repeat(201)), /201 ký tự/);
  for (const bad of ['01', 'lo-a', 'lo-a/', 'lo-a/x', '/01', 'lo-a/01/02', 'lo a/01']) {
    assertRejected(env, add(env.dir, bad, FACT), /<lô>\/<NN>/);
  }
  assert.equal(fs.existsSync(env.ledger), false);
  ok(add(env.dir, 'lo-a/01', 'b'.repeat(200)));
  assertRejected(env, add(env.dir, 'lo-a/02', 'c\nd'), /một dòng/);
  assertRejected(env, add(env.dir, 'lo-a/02', 'c'.repeat(201)), /201/);
});

test('tệp sổ hỏng định dạng: mọi lệnh ghi và lệnh xem thoát 2, nêu số dòng hỏng, tệp không đổi', (t) => {
  const env = makeWork(t);
  ok(add(env.dir, 'lo-a/01', FACT));
  const good = fs.readFileSync(env.ledger, 'utf8');
  const lines = good.trimEnd().split('\n');
  const corrupt = [...lines, '| tuỳ ý | thiếu cột |'].join('\n') + '\n';
  const badLine = lines.length + 1;
  fs.writeFileSync(env.ledger, corrupt);
  const pattern = new RegExp(`dòng ${badLine}:`);
  assertRejected(env, add(env.dir, 'lo-a/02', 'sự kiện mới'), pattern);
  assertRejected(env, add(env.dir, 'lo-a/02', FACT), pattern);
  assertRejected(env, remove(env.dir, 'lo-a/02', FACT, 'lý do'), pattern);
  assertRejected(env, view(env.dir), pattern);
  assert.equal(fs.readFileSync(env.ledger, 'utf8'), corrupt);
  // trạng thái lạ và trạng thái lệch số ticket cũng là hỏng
  fs.writeFileSync(env.ledger, good.replace('cho-xac-nhan', 'da-xac-nhan'));
  assertRejected(env, add(env.dir, 'lo-a/02', 'x'), /dòng 5:.*không khớp/);
  fs.writeFileSync(env.ledger, 'không phải sổ\n');
  assertRejected(env, add(env.dir, 'lo-a/02', 'x'), /dòng 1:/);
});

test('tệp sổ chưa có: lệnh thêm tạo tệp, lệnh xem báo sổ trống và thoát 0', (t) => {
  const env = makeWork(t);
  const empty = run(['su-kien-xem', env.dir]);
  ok(empty);
  assert.match(empty.stdout, /Sổ sự kiện trống/);
  assert.deepEqual(facts(env.dir), []);
  assert.equal(fs.existsSync(env.ledger), false, 'lệnh xem không tạo tệp');
  ok(add(env.dir, 'lo-a/01', FACT));
  assert.ok(fs.existsSync(env.ledger));
});

test('ký tự | được thoát khi ghi và đọc lại đúng nội dung (kể cả dấu gạch chéo ngược)', (t) => {
  const env = makeWork(t);
  const text = 'dùng a | b và c\\|d; đường dẫn a\\b';
  const reason = 'lý do | có thanh đứng';
  ok(add(env.dir, 'lo-a/01', text));
  assert.match(fs.readFileSync(env.ledger, 'utf8'), /a \\\| b/);
  ok(add(env.dir, 'lo-a/02', text));
  let list = facts(env.dir);
  assert.equal(list.length, 1);
  assert.equal(list[0].text, text);
  assert.equal(list[0].state, 'da-xac-nhan');
  ok(remove(env.dir, 'lo-a/03', text, reason));
  list = facts(env.dir);
  assert.equal(list[0].text, text);
  assert.equal(list[0].reason, reason);
});

test('lệnh xem lọc theo trạng thái, theo lô và vai trò, có đầu ra --json và đầu ra chữ', (t) => {
  const env = makeWork(t);
  ok(add(env.dir, 'lo-a/01', 'sự kiện một'));
  ok(add(env.dir, 'lo-b/01', 'sự kiện một')); // lo-b làm đủ xác nhận
  ok(add(env.dir, 'lo-b/02', 'sự kiện hai')); // lo-b thêm
  ok(add(env.dir, 'lo-a/02', 'sự kiện ba'));
  ok(remove(env.dir, 'lo-c/01', 'sự kiện ba', 'không còn đúng')); // lo-c gỡ
  const texts = (list) => list.map((f) => f.text);
  assert.deepEqual(texts(facts(env.dir, '--trang-thai', 'da-xac-nhan')), ['sự kiện một']);
  assert.deepEqual(texts(facts(env.dir, '--trang-thai', 'cho-xac-nhan')), ['sự kiện hai']);
  assert.deepEqual(texts(facts(env.dir, '--trang-thai', 'da-go')), ['sự kiện ba']);
  assert.deepEqual(texts(facts(env.dir, '--lo', 'lo-b')), ['sự kiện một', 'sự kiện hai']);
  assert.deepEqual(texts(facts(env.dir, '--lo', 'lo-b', '--vai-tro', 'them')), ['sự kiện hai']);
  assert.deepEqual(texts(facts(env.dir, '--lo', 'lo-b', '--vai-tro', 'du-xac-nhan')), ['sự kiện một']);
  assert.deepEqual(texts(facts(env.dir, '--lo', 'lo-c', '--vai-tro', 'go')), ['sự kiện ba']);
  assert.deepEqual(texts(facts(env.dir, '--lo', 'lo-c', '--vai-tro', 'them')), []);
  assert.deepEqual(texts(facts(env.dir, '--lo', 'lo-a', '--trang-thai', 'da-xac-nhan')), ['sự kiện một']);
  assert.deepEqual(texts(facts(env.dir, '--lo', 'lo-khong-co')), []);
  const plain = run(['su-kien-xem', env.dir, '--trang-thai', 'da-xac-nhan']);
  ok(plain);
  assert.match(plain.stdout, /đã xác nhận/);
  assert.match(plain.stdout, /sự kiện một/);
  assert.doesNotMatch(plain.stdout, /sự kiện hai/);
  assertRejected(env, view(env.dir, '--trang-thai', 'la'), /Trạng thái lạ/);
  assertRejected(env, view(env.dir, '--vai-tro', 'go'), /--lo/);
  assertRejected(env, view(env.dir, '--lo', 'lo-a', '--vai-tro', 'la'), /Vai trò lạ/);
});

test('số ticket được chuẩn hoá: lo-a/1, lo-a/01 và lo-a/001 là cùng một ticket (thêm, gỡ, đọc tệp sửa tay)', (t) => {
  const env = makeWork(t);
  ok(add(env.dir, 'lo-a/1', 'x y'));
  const again = add(env.dir, 'lo-a/01', 'x y');
  ok(again);
  assert.match(again.stdout, /đã gặp/);
  ok(add(env.dir, 'lo-a/001', 'x y'));
  let list = facts(env.dir);
  assert.equal(list[0].state, 'cho-xac-nhan');
  assert.deepEqual(list[0].tickets, ['lo-a/01']);
  ok(add(env.dir, 'lo-a/2', 'x y'));
  list = facts(env.dir);
  assert.equal(list[0].state, 'da-xac-nhan');
  assert.deepEqual(list[0].tickets, ['lo-a/01', 'lo-a/02']);
  // tệp sửa tay ghi `lo-a/1; lo-a/01` là trùng ticket, sổ hỏng
  fs.writeFileSync(env.ledger, fs.readFileSync(env.ledger, 'utf8').replace('lo-a/01; lo-a/02', 'lo-a/1; lo-a/01'));
  assertRejected(env, view(env.dir), /dòng 5:/);
  // gỡ ghi ticket đã chuẩn hoá
  const env2 = makeWork(t);
  ok(add(env2.dir, 'lo-a/1', 'z'));
  ok(remove(env2.dir, 'lo-b/3', 'z', 'sai'));
  assert.equal(facts(env2.dir)[0].removedBy, 'lo-b/03');
});
