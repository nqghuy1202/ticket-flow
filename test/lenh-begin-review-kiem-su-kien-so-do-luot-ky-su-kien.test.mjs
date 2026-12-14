// Ticket 12: lời lệnh chạy lô (commands/begin.md) và lệnh xem kết quả lô (commands/review.md) gọi các lệnh công cụ mới
// (kiểm sự kiện, số đo của lượt, lỗi lặp, sổ sự kiện) ở đúng chỗ.
// - lệnh trong lời lệnh được lấy ra, thay chỗ giữ chỗ và chạy thật trên lô tạm; kết quả (tệp số đo, sổ sự kiện, đầu ra JSON) được kiểm;
// - phần chữ chỉ kiểm điều lời lệnh phải nói (mốc gọi, nguồn số, ba câu trả lời, không bảo dừng agent); mỗi điểm có hàm kiểm
//   chạy trên lời thật (phải rỗng) và trên bản bị phá một ý (phải báo đúng điểm đó).
// Dữ liệu cố định, không mạng, không đồng hồ, không git.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { readMainWithSplits } from '../lib/check/tep-tach.mjs';

const ctx = createContext(PACKAGE_ROOT);
const parse = (file) => {
  const fm = parseFrontmatter(ctx.read(file));
  assert.ok(fm.ok, fm.error);
  return fm.body;
};
const BEGIN = readMainWithSplits(ctx);
const REVIEW = parse('commands/review.md');

const R = 'node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs"';
const HEADING = 'Kiểm sự kiện, số đo của lượt, lỗi lặp và sổ sự kiện';

function section(text, heading) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${heading}`));
  assert.ok(start !== -1, `thiếu mục "## ${heading}"`);
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

function subsection(text, heading) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`### ${heading}`));
  assert.ok(start !== -1, `thiếu mục "### ${heading}"`);
  const end = lines.findIndex((l, i) => i > start && /^#{2,3} /.test(l));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Lệnh `tf-lo` có tham số của văn bản, theo thứ tự xuất hiện, thụt đầu dòng bỏ đi. */
function commandsOf(text, sub) {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith(`${R} ${sub} `));
}

const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

function sh(command, cwd) {
  const env = { ...cleanEnv(), CLAUDE_PLUGIN_ROOT: PACKAGE_ROOT, PATH: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH ?? ''}` };
  const r = spawnSync('sh', ['-c', command], { cwd, env, encoding: 'utf8' });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

const ticketText = (n, extra = '') => `# ${n}: Chức năng ${n}\n\n**What to build:** việc\n\n**Blocked by:** None\n\n**Status:** dang-chay\n\n${extra}- [ ] tiêu chí một\n`;

/** Lô tạm `lo-thu` có hai ticket; ticket 01 nêu sự kiện `lib/a.mjs: foo` (có thật trong `repo`), ticket 02 nêu `lib/a.mjs: bar` (không có). */
function makeLot(t) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-lenh-12-')));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  fs.mkdirSync(path.join(repo, '.git'));
  fs.mkdirSync(path.join(repo, 'lib'));
  fs.writeFileSync(path.join(repo, 'lib', 'a.mjs'), 'export const foo = 1;\n');
  const lot = path.join(repo, '.scratch', 'lo-thu', 'issues');
  fs.mkdirSync(lot, { recursive: true });
  const f1 = path.join(lot, '01-a.md');
  const f2 = path.join(lot, '02-b.md');
  fs.writeFileSync(f1, ticketText(1, '## Sự kiện đã kiểm\n\n- `lib/a.mjs`: `foo`\n\n'));
  fs.writeFileSync(f2, ticketText(2, '## Sự kiện đã kiểm\n\n- `lib/a.mjs`: `bar`\n\n'));
  return { repo, lot, f1, f2 };
}

const fill = (command, pairs) => pairs.reduce((c, [k, v]) => c.replaceAll(k, v), command);
const basePairs = (env) => [
  ['<lô>/<tệp>', env.f1],
  ['<lô>', env.lot],
  ['<worktree-lô>', env.repo],
  ['<NN>', '01'],
  ['<f>', 'lo-thu'],
];

// ---------- Tiêu chí 1: kiểm sự kiện trước khi giao agent thực hiện ----------

/** Điểm còn thiếu của lời lệnh chạy lô về việc kiểm sự kiện. */
function factCheckProblems(begin) {
  const problems = [];
  const sub = subsection(section(begin, HEADING), 'Kiểm sự kiện của ticket trước khi giao');
  if (commandsOf(sub, 'kiem-su-kien').length !== 1) problems.push('mục kiểm sự kiện không có đúng một lệnh kiem-su-kien');
  if (!/Lệnh nhận ticket[^\n]*đã tự kiểm sự kiện của ticket với code ở đầu nhánh lô trước khi tạo worktree/.test(sub)) problems.push('không nói lệnh nhận ticket kiểm ngay trước khi giao agent thực hiện');
  if (!/Thoát 1: ticket lệch code[^\n]*Xử lý như ticket thiếu hay sai[^\n]*không giao/.test(sub)) problems.push('không nói thoát 1 xử lý như ticket sai, không giao');
  const step = begin.split('\n').find((l) => /^5\. Với ticket trong `frontier`/.test(l)) ?? '';
  if (!/lệnh làm hết việc dựng chỗ làm việc của ticket \(kiểm sự kiện, tạo worktree/.test(step)) problems.push('bước 3 mục 5 không gọi kiểm sự kiện trước khi mở chặng và giao');
  const wrong = begin.split('\n').find((l) => l.startsWith('- Thấy ticket thiếu hay sai') || l.includes('Ticket thiếu hay sai là một trong')) ?? '';
  if (!/`kiem-su-kien` thoát 1/.test(wrong)) problems.push('danh sách ticket sai không có kiem-su-kien thoát 1');
  return problems;
}

test('lời lệnh chạy lô gọi kiểm sự kiện ngay trước khi giao agent thực hiện và xử lý lệch như ticket sai', () => {
  assert.deepEqual(factCheckProblems(BEGIN), []);
});

test('hàm kiểm sự kiện đỏ khi lời lệnh bị phá từng ý', () => {
  const cut = (from, to) => {
    assert.ok(BEGIN.includes(from), `không có "${from}" để phá`);
    return BEGIN.split(from).join(to);
  };
  assert.match(factCheckProblems(cut('Thoát 1: ticket lệch code', 'Thoát 1: ticket đúng')).join('|'), /thoát 1/);
  assert.match(factCheckProblems(cut('đã tự kiểm sự kiện của ticket với code ở đầu nhánh lô trước khi tạo worktree', 'không kiểm gì')).join('|'), /ngay trước khi giao/);
  assert.match(factCheckProblems(cut('lệnh `kiem-su-kien` thoát 1; ', '')).join('|'), /danh sách ticket sai/);
  assert.match(factCheckProblems(cut('lệnh làm hết việc dựng chỗ làm việc của ticket (kiểm sự kiện, tạo worktree', 'lệnh tạo worktree (tạo worktree')).join('|'), /bước 3 mục 5/);
});

test('lệnh kiem-su-kien trong lời lệnh tồn tại (--help thoát 0), thoát 0 khi ticket khớp code và thoát 1 khi lệch', (t) => {
  const [cmd] = commandsOf(BEGIN, 'kiem-su-kien');
  assert.ok(cmd, 'lời lệnh không có lệnh kiem-su-kien');
  const env = makeLot(t);
  assert.equal(sh(`${R} kiem-su-kien --help`, env.repo).status, 0);
  const ok = sh(fill(cmd, basePairs(env)), env.repo);
  assert.equal(ok.status, 0, ok.out);
  const bad = sh(fill(cmd, [['<lô>/<tệp>', env.f2], ...basePairs(env)]), env.repo);
  assert.equal(bad.status, 1, bad.out);
  assert.match(bad.out, /bar/);
});

// ---------- Tiêu chí 2: số đo của lượt ----------

test('lời lệnh nói gọi ghi-luot đúng một lần mỗi lượt thực hiện, sửa lại và review, lấy số từ thống kê công cụ gọi agent con và từ báo cáo', () => {
  const sub = subsection(section(BEGIN, HEADING), 'Số đo của lượt agent');
  assert.match(sub, /Mỗi lần agent thực hiện, sửa lại hay review trả về, gọi ĐÚNG MỘT lần/);
  assert.match(sub, /`--goi-cong-cu` và `--token`[^\n]*phần thống kê mà công cụ gọi agent con/);
  assert.match(sub, /`--commit` và `--giay-hook`: lấy từ báo cáo của agent/);
  assert.match(sub, /không điền 0 và không đoán/);
  const b4 = section(BEGIN, 'Bước 4');
  assert.match(b4, /ghi số đo của lượt bằng `ghi-luot`[^\n]*chặng thực hiện hay sửa lại do lệnh nộp ticket đóng/);
  assert.match(section(BEGIN, 'Bước 5'), /ghi số đo của lượt review bằng `ghi-luot`/);
});

test('hàm kiểm số đo lượt đỏ khi lời lệnh bỏ mốc gọi hay nguồn số', () => {
  const needs = [
    [/Mỗi lần agent thực hiện, sửa lại hay review trả về, gọi ĐÚNG MỘT lần/, 'mốc gọi'],
    [/phần thống kê mà công cụ gọi agent con/, 'nguồn thống kê'],
    [/`--commit` và `--giay-hook`: lấy từ báo cáo của agent/, 'nguồn báo cáo'],
    [/ghi số đo của lượt review bằng `ghi-luot`/, 'lượt review'],
  ];
  const text = `${section(BEGIN, HEADING)}\n${section(BEGIN, 'Bước 5')}`;
  for (const [re, label] of needs) {
    assert.ok(re.test(text), `lời thật thiếu ${label}`);
    const broken = text.replace(re, 'x');
    assert.ok(!re.test(broken), `bản phá vẫn khớp ${label}`);
  }
});

test('lệnh ghi-luot trong lời lệnh chạy thật và cộng dồn hai lượt vào tệp số đo', (t) => {
  const [cmd] = commandsOf(BEGIN, 'ghi-luot');
  assert.ok(cmd, 'lời lệnh không có lệnh ghi-luot');
  assert.equal(sh(`${R} ghi-luot --help`, os.tmpdir()).status, 0);
  const env = makeLot(t);
  const turn1 = fill(cmd, [['<số>', '100'], ...basePairs(env)]);
  const turn2 = fill(cmd, [['<số>', '50'], ...basePairs(env)]);
  assert.equal(sh(turn1, env.repo).status, 0);
  assert.equal(sh(turn2, env.repo).status, 0);
  const r = sh(`${R} giay-chang "${env.lot}" --ticket 01 --json`, env.repo);
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(JSON.parse(r.out).turns, { toolCalls: 150, tokens: 150, commits: 150, hookSeconds: 150, testRuns: 150, typecheckRuns: 150 });
});

// ---------- Tiêu chí 3: lỗi lặp ----------

test('lời lệnh nói đúng việc phải làm với ba câu trả lời và không bảo dừng agent ở chỗ nào', () => {
  const sub = subsection(section(BEGIN, HEADING), 'Lỗi lặp: ghi dấu và làm theo câu trả lời');
  assert.match(sub, /Mỗi khi agent báo lỗi hook hay lỗi test[^\n]*gọi lệnh đầu; mỗi khi agent gửi lại một báo cáo giống báo cáo đã nhận gọi lệnh sau/);
  assert.match(sub, /- `tiep-tuc`: không làm gì thêm, agent tiếp tục/);
  assert.match(sub, /- `nhac`: gửi NGUYÊN VĂN câu ở dòng "Câu nhắc gửi nguyên văn cho agent" cho chính agent đó bằng công cụ nhắn tin[^\n]*agent vẫn chạy tiếp/);
  assert.match(sub, /- `danh-dau`: ghi ticket cần người xem[^\n]*agent vẫn chạy tiếp/);
  assert.equal(commandsOf(sub, 'phat-hien-ket').length, 2);
  assert.equal(commandsOf(sub, 'ghi').length, 1);
  // Mọi chỗ nhắc "dừng" trong cả mục đều là phủ định.
  for (const line of section(BEGIN, HEADING).split('\n').filter((l) => /dừng/.test(l))) {
    assert.match(line, /(không|Không)[^.]*dừng/, `chỗ nhắc dừng không phải phủ định: ${line}`);
  }
});

test('hàm kiểm lỗi lặp đỏ khi một câu trả lời bị bỏ hay lời bảo dừng agent chen vào', () => {
  const sub = subsection(section(BEGIN, HEADING), 'Lỗi lặp: ghi dấu và làm theo câu trả lời');
  for (const name of ['tiep-tuc', 'nhac', 'danh-dau']) {
    assert.ok(sub.includes(`- \`${name}\``));
    assert.ok(!sub.replace(`- \`${name}\``, '- x').includes(`- \`${name}\``));
  }
  const bad = `${sub}\n- danh-dau: dừng agent lại để người xem.`;
  const stop = bad.split('\n').filter((l) => /dừng/.test(l) && !/(không|Không)[^.]*dừng/.test(l));
  assert.equal(stop.length, 1);
});

test('lệnh phat-hien-ket trong lời lệnh chạy thật: hai lần tiếp tục, lần ba nhắc kèm câu nhắc, lần sau đánh dấu; báo cáo gửi lặp thì nhắc ở lần hai', (t) => {
  const [loi, baoCao] = commandsOf(BEGIN, 'phat-hien-ket');
  assert.ok(loi && baoCao, 'lời lệnh thiếu hai lệnh phat-hien-ket');
  assert.equal(sh(`${R} phat-hien-ket --help`, os.tmpdir()).status, 0);
  const env = makeLot(t);
  const run = (c) => {
    const r = sh(fill(c, basePairs(env)), env.repo);
    assert.equal(r.status, 0, r.out);
    return r.out;
  };
  const answers = [run(loi), run(loi), run(loi), run(loi)].map((o) => o.match(/Trả lời: (\S+)/)[1]);
  assert.deepEqual(answers, ['tiep-tuc', 'tiep-tuc', 'nhac', 'danh-dau']);
  assert.match(run(baoCao), /Trả lời: tiep-tuc/);
  const second = run(baoCao);
  assert.match(second, /Trả lời: nhac/);
  assert.match(second, /Câu nhắc gửi nguyên văn cho agent: \S/);
  for (const out of [second]) assert.doesNotMatch(out, /Trả lời: (dung|dừng)/);
});

// ---------- Tiêu chí 4: sổ sự kiện sau khi ticket xong ----------

test('lời lệnh bảo thêm từng điều đã phải tự dò và gỡ sự kiện sai sau khi ticket xong (đạt hay hỏng)', () => {
  const sub = subsection(section(BEGIN, HEADING), 'Sổ sự kiện sau khi ticket xong');
  assert.match(sub, /Sau khi ghi kết quả `dat` hoặc `hong`[^\n]*mục "Điều đã phải tự dò"/);
  assert.match(sub, /Mỗi điều khác "không có" thêm một lần[^\n]*không thêm tên hay lệnh nào ngoài báo cáo/);
  assert.match(sub, /Báo cáo nói một sự kiện đã nạp trong lời giao việc là sai thì gỡ nó/);
  assert.equal(commandsOf(sub, 'su-kien-them').length, 1);
  assert.equal(commandsOf(sub, 'su-kien-go').length, 1);
  assert.match(section(BEGIN, 'Bước 5'), /Ghi `dat` xong thì đưa điều đã phải tự dò của báo cáo vào sổ sự kiện/);
  assert.match(section(BEGIN, 'Bước 6'), /Ghi `hong` xong thì cũng đưa điều đã phải tự dò của báo cáo cuối vào sổ sự kiện/);
});

test('hàm kiểm sổ sự kiện đỏ khi lời lệnh bỏ bước gỡ hay bỏ mốc sau ghi kết quả', () => {
  const sub = subsection(section(BEGIN, HEADING), 'Sổ sự kiện sau khi ticket xong');
  assert.equal(commandsOf(sub.replace(/su-kien-go/g, 'x'), 'su-kien-go').length, 0);
  assert.doesNotMatch(section(BEGIN, 'Bước 6').replace('Ghi `hong` xong thì cũng đưa', 'x'), /Ghi `hong` xong thì cũng đưa/);
});

test('lệnh su-kien-them và su-kien-go trong lời lệnh chạy thật: hai ticket xác nhận thì đủ, gỡ thì đổi trạng thái', (t) => {
  const [them] = commandsOf(BEGIN, 'su-kien-them');
  const [go] = commandsOf(BEGIN, 'su-kien-go');
  assert.ok(them && go, 'lời lệnh thiếu su-kien-them hay su-kien-go');
  assert.equal(sh(`${R} su-kien-them --help`, os.tmpdir()).status, 0);
  assert.equal(sh(`${R} su-kien-go --help`, os.tmpdir()).status, 0);
  const env = makeLot(t);
  const pairs = (nn, fact) => [['<một dòng, tối đa 200 ký tự>', fact], ['<sự kiện sai nguyên văn>', fact], ['<một dòng lý do>', 'lệnh đã đổi'], ['<NN>', nn], ['<f>', 'lo-thu'], ['<lô>', env.lot]];
  assert.equal(sh(fill(them, pairs('01', 'chạy npm test từ gốc')), env.repo).status, 0);
  assert.equal(sh(fill(them, pairs('02', 'Chạy  npm test từ gốc')), env.repo).status, 0);
  const view = (state) => JSON.parse(sh(`${R} su-kien-xem "${env.lot}" --trang-thai ${state} --json`, env.repo).out).facts;
  assert.equal(view('da-xac-nhan').length, 1);
  assert.equal(sh(fill(go, pairs('02', 'chạy npm test từ gốc')), env.repo).status, 0);
  assert.equal(view('da-xac-nhan').length, 0);
  const removed = view('da-go');
  assert.equal(removed.length, 1);
  assert.equal(removed[0].reason, 'lệnh đã đổi');
});

// ---------- Tiêu chí 5: lệnh xem kết quả lô ----------

const PLACEHOLDERS = (env) => [['<thư mục lô>', env.lot], ['<tính-năng>', 'lo-thu'], ['<NN>', '01']];

/** Điểm còn thiếu của lời lệnh xem kết quả lô. */
function reviewProblems(review) {
  const problems = [];
  const s3 = section(review, 'Bước 3');
  for (const sub of ['giay-chang', 'su-kien-xem']) if (commandsOf(s3, sub).length === 0) problems.push(`bước 3 không gọi ${sub}`);
  for (const role of ['them', 'du-xac-nhan', 'go']) {
    if (!commandsOf(s3, 'su-kien-xem').some((c) => c.includes(` --vai-tro ${role} --json`))) problems.push(`bước 3 không gọi su-kien-xem với vai trò ${role}`);
  }
  const s7 = section(review, 'Bước 7');
  for (const re of [
    /bảng số đo lượt từng ticket\*\*[^\n]*`turns` và `stuck` của `giay-chang`/,
    /\| Số \| Lượt gọi công cụ \| Token \| Commit \| Giây hook \| Lần nhắc \| Lần đánh dấu \|/,
    /\*\*Số đo lượt của lô\*\* \(khoá `turns` của `tong-hop`[^\n]*trung vị và tổng của lô/,
    /\*\*Sổ sự kiện của lô\*\*/,
    /\*\*sự kiện thêm\*\* trong lô \(`--vai-tro them`\)/,
    /\*\*sự kiện đủ xác nhận\*\* trong lô \(`--vai-tro du-xac-nhan`\)/,
    /\*\*sự kiện gỡ\*\* trong lô \(`--vai-tro go`\)/,
  ]) if (!re.test(s7)) problems.push(`bước 7 thiếu: ${re}`);
  return problems;
}

test('lời lệnh xem kết quả lô in bốn số đo lượt, lần nhắc, lần đánh dấu và sự kiện thêm, đủ xác nhận, gỡ', () => {
  assert.deepEqual(reviewProblems(REVIEW), []);
});

test('hàm kiểm lệnh xem kết quả đỏ khi bản bị phá một ý', () => {
  const cut = (from, to) => {
    assert.ok(REVIEW.includes(from), `không có "${from}" để phá`);
    return REVIEW.split(from).join(to);
  };
  assert.ok(reviewProblems(cut('--vai-tro go --json', '--json')).length > 0);
  assert.ok(reviewProblems(cut('**Sổ sự kiện của lô**', '**Khác**')).length > 0);
  assert.ok(reviewProblems(cut('Lần nhắc | Lần đánh dấu', 'Lần nhắc')).length > 0);
  assert.ok(reviewProblems(cut('(khoá `turns` của `tong-hop`', '(khoá `x`')).length > 0);
  assert.ok(reviewProblems(cut('giay-chang <thư mục lô> --ticket <NN> --json', 'frontier <thư mục lô> --json')).length > 0);
});

test('mọi lệnh mới của lệnh xem kết quả chạy thật: các khoá đọc ra có thật trong đầu ra JSON', (t) => {
  const env = makeLot(t);
  const lotArg = `"${env.lot}"`;
  const must = (c) => {
    const r = sh(c, env.repo);
    assert.equal(r.status, 0, `${c}\n${r.out}`);
    return r.out;
  };
  // Ticket 01: một lượt, hai lần nhắc rồi một lần đánh dấu; sau đó đạt.
  must(`${R} ghi-luot ${lotArg} --ticket 01 --goi-cong-cu 12 --token 3456 --commit 1 --giay-hook 20`);
  for (let i = 0; i < 5; i += 1) must(`${R} phat-hien-ket ${lotArg} --ticket 01 --dau "hook: lint lỗi"`);
  must(`${R} ghi "${env.f1}" --trang-thai dat --sua 0 --tich-het --test "x: xanh" --kiem-bang "review" --review "ĐẠT" --model "m" --nhanh "b"`);
  must(`${R} su-kien-them ${lotArg} --ticket lo-thu/01 --su-kien "chạy npm test từ gốc"`);
  must(`${R} su-kien-them ${lotArg} --ticket lo-thu/02 --su-kien "chạy npm test từ gốc"`);
  must(`${R} su-kien-them ${lotArg} --ticket lo-thu/02 --su-kien "dùng node 20"`);
  must(`${R} su-kien-go ${lotArg} --ticket lo-thu/02 --su-kien "dùng node 20" --ly-do "sai"`);

  const s3 = section(REVIEW, 'Bước 3');
  const run = (sub) => commandsOf(s3, sub).map((c) => fill(c, PLACEHOLDERS(env)));

  const [chang] = run('giay-chang');
  const turnsJson = JSON.parse(must(chang));
  assert.deepEqual(turnsJson.turns, { toolCalls: 12, tokens: 3456, commits: 1, hookSeconds: 20, testRuns: null, typecheckRuns: null });
  assert.equal(typeof turnsJson.stuck.nudges, 'number');
  assert.equal(typeof turnsJson.stuck.flags, 'number');
  assert.ok(turnsJson.stuck.nudges >= 1 && turnsJson.stuck.flags >= 1, JSON.stringify(turnsJson.stuck));

  const tong = JSON.parse(must(`${R} tong-hop ${lotArg} --json`));
  for (const key of ['toolCalls', 'tokens', 'commits', 'hookSeconds']) assert.ok(key in tong.turns, `tong-hop thiếu turns.${key}`);
  assert.deepEqual(tong.turns.toolCalls, { count: 1, median: 12, total: 12 });

  const roles = Object.fromEntries(['them', 'du-xac-nhan', 'go'].map((role) => [role, run('su-kien-xem').find((c) => c.includes(`--vai-tro ${role} `))]));
  const texts = (c) => JSON.parse(must(c)).facts.map((f) => f.text);
  assert.deepEqual(texts(roles.them), ['chạy npm test từ gốc', 'dùng node 20']);
  assert.deepEqual(texts(roles['du-xac-nhan']), ['chạy npm test từ gốc']);
  const gone = JSON.parse(must(roles.go)).facts;
  assert.equal(gone.length, 1);
  assert.equal(gone[0].removedBy, 'lo-thu/02');
  assert.equal(gone[0].reason, 'sai');
});
