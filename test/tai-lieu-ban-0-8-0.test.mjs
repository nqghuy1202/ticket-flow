// Tài liệu và bản kê của bản 0.8.0 ("đúng ngay lượt đầu"): các mục của hướng dẫn, mục chuyển từ 0.7.0, phiên bản, bảng cấu hình
// khớp công cụ cấu hình, chữ cũ đã gỡ, bản đồ hệ thống. Ví dụ ticket và danh sách trường được kiểm bằng cách chạy công cụ thật.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PACKAGE_ROOT, checkPackage, formatProblems } from '../lib/check/index.mjs';
import { DEFAULTS } from '../lib/config/index.mjs';

const read = (rel) => fs.readFileSync(path.join(PACKAGE_ROOT, rel), 'utf8');
const guide = read('docs/huong-dan.md');
const readme = read('README.md');
const TF_LO = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const TF_CONFIG = path.join(PACKAGE_ROOT, 'bin', 'tf-config.mjs');

/** Phần của một mục `## <tiêu đề>` tới mục `## ` kế tiếp. */
function section(text, title) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.trim() === `## ${title}`);
  assert.ok(start >= 0, `thiếu mục "${title}"`);
  const out = [];
  let fenced = false;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^```/.test(lines[i])) fenced = !fenced;
    if (!fenced && /^## /.test(lines[i])) break;
    out.push(lines[i]);
  }
  return out.join('\n');
}

function listMarkdown(dir) {
  const out = [];
  for (const e of fs.readdirSync(path.join(PACKAGE_ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) out.push(...listMarkdown(rel));
    else if (e.name.endsWith('.md')) out.push(rel);
  }
  return out;
}

const tool = (script, args, options = {}) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', ...options });
const helpRun = tool(TF_LO, []);
const HELP = helpRun.stdout + helpRun.stderr;

// ---------- Tiêu chí 1: các mục của hướng dẫn và ví dụ ticket qua lệnh kiểm lô ----------

const SECTIONS = [
  ['Ba mục mới của ticket và nguồn sửa', [/## Kế hoạch thực hiện/, /## Vùng ảnh hưởng/, /## Mẫu thật đã xem/, /\*\*Nguồn sửa:\*\*/, /`ghi chú review`/, /`người dùng báo`/, /`nhánh lô cũ`/, /`vòng thử`/, /phải sửa theo/, /phải giữ/, /Không chép nội dung dòng dữ liệu/, /chỉ bị cảnh báo/]],
  ['Kiểm kế hoạch lúc nhận ticket', [/`tf-lo nhan-ticket`/, /code ở đầu nhánh lô/, /tạo mới/, /`can-nguoi`/, /thoát 3/, /không đoán/]],
  ['Hai lớp kiểm của mỗi ticket', [/Lớp 1: kiểm khi nộp/, /Lớp 2: kiểm đầy đủ sau gộp/, /`submitTestCommand`/, /`submitLintCommand`/, /`generatedFilePatterns`/, /Gom nhóm/, /Tìm thủ phạm/, /`kiem-dot-gop`/, /`tf-lo kiem-ke-tiep`/, /`tf-lo lo-xanh`/, /`moi-dot`/, /`cuoi-lo`/]],
  ['Ghi chú của review', [/Sửa ngay/, /Để sau/, /`sua-ghi-chu`/, /không tính là lần trượt/, /`tf-lo ghi-chu-sau/, /Ghi chú đáng thành ticket/, /không được gọi lại/]],
  ['Hai câu hỏi một lần của lệnh chạy lô', [/Môi trường thử trống/, /`tf-lo hoi-moi-truong-thu`/, /`tf-lo ghi-tra-loi-moi-truong-thu`/, /Nhánh lô lỗi thời/, /`staleLot`/, /59 commit/]],
  ['Số đo làm lại và đích 180 giây', [/Ticket sửa/, /Giây làm lại/, /3\.832/, /9\.056/, /42%/, /110 giây thực hiện cộng 60 giây review/, /vượt 20 giây/, /256 giây/, /chỉ để đo và báo/, /trượt review vẫn được tính là làm lại/]],
];

for (const [title, patterns] of SECTIONS) {
  test(`hướng dẫn có mục "${title}" nêu đủ ý chính`, () => {
    const s = section(guide, title);
    for (const re of patterns) assert.match(s, re, `mục "${title}" thiếu ${re}`);
  });
}

test('mọi lệnh con tf-lo nêu trong các mục mới của hướng dẫn có thật trong công cụ', () => {
  const titles = SECTIONS.map(([t]) => t);
  const used = new Set();
  for (const title of titles) for (const m of section(guide, title).matchAll(/`tf-lo ([a-z][a-z-]*)/g)) used.add(m[1]);
  for (const name of ['nhan-ticket', 'kiem-ke-tiep', 'lo-xanh', 'ghi-chu-sau', 'hoi-moi-truong-thu', 'ghi-tra-loi-moi-truong-thu']) assert.ok(used.has(name), `các mục mới không nhắc ${name}`);
  for (const name of used) assert.ok(HELP.includes(`  ${name} `), `công cụ không có lệnh con ${name}`);
});

/** Khối ```markdown đầu tiên của mục: ví dụ ticket. */
function exampleTicket() {
  const s = section(guide, 'Ba mục mới của ticket và nguồn sửa');
  const m = /```markdown\n([\s\S]*?)\n```/.exec(s);
  assert.ok(m, 'mục thiếu khối ví dụ ticket');
  return m[1];
}

/** Dựng thư mục lô tạm một ticket rồi chạy `tf-lo kiem --json`. */
function kiem(ticketText) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-vd-'));
  try {
    const dir = path.join(root, 'xuat-csv', 'issues');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, '07-vi-du.md'), ticketText);
    const r = tool(TF_LO, ['kiem', dir, '--json']);
    return { status: r.status, json: JSON.parse(r.stdout), stderr: r.stderr };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test('ví dụ ticket trong hướng dẫn qua lệnh kiểm lô: không lỗi, không cảnh báo, đủ ba mục và dòng nguồn sửa đọc đúng', () => {
  const r = kiem(exampleTicket());
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.json.errors, []);
  // Lô tạm không có thẻ mục tiêu: cảnh báo riêng của thẻ không thuộc phép thử này.
  assert.deepEqual(r.json.warnings.filter((w) => w.code !== 'khong-co-the'), []);
  const t = r.json.tickets[0];
  assert.equal(t.fixSource, 'ghi-chu-review');
  assert.ok(t.plan && t.plan.commit && t.plan.edits.length > 0 && t.plan.creates.length > 0 && t.plan.tests.length > 0, 'kế hoạch đủ tệp sửa, tệp tạo mới, test, commit');
  assert.ok(t.impact && t.impact.entries.some((e) => e.label === 'phai-sua-theo') && t.impact.entries.some((e) => e.label === 'phai-giu' && e.tests.length > 0) && t.impact.search);
  assert.ok(t.realSamples.length > 0);
});

test('bộ kiểm lô thật sự soi ví dụ: bỏ mục kế hoạch thì có cảnh báo, bỏ commit lúc lập thì có lỗi lô', () => {
  const example = exampleTicket();
  const noPlan = kiem(example.replace(/## Kế hoạch thực hiện[\s\S]*?(?=## Vùng ảnh hưởng)/, ''));
  assert.equal(noPlan.status, 0);
  assert.ok(noPlan.json.warnings.some((w) => /Kế hoạch thực hiện/.test(JSON.stringify(w))), 'thiếu cảnh báo mục kế hoạch');
  const noCommit = kiem(example.replace(/^- Commit lúc lập:.*\n/m, ''));
  assert.equal(noCommit.status, 1);
  assert.ok(noCommit.json.errors.length > 0);
});

// ---------- Tiêu chí 2: mục "Chuyển từ 0.7.0" và câu gói không hứa không lỗi ----------

test('hướng dẫn có mục "Chuyển từ 0.7.0" nêu đủ bốn điểm chuyển', () => {
  const s = section(guide, 'Chuyển từ 0.7.0');
  // 1. Lô đang dở chạy tiếp; ticket thiếu ba mục chỉ bị cảnh báo; "sinh từ vòng thử" vẫn đọc được.
  assert.match(s, /Lô đang dở vẫn chạy tiếp/);
  assert.match(s, /thiếu ba mục mới[^\n]*chỉ bị `tf-lo kiem` cảnh báo/);
  assert.match(s, /"sinh từ vòng thử" vẫn đọc được/);
  // 2. Ba trường cấu hình mới mặc định trống.
  for (const f of ['submitTestCommand', 'submitLintCommand', 'generatedFilePatterns']) assert.match(s, new RegExp(`\`${f}\``));
  assert.match(s, /Ba trường cấu hình mới mặc định trống/);
  // 3. Mục tiêu thời gian ticket 600 -> 180, nay gồm cả review.
  assert.match(s, /đổi từ 600 xuống 180 giây, và nay gồm cả review/);
  // 4. Thời điểm kiểm đầy đủ có tác dụng trở lại; muốn giữ một lượt cuối lô thì đặt cuoi-lo.
  assert.match(s, /có tác dụng trở lại/);
  assert.match(s, /giữ một lượt cuối lô[^\n]*đặt `cuoi-lo`/);
});

test('hướng dẫn nói rõ gói chỉ đo và báo chứ không hứa không lỗi, nêu hai số theo dõi', () => {
  const s = section(guide, 'Gói không hứa không lỗi');
  assert.match(s, /Gói không hứa "không lỗi"/);
  assert.match(s, /đo và báo/);
  assert.match(s, /tỉ lệ đạt lượt đầu/);
  assert.match(s, /tỉ lệ làm lại/);
});

// ---------- Tiêu chí 3: phiên bản ----------

// Từ bản 0.9.0 số phiên bản cụ thể do tai-lieu-ban-0-9-0 khoá; ở đây chỉ giữ ý: ba nơi khớp nhau và không cũ hơn 0.8.0.
test('bản kê gói, dòng phiên bản của README (tiếng Việt và tiếng Anh) khớp nhau và không cũ hơn 0.8.0', () => {
  const manifest = JSON.parse(read('.claude-plugin/plugin.json'));
  const [major, minor] = manifest.version.split('.').map(Number);
  assert.ok(major > 0 || minor >= 8, `phiên bản ${manifest.version} cũ hơn 0.8.0`);
  const vi = readme.split('\n').find((l) => l.startsWith('**Phiên bản hiện tại:**'));
  assert.ok((vi ?? '').startsWith(`**Phiên bản hiện tại:** ${manifest.version} `), `dòng tiếng Việt lệch bản kê (${manifest.version})`);
  const en = readme.split('\n').find((l) => l.startsWith('**Current version:**'));
  assert.ok((en ?? '').startsWith(`**Current version:** ${manifest.version} `), `dòng tiếng Anh lệch bản kê (${manifest.version})`);
  const market = JSON.parse(read('.claude-plugin/marketplace.json'));
  for (const p of market.plugins ?? []) if (typeof p.version === 'string') assert.equal(p.version, manifest.version);
});

// ---------- Tiêu chí 4: bảng cấu hình khớp công cụ cấu hình ----------

/** Danh sách khoá mà công cụ cấu hình chấp nhận (lấy từ thông báo khoá lạ của lệnh propose). */
function acceptedKeys() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-cfg-'));
  try {
    const r = tool(TF_CONFIG, ['propose', '--repo', dir, '--set', 'khoaLaChoTest=1']);
    assert.equal(r.status, 2);
    const m = /khoá hợp lệ: ([^\n]+)/.exec(r.stderr);
    assert.ok(m, `không đọc được danh sách khoá: ${r.stderr}`);
    return m[1].split(', ').map((k) => k.trim());
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** Các khoá (mã trong dấu `) ở cột đầu của một bảng cấu hình Markdown. */
function tableKeys(text) {
  const keys = [];
  for (const line of text.split('\n')) {
    const m = /^\| ((?:`[A-Za-z][A-Za-z0-9.]*`(?:, )?)+) \|/.exec(line);
    if (m) keys.push(...[...m[1].matchAll(/`([^`]+)`/g)].map((x) => x[1]));
  }
  return keys;
}

const covers = (listed, key) => listed.some((k) => k === key || key.startsWith(`${k}.`));

test('mọi khoá trong bảng cấu hình của hướng dẫn được công cụ cấu hình chấp nhận, và mọi khoá công cụ hiện ra đều có trong bảng', () => {
  const accepted = acceptedKeys();
  const listed = tableKeys(section(guide, '1. Thiết lập một dự án'));
  assert.ok(listed.length > 25, 'không đọc được bảng cấu hình');
  for (const k of listed) assert.ok(accepted.some((a) => a === k || a.startsWith(`${k}.`)), `bảng nêu khoá công cụ không chấp nhận: ${k}`);
  for (const a of accepted) assert.ok(covers(listed, a), `công cụ có khoá ${a} mà bảng không có`);
});

test('bảng cấu hình của README chỉ nêu khoá công cụ chấp nhận, và có đủ ba trường mới cùng hai trường đổi', () => {
  const accepted = acceptedKeys();
  const listed = tableKeys(section(readme, 'Đúng ngay lượt đầu (bản 0.8.0)'));
  for (const k of listed) assert.ok(accepted.includes(k), `README nêu khoá công cụ không chấp nhận: ${k}`);
  for (const k of ['submitTestCommand', 'submitLintCommand', 'generatedFilePatterns', 'ticketTargetSeconds', 'fullCheckTiming']) assert.ok(listed.includes(k), `README thiếu ${k}`);
  const english = tableKeys(section(readme, 'Right the first time (0.8.0)'));
  assert.deepEqual([...english].sort(), [...listed].sort(), 'bảng tiếng Anh và tiếng Việt khác tập khoá');
});

test('mặc định trong bảng của hướng dẫn và README khớp mặc định thật của ba trường mới và mục tiêu 180', () => {
  assert.equal(DEFAULTS.ticketTargetSeconds, 180);
  assert.equal(DEFAULTS.submitTestCommand, '');
  assert.equal(DEFAULTS.submitLintCommand, '');
  assert.deepEqual(DEFAULTS.generatedFilePatterns, []);
  const row = (text, key) => text.split('\n').find((l) => l.startsWith(`| \`${key}\` |`));
  for (const [text, name] of [[guide, 'hướng dẫn'], [readme, 'README']]) {
    assert.match(row(text, 'ticketTargetSeconds') ?? '', /\| 180 \|$/, `${name}: mặc định ticketTargetSeconds`);
    assert.match(row(text, 'submitTestCommand') ?? '', /\| (trống|empty) \|$/, `${name}: mặc định submitTestCommand`);
    assert.match(row(text, 'submitLintCommand') ?? '', /\| (trống|empty) \|$/, `${name}: mặc định submitLintCommand`);
    assert.match(row(text, 'generatedFilePatterns') ?? '', /\| `\[\]` \|$/, `${name}: mặc định generatedFilePatterns`);
  }
});

// ---------- Tiêu chí 5: không còn chữ cũ ----------

const STALE = [
  [/lượt kiểm đầy đủ luôn (chỉ )?chạy (đúng )?một lần/i, 'lượt kiểm đầy đủ luôn chỉ chạy một lần'],
  [/luôn chạy một lần khi mọi ticket đã gộp/, 'luôn chạy một lần khi mọi ticket đã gộp'],
  [/chỉ còn (một|MỘT) lượt kiểm đầy đủ/, 'chỉ còn một lượt kiểm đầy đủ'],
  [/fullCheckTiming[^\n]{0,80}không còn tác dụng/i, 'fullCheckTiming không còn tác dụng'],
  [/không còn tác dụng[^\n]{0,80}fullCheckTiming/i, 'không còn tác dụng ... fullCheckTiming'],
  [/fullCheckTiming[^\n]{0,60}không còn được hỏi/i, 'fullCheckTiming không còn được hỏi'],
  [/ticketTargetSeconds[^\n]{0,40}(mặc định|thành|là)\s+600\b/, 'ticketTargetSeconds mặc định 600'],
  [/mục tiêu (thời gian )?(mỗi |của )?ticket[^\n]{0,40}(mặc định|là)\s+600\b/i, 'mục tiêu thời gian ticket mặc định 600'],
  [/mặc định (của )?mục tiêu[^\n]{0,40}ticket[^\n]{0,30}\b600\b(?!\s+xuống)/i, 'mặc định mục tiêu ticket 600'],
];

test('quét văn bản: lệnh, agent, skill, tài liệu và README không còn câu cũ mâu thuẫn với hành vi 0.8.0', () => {
  const files = [...listMarkdown('commands'), ...listMarkdown('agents'), ...listMarkdown('skills'), ...listMarkdown('docs'), 'README.md'];
  const hits = [];
  for (const f of files) {
    read(f).split('\n').forEach((line, i) => {
      for (const [re, label] of STALE) if (re.test(line)) hits.push(`${f}:${i + 1}: ${label}`);
    });
  }
  assert.deepEqual(hits, []);
});

test('bộ quét bắt được câu cũ và để yên câu mới (kiểm chính bộ quét)', () => {
  const bad = [
    'Lượt kiểm đầy đủ luôn chỉ chạy một lần ở cuối lô.',
    'Trường `fullCheckTiming` không còn tác dụng.',
    'Không còn tác dụng từ bản 0.7: fullCheckTiming',
    'Trường `fullCheckTiming` không còn được hỏi.',
    '`ticketTargetSeconds` (mặc định 600): mục tiêu thời gian',
    'Mục tiêu thời gian ticket mặc định 600 giây',
    'Mặc định của mục tiêu thời gian mỗi ticket là 600 giây',
  ];
  for (const sample of bad) assert.ok(STALE.some(([re]) => re.test(sample)), `bộ quét bỏ lọt: ${sample}`);
  const good = [
    'Mặc định mục tiêu thời gian ticket đổi từ 600 xuống 180 giây, và nay gồm cả review.',
    '`ticketTargetSeconds` (mặc định 180): mục tiêu thời gian mỗi ticket',
    'Trường `fullCheckTiming` có tác dụng trở lại từ bản 0.8.',
    'Đích thời gian của cả lô (`batchTargetSeconds`, mặc định 600 giây).',
  ];
  for (const sample of good) assert.ok(!STALE.some(([re]) => re.test(sample)), `bộ quét bắt nhầm: ${sample}`);
});

// ---------- Bản đồ hệ thống và bộ kiểm của gói ----------

function mapAreas() {
  const r = tool(TF_LO, ['ban-do', path.join(PACKAGE_ROOT, 'docs', 'ban-do-he-thong.md'), '--json']);
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

test('bản đồ hệ thống mô tả luồng 0.8.0 ở các vùng đã đổi và ghi commit mới', () => {
  const { areas, commit } = mapAreas();
  const area = (n) => areas.find((a) => a.name === n);
  assert.match(commit ?? '', /^[0-9a-f]{12}$/);
  assert.notEqual(commit, '9693444901d3', 'commit của bản đồ chưa đổi');
  assert.match(area('Lô ticket').description, /kế hoạch/);
  assert.match(area('Lô ticket').description, /thủ phạm/);
  assert.match(area('Lô ticket').description, /số đo làm lại/);
  assert.ok(area('Lô ticket').mainFiles.includes('lib/tickets/plan.mjs'));
  assert.ok(area('Lô ticket').mainFiles.includes('lib/tickets/kiem-sau-gop.mjs'));
  assert.match(area('Công cụ dòng lệnh').description, /kiểm khi nộp/);
  assert.match(area('Công cụ dòng lệnh').testCommand, /tf-lo-nop-kiem-khi-nop/);
  assert.match(area('Cấu hình').description, /submitTestCommand/);
  assert.match(area('Cấu hình').description, /180/);
  assert.match(area('Lệnh').description, /sửa ghi chú/);
  assert.match(area('Agent').description, /lệch kế hoạch/);
  assert.match(area('Skill').description, /nguồn sửa/);
  assert.match(area('Tài liệu').description, /luồng 0\.[89]\.0/);
  assert.match(area('Tài liệu').description, /chuyển từ 0\.7\.0/);
  for (const a of areas) for (const f of a.mainFiles ?? []) assert.ok(fs.existsSync(path.join(PACKAGE_ROOT, f)), `${a.name}: tệp chính ${f} không có`);
});

test('bộ kiểm của gói xanh (liên kết nội bộ, nội dung cấm) và mọi liên kết nội bộ của README và hướng dẫn trỏ tới tệp có thật', async () => {
  const problems = await checkPackage(PACKAGE_ROOT);
  assert.equal(problems.length, 0, formatProblems(problems));
  for (const [file, text] of [['README.md', readme], ['docs/huong-dan.md', guide]]) {
    for (const m of text.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
      if (/^[a-z]+:/i.test(m[1])) continue;
      assert.ok(fs.existsSync(path.resolve(path.dirname(path.join(PACKAGE_ROOT, file)), m[1])), `${file}: liên kết ${m[1]} không có tệp`);
    }
  }
});
