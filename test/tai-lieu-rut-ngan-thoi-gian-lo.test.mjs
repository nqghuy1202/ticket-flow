// Hướng dẫn và phần giới thiệu cho lô "rút ngắn thời gian lô B" (phiên bản 0.5.0):
// - hướng dẫn có mục cho từng phần mới: tệp số đo và các lệnh ghi mốc, bắt đầu phiên và gián đoạn và chạy lại sau khi bị ngắt,
//   lý do trượt, thời điểm lượt kiểm đầy đủ, lời lệnh chạy lô tách thành lời chính và bốn tệp tình huống, nâng cấp lên 0.5.0;
//   nội dung mỗi mục được đối chiếu với công cụ và tệp thật (chạy công cụ), không chỉ dò chữ;
// - MỌI lệnh mẫu ghi mốc và ghi kết quả trong khối ```sh của hướng dẫn được lấy ra từ chính văn bản và chạy thật THEO THỨ TỰ trên
//   MỘT lô tạm (giờ cố định, không đồng hồ thật); lệnh sai thứ tự hay sai tên thì test đỏ;
// - hướng dẫn nêu ba lưu ý (số đo của ticket bị ngắt có thể thấp hơn thực tế, tham số thời gian cũ đã bỏ, lô chạy dở bằng bản cũ
//   phải chạy xong trước khi nâng bản) và công cụ thật cư xử đúng như hướng dẫn nói;
// - số phiên bản là 0.6.0 ở mọi nơi khai phiên bản và các nơi khớp nhau.
// Dữ liệu cố định, không mạng, không thời gian thực.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, checkPackage, createContext, formatProblems } from '../lib/check/index.mjs';
import { checkFixture } from '../lib/check/fixture.mjs';
import { SPLIT_SCENARIOS, pointerPath } from '../lib/check/tep-tach.mjs';
import { DEFAULTS, FULL_CHECK_TIMINGS } from '../lib/config/index.mjs';
import { TIMELINE_FILE, TIMELINE_PHASE_NAMES } from '../lib/tickets/timeline.mjs';

const ctx = createContext(PACKAGE_ROOT);
const read = (f) => ctx.read(f);
const guide = read('docs/huong-dan.md');
const readme = read('README.md');
const EXPECTED_VERSION = '0.6.0';
const HELP = spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs'), '--help'], { cwd: os.tmpdir(), encoding: 'utf8' }).stdout;

const H = {
  timeline: 'Tệp số đo của lô và các lệnh ghi mốc',
  session: 'Bắt đầu phiên, gián đoạn và chạy lại sau khi bị ngắt',
  reasons: 'Lý do trượt và chỗ xem lý do',
  timing: 'Thời điểm lượt kiểm đầy đủ',
  split: 'Lời lệnh chạy lô: lời chính và bốn tệp tình huống',
  upgrade: 'Nâng cấp lên 0.5.0',
};

/** Phần thân từ tiêu đề `## <đầu>` tới tiêu đề `## ` kế tiếp (không tính dòng trong khối code). */
function section(text, heading) {
  const lines = text.split('\n');
  let inFence = false;
  const isHeading = lines.map((l) => {
    if (l.startsWith('```')) inFence = !inFence;
    return !inFence && l.startsWith('## ');
  });
  const start = lines.findIndex((l, i) => isHeading[i] && l.startsWith(`## ${heading}`));
  assert.ok(start !== -1, `thiếu mục "## ${heading}"`);
  const end = isHeading.findIndex((h, i) => i > start && h);
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Nội dung các khối mã ```<lang> của văn bản. */
function fenced(text, lang) {
  return [...text.matchAll(new RegExp(`^( *)\`\`\`${lang}\\n([\\s\\S]*?)\\n\\1\`\`\`$`, 'gm'))].map((m) => m[2]);
}

// ---------- Hạ tầng: lô tạm, chạy công cụ ----------

const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

/** Chạy một dòng lệnh shell như tiến trình con: `${CLAUDE_PLUGIN_ROOT}` là gốc gói, `node` là node đang chạy test. */
function sh(command, cwd = os.tmpdir()) {
  const env = { ...cleanEnv(), CLAUDE_PLUGIN_ROOT: PACKAGE_ROOT, PATH: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH ?? ''}` };
  const r = spawnSync('sh', ['-c', command], { cwd, env, encoding: 'utf8' });
  return { status: r.status, out: r.stdout, err: r.stderr };
}
const tf = (args, cwd) => sh(`node "\${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ${args}`, cwd);
const tfConfig = (args, cwd) => sh(`node "\${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" ${args}`, cwd);

const ticket = (n, title, { status = 'ready-for-agent' } = {}) =>
  `# ${n}: ${title}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** ${status}\n\n- [ ] tiêu chí một\n`;

const CONFIG = { targetBranch: 'main' };

/** Repo tạm có cấu hình và lô `lo-thu`: ticket 01 đạt, ticket 02 đang chạy. */
function makeRepo(t, { config = CONFIG } = {}) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-rut-ngan-')));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  fs.mkdirSync(path.join(repo, '.git'));
  fs.mkdirSync(path.join(repo, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(repo, '.claude', 'ticket-flow.json'), JSON.stringify(config));
  const lot = path.join(repo, '.scratch', 'lo-thu', 'issues');
  fs.mkdirSync(lot, { recursive: true });
  fs.writeFileSync(path.join(lot, '01-chuc-nang.md'), ticket('01', 'Chức năng mới', { status: 'dat' }));
  fs.writeFileSync(path.join(lot, '02-viec.md'), ticket('02', 'Việc giao', { status: 'dang-chay' }));
  fs.writeFileSync(path.join(repo, '.scratch', 'lo-thu', 'spec.md'), '# spec\n');
  return { repo, lot };
}

// ---------- Lệnh mẫu ghi mốc: lấy ra từ văn bản, chạy theo thứ tự trên MỘT lô tạm ----------

/** Các dòng lệnh của công cụ trong mọi khối ```sh của văn bản, theo thứ tự xuất hiện. */
function toolCommands(text) {
  return fenced(text, 'sh')
    .flatMap((block) => block.split('\n'))
    .map((l) => l.trim())
    .filter((l) => /bin\/tf-(lo|config)\.mjs/.test(l));
}
const subcommandOf = (line) => /bin\/tf-(?:lo|config)\.mjs"?\s+(\S+)/.exec(line)?.[1];

// Lệnh nhận giờ cố định bằng `--gio`; test thêm giờ tăng dần để không xem đồng hồ thật.
const GIO_SUBS = new Set(['bat-dau-lo', 'gop-cuoi', 'bat-dau-kiem', 'ket-thuc-kiem', 'bat-dau-phien', 'mo-chang', 'dong-chang', 'mo-cho', 'dong-cho', 'tam-dung', 'chay-tiep']);
// Lệnh chỉ chạy được theo thứ tự trên một lô (đóng chặng chưa mở thì lỗi; ghi đạt phải khớp số lần trượt đã ghi).
const ORDERED_SUBS = new Set([...GIO_SUBS, 'ghi-treo', 'ghi-truot', 'ghi-tai-lieu', 'giay-chang']);
const isOrdered = (command) => ORDERED_SUBS.has(subcommandOf(command)) || (subcommandOf(command) === 'ghi' && /--trang-thai dat/.test(command));

const WORKTREE = path.join(os.tmpdir(), 'tf-huong-dan-worktrees', 'lo-thu', '02');

const placeholders = (lot) => ({
  '<lô>': lot,
  '<tệp>': '02-viec.md',
  '<NN>': '02',
  '<lý-do-trượt>': 'test đỏ ở tiêu chí một',
  '<worktree>': WORKTREE,
  '<f>': 'lo-thu',
});

/** Thay chỗ giữ chỗ bằng giá trị thử; còn sót chỗ giữ chỗ nào thì lỗi (shell sẽ hiểu `<` là chuyển hướng). */
function fill(command, values) {
  let out = command;
  for (const [k, v] of Object.entries(values)) out = out.replaceAll(k, v);
  assert.doesNotMatch(out, /<[^>\n]+>/, `còn chỗ giữ chỗ chưa thay trong: ${out}`);
  return out;
}

/**
 * Chạy theo thứ tự trong văn bản mọi lệnh ghi mốc và ghi đạt trên MỘT lô tạm, mỗi lệnh nhận giờ cố định tăng dần.
 * Trả danh sách { command, filled, status, out, err, sub } và lô.
 */
function runOrdered(t, text) {
  const { repo, lot } = makeRepo(t);
  let clock = 1000;
  const runs = toolCommands(text)
    .filter(isOrdered)
    .map((command) => {
      let filled = fill(command, placeholders(lot));
      const sub = subcommandOf(command);
      if (GIO_SUBS.has(sub) && !/--gio\b/.test(filled)) filled = `${filled} --gio ${clock}`;
      clock += 100;
      return { command, filled, sub, ...sh(filled, repo) };
    });
  return { runs, repo, lot };
}

// Lệnh con mà hướng dẫn phải có lệnh mẫu chạy theo thứ tự (`ghi` là lần ghi đạt).
const REQUIRED_SUBS = ['bat-dau-lo', 'bat-dau-phien', 'mo-chang', 'dong-chang', 'mo-cho', 'dong-cho', 'tam-dung', 'chay-tiep', 'ghi-treo', 'ghi-truot', 'ghi-tai-lieu', 'bat-dau-kiem', 'ket-thuc-kiem', 'gop-cuoi', 'giay-chang', 'ghi'];
const missingSubs = (runs) => REQUIRED_SUBS.filter((sub) => !runs.some((r) => r.sub === sub));

const readJson = (lot, name) => JSON.parse(fs.readFileSync(path.join(lot, name), 'utf8'));

// ---------- Tiêu chí 1: có mục cho từng phần mới ----------

test('hướng dẫn có đủ sáu mục mới và đầu trang trỏ tới chúng; README có mục tóm tắt từng phần', () => {
  for (const h of Object.values(H)) assert.ok(section(guide, h).split('\n').length > 5, `mục "${h}" quá ngắn`);
  const head = guide.split('\n').slice(0, 24).join('\n');
  for (const h of [H.timeline, H.session, H.reasons, H.timing, H.split, H.upgrade]) assert.ok(head.includes(`"${h}"`), `đầu trang không trỏ tới mục "${h}"`);
  const r = section(readme, 'Rút ngắn thời gian lô');
  for (const re of [/\*\*Tệp số đo của lô:\*\*/, /\*\*Bắt đầu phiên và gián đoạn:\*\*/, /\*\*Lý do trượt:\*\*/, /\*\*Thời điểm lượt kiểm đầy đủ:\*\*/, /\*\*Lời lệnh chạy lô gọn:\*\*/, /\*\*Nâng cấp:\*\*/]) assert.match(r, re);
  assert.ok(r.includes(`\`fullCheckTiming\` (\`${DEFAULTS.fullCheckTiming}\`)`), 'README nêu mặc định thật của fullCheckTiming');
  assert.ok(r.includes('[hướng dẫn](docs/huong-dan.md)'));
});

test('mục tệp số đo nêu đúng tên hai tệp, bốn chặng và đủ các lệnh ghi mốc có thật trong công cụ', () => {
  const s = section(guide, H.timeline);
  assert.ok(s.includes(`\`${TIMELINE_FILE}\``), 'mục nêu tên tệp số đo thật');
  assert.ok(s.includes('`moc-lo.json`'));
  for (const phase of TIMELINE_PHASE_NAMES) assert.ok(s.includes(`\`${phase}\``), `mục thiếu chặng ${phase}`);
  assert.deepEqual(TIMELINE_PHASE_NAMES, ['thuc-hien', 'review', 'gop', 'sua-lai']);
  for (const sub of ['bat-dau-lo', 'gop-cuoi', 'bat-dau-kiem', 'ket-thuc-kiem', 'mo-chang', 'dong-chang', 'mo-cho', 'dong-cho', 'tam-dung', 'chay-tiep', 'ghi-treo', 'ghi-tai-lieu', 'giay-chang']) {
    assert.ok(s.includes(`\`${sub}\``), `mục thiếu lệnh ${sub}`);
    assert.ok(HELP.includes(`  ${sub} <thư-mục-lô>`), `công cụ không còn lệnh con ${sub}`);
  }
  assert.match(s, /tự lấy giờ/);
  assert.match(s, /`--gio`/);
  assert.match(s, /chặng `test`[^\n]*0/i);
  assert.match(s, /tổng các khoảng đã đóng/);
});

test('mục bắt đầu phiên nêu lệnh bat-dau-phien, gián đoạn, cách chạy lại, và dẫn tới tệp tình huống chạy lại', () => {
  const s = section(guide, H.session);
  assert.ok(s.includes('`bat-dau-phien`'));
  assert.ok(HELP.includes('  bat-dau-phien <thư-mục-lô>'));
  assert.match(s, /gián đoạn/);
  assert.match(s, /mốc cuối cùng/);
  assert.match(s, /không tính vào chặng nào/);
  assert.ok(s.includes('`ghi-tai-lieu`') && s.includes('`giay-chang`'));
  assert.ok(s.includes('không rõ (phiên trước bị ngắt)'));
  assert.ok(s.includes('(begin/chay-lai-sau-khi-bi-ngat.md)'), 'mục dẫn tới tệp tình huống chạy lại');
});

test('mục lý do trượt nêu quy tắc lý do, luật khớp số lần sửa và bốn chỗ xem lý do', () => {
  const s = section(guide, H.reasons);
  assert.ok(s.includes('`ghi-truot`'));
  assert.match(s, /một dòng/);
  assert.match(s, /200 ký tự/);
  assert.match(s, /`--sua`/);
  assert.match(s, /số lần trượt[^\n]*cộng một/);
  // Bốn chỗ xem lý do.
  assert.match(s, /dòng `Các lần trượt`/);
  assert.ok(s.includes('giay-chang'));
  assert.ok(s.includes('tong-hop') && s.includes('Lý do trượt theo loại'));
  assert.ok(s.includes('`/ticket-flow:review`'));
  assert.ok(s.includes('không có lý do'));
});

test('mục thời điểm lượt kiểm đầy đủ nêu hai giá trị thật, mặc định và ba cái giá của cuoi-lo như lệnh setup và begin', () => {
  const s = section(guide, H.timing);
  assert.deepEqual([...FULL_CHECK_TIMINGS], ['moi-dot', 'cuoi-lo']);
  assert.equal(DEFAULTS.fullCheckTiming, 'moi-dot');
  for (const v of FULL_CHECK_TIMINGS) assert.ok(s.includes(`\`${v}\``));
  assert.match(s, /`fullCheckTiming`/);
  // Cái giá giữa ticket của lô: hướng dẫn nói "nhánh của ticket" (một thư mục lô từ 0.6.0); lệnh setup còn nói "worktree của ticket".
  const costs = [/dò qua mọi điểm gộp/, /(worktree|nhánh) của ticket giữ tới cuối lô/, /chỉ lộ ở cuối/];
  for (const re of costs) {
    assert.match(s, re);
    assert.match(read('commands/setup.md'), re, `lệnh setup nêu cùng cái giá ${re}`);
  }
  assert.match(s, /nhánh của ticket giữ tới cuối lô/);
  assert.match(s, /`\/ticket-flow:setup`/);
  assert.match(s, /vòng tự thử/);
  // Dòng cấu hình của bảng ở mục 1 có mặc định thật.
  assert.ok(guide.includes(`| \`fullCheckTiming\` |`));
  assert.match(guide, /\| `fullCheckTiming` \|[^\n]*\| `moi-dot` \|/);
});

test('mục lời lệnh chạy lô nêu lời chính và bốn tệp tình huống: mỗi tệp có liên kết, có thật, và lời chính có câu dẫn tới nó', () => {
  const s = section(guide, H.split);
  for (const sc of SPLIT_SCENARIOS) {
    const rel = sc.file.replace(/^docs\//, '');
    assert.ok(s.includes(`(${rel})`), `mục thiếu liên kết tới ${rel}`);
    assert.ok(ctx.files.includes(sc.file), `tệp tách ${sc.file} không có trong gói`);
    assert.ok(read('commands/begin.md').split('\n').some((l) => l.includes(pointerPath(sc.file))), `lời chính thiếu câu dẫn tới ${sc.file}`);
    assert.match(read('commands/begin.md').split('\n').find((l) => l.includes(pointerPath(sc.file))), sc.condition, `câu dẫn tới ${sc.file} thiếu điều kiện`);
  }
  assert.match(s, /`commands\/begin\.md`/);
  assert.match(s, /thư mục lệnh/);
  assert.match(s, /không có lệnh mới/);
});

test('các mục mới không đặt và không nhắc mức trần kích thước nào', () => {
  for (const h of Object.values(H)) {
    const s = section(guide, h);
    assert.doesNotMatch(s, /mức trần|trần kích thước|giới hạn kích thước|\bKB\b|\bMB\b/i, `mục "${h}" nhắc mức trần kích thước`);
    assert.doesNotMatch(s, /(tối đa|không quá|dưới)\s+\d+\s+(dòng|trang)/i, `mục "${h}" đặt mức trần số dòng hay số trang`);
  }
  assert.doesNotMatch(guide, /mức trần/i);
});

// ---------- Tiêu chí 1: mọi lệnh mẫu chạy được thật ----------

test('mọi lệnh mẫu ghi mốc và ghi đạt trong hướng dẫn chạy thật theo thứ tự trên một lô tạm, thoát 0, và để lại đúng số đo', (t) => {
  const { runs, lot } = runOrdered(t, guide);
  const failed = runs.filter((r) => r.status !== 0).map((r) => `${r.filled} → thoát ${r.status}: ${r.err}${r.out}`);
  assert.deepEqual(failed, []);
  // Hướng dẫn có lệnh mẫu cho từng lệnh ghi mốc (không chỉ vài lệnh).
  assert.deepEqual(missingSubs(runs), [], 'hướng dẫn thiếu lệnh mẫu của lệnh con');
  // Tệp số đo có sự kiện của ticket 02: khoảng chặng, khoảng chờ, tạm dừng, sự cố treo, hai lần trượt, danh sách tài liệu.
  const timeline = readJson(lot, TIMELINE_FILE);
  const t2 = timeline.tickets['2'];
  assert.ok(t2.phases.implement.length >= 1 && t2.phases.implement.every((p) => typeof p.end === 'number'), 'chặng thực hiện đã đóng');
  assert.ok(t2.waits.length >= 1 && t2.hangs.length >= 1 && timeline.pauses.length >= 1);
  assert.deepEqual(t2.failures.map((f) => f.reason).includes('không rõ (phiên trước bị ngắt)'), true);
  assert.equal(t2.failures.length, 2);
  assert.ok(Array.isArray(t2.docs) && t2.docs.length >= 1);
  // Tệp mốc của lô có mốc bắt đầu, mốc gộp cuối và một lượt kiểm đầy đủ xanh do công cụ tính độ dài.
  const marks = readJson(lot, 'moc-lo.json');
  assert.equal(typeof marks.startedAt, 'number');
  assert.equal(typeof marks.finishedAt, 'number');
  assert.deepEqual(marks.fullChecks.map((c) => c.result), ['xanh']);
  // Ghi đạt: mục kết quả ticket 02 có số giây do công cụ tính và từng lần trượt kèm lý do.
  const file = fs.readFileSync(path.join(lot, '02-viec.md'), 'utf8');
  assert.match(file, /- Trạng thái: dat/);
  assert.match(file, /- Các lần trượt: [^\n]*test đỏ ở tiêu chí một/);
  assert.match(file, /- Các lần trượt: [^\n]*không rõ \(phiên trước bị ngắt\)/);
  assert.match(file, /- Thời gian \(giây\): thực hiện \d+, test 0, review \d+, gộp \d+, sửa lại \d+, tổng \d+/);
  // Tổng hợp in lý do theo loại.
  const summary = tf(`tong-hop "${lot}"`).out;
  assert.match(summary, /Lý do trượt theo loại:/);
  assert.match(summary, /test đỏ ở tiêu chí một \(ticket 02\)/);
});

test('bộ chạy lệnh mẫu theo thứ tự đỏ khi bỏ lệnh mở chặng, đổi tên lệnh hay bỏ lý do trượt', (t) => {
  const withoutOpen = guide.split('\n').filter((l) => !/tf-lo\.mjs" mo-chang/.test(l)).join('\n');
  assert.notEqual(withoutOpen, guide);
  assert.ok(runOrdered(t, withoutOpen).runs.some((r) => r.status !== 0 && r.sub === 'dong-chang'), 'đóng chặng chưa mở phải đỏ');
  // Đổi tên lệnh: lệnh mẫu mất khỏi chuỗi lệnh ghi mốc nên bộ kiểm báo thiếu lệnh mẫu của lệnh con đó.
  const badName = guide.replaceAll('tf-lo.mjs" ghi-truot "<lô>"', 'tf-lo.mjs" ghi-truot-sai "<lô>"');
  assert.notEqual(badName, guide);
  assert.deepEqual(missingSubs(runOrdered(t, badName).runs), ['ghi-truot']);
  const badKind = guide.replace('--loai review --ly-do', '--loai khong-co-loai --ly-do');
  assert.notEqual(badKind, guide);
  assert.ok(runOrdered(t, badKind).runs.some((r) => r.status !== 0 && r.sub === 'ghi-truot'));
});

test('mọi lệnh mẫu của công cụ trong hướng dẫn dùng dạng mới: không còn tham số thời gian đã bỏ và không gọi moc-lo', () => {
  const removed = ['--tg-thuc-hien', '--tg-test', '--tg-review', '--tg-gop', '--tg-sua-lai', '--tg-cho', '--tg-tam-dung', '--treo ', '--truot', '--bat-dau ', '--ket-thuc ', '--kiem-day-du'];
  for (const c of toolCommands(guide)) {
    for (const p of removed) assert.ok(!c.includes(p), `lệnh mẫu còn tham số đã bỏ ${p}: ${c}`);
    assert.notEqual(subcommandOf(c), 'moc-lo', `lệnh mẫu còn gọi moc-lo: ${c}`);
  }
  for (const c of toolCommands(readme)) assert.fail(`README không cần lệnh mẫu của công cụ: ${c}`);
});

test('lệnh bat-dau-phien mẫu đóng chặng còn mở của phiên trước, ghi gián đoạn, và gọi lặp không ghi thêm', (t) => {
  const { repo, lot } = makeRepo(t);
  assert.equal(tf(`bat-dau-lo "${lot}" --gio 1000`).status, 0);
  assert.equal(tf(`mo-chang "${lot}" --ticket 02 --chang thuc-hien --gio 1100`).status, 0);
  assert.equal(tf(`dong-chang "${lot}" --ticket 02 --chang thuc-hien --gio 1200`).status, 0);
  assert.equal(tf(`mo-chang "${lot}" --ticket 02 --chang review --gio 1300`).status, 0);
  // Phiên bị ngắt lúc đang mở chặng review; phiên mới gọi đúng lệnh mẫu của hướng dẫn.
  const sample = toolCommands(guide).find((c) => subcommandOf(c) === 'bat-dau-phien');
  assert.ok(sample, 'hướng dẫn có lệnh mẫu bat-dau-phien');
  const run = (gio) => sh(`${fill(sample, placeholders(lot))} --gio ${gio}`, repo);
  const first = run(4300);
  assert.equal(first.status, 0, first.err);
  assert.match(first.out, /Gián đoạn 3000 giây \(từ 1300 tới 4300\)/);
  const secs = tf(`giay-chang "${lot}" --ticket 02`).out;
  assert.match(secs, /thực hiện: 100/);
  assert.match(secs, /review: 0/, 'chặng review mở dở được đóng tại mốc cuối, không tính khoảng bị ngắt');
  assert.match(secs, /gián đoạn: 3000/);
  const again = run(4400);
  assert.equal(again.status, 0, again.err);
  assert.match(again.out, /Không có gì đang mở/);
  assert.match(tf(`giay-chang "${lot}" --ticket 02`).out, /gián đoạn: 3000 \(1 lần/);
  // Phần tổng hợp của lô nêu gián đoạn riêng.
  assert.match(tf(`tong-hop "${lot}"`).out, /Phần gián đoạn: 3000 giây; số lần lô bị ngắt: 1\./);
});

test('số đo của ticket bị ngắt thấp hơn thực tế: phần việc sau mốc cuối cùng trên đĩa bị tính vào gián đoạn, đúng như hướng dẫn nói', (t) => {
  const s = section(guide, H.session);
  assert.match(s, /thấp hơn thực tế/);
  assert.match(s, /sau mốc cuối cùng/);
  const { lot } = makeRepo(t);
  // Mốc cuối cùng trên đĩa là lúc mở chặng (1100). Agent còn làm tới 1500 nhưng chưa có mốc nào; phiên bị ngắt, chạy lại lúc 2000.
  assert.equal(tf(`bat-dau-lo "${lot}" --gio 1000`).status, 0);
  assert.equal(tf(`mo-chang "${lot}" --ticket 02 --chang thuc-hien --gio 1100`).status, 0);
  assert.equal(tf(`bat-dau-phien "${lot}" --gio 2000`).status, 0);
  const j = JSON.parse(tf(`giay-chang "${lot}" --ticket 02 --json`).out);
  assert.equal(j.interruptions.seconds, 900, 'khoảng từ mốc cuối cùng (1100) tới phiên mới (2000) là gián đoạn');
  assert.equal(j.phases.implement.seconds, 0, 'phần việc agent làm sau mốc cuối cùng không vào chặng, nên số đo thấp hơn thực tế');
});

// ---------- Tiêu chí 2: lý do trượt, tham số cũ đã bỏ, lô chạy dở bằng bản cũ ----------

test('lý do trượt đúng như hướng dẫn nói: rỗng, nhiều dòng, quá 200 ký tự bị từ chối; đúng 200 ký tự được nhận; ghi đạt lệch số lần sửa bị từ chối nêu hai số', (t) => {
  const { lot } = makeRepo(t);
  const call = (reason) => tf(`ghi-truot "${lot}" --ticket 02 --loai review --ly-do '${reason}'`);
  const before = () => fs.existsSync(path.join(lot, TIMELINE_FILE));
  assert.equal(call('').status, 2);
  assert.equal(call('một dòng\nhai dòng').status, 2);
  assert.equal(call('x'.repeat(201)).status, 2);
  assert.equal(before(), false, 'lý do sai không ghi tệp');
  assert.equal(call('x'.repeat(200)).status, 0);
  assert.equal(call('không rõ (phiên trước bị ngắt)').status, 0);
  // Hai lần trượt đã ghi: ghi đạt với --sua 1 bị từ chối, nêu cả hai số.
  const bad = tf(`ghi "${path.join(lot, '02-viec.md')}" --trang-thai dat --sua 1`);
  assert.notEqual(bad.status, 0);
  assert.match(bad.err, /1/);
  assert.match(bad.err, /2/);
  assert.equal(tf(`ghi "${path.join(lot, '02-viec.md')}" --trang-thai dat --sua 2`).status, 0);
  // Ticket hỏng: số lần trượt bằng số lần sửa cộng một.
  const hong = tf(`ghi "${path.join(lot, '02-viec.md')}" --trang-thai hong --sua 2 --ly-do "hết lượt sửa"`);
  assert.notEqual(hong.status, 0, 'hỏng với --sua 2 cần ba lần trượt');
  assert.equal(tf(`ghi "${path.join(lot, '02-viec.md')}" --trang-thai hong --sua 1 --ly-do "hết lượt sửa"`).status, 0);
});

test('tham số thời gian cũ đã bỏ: bảng trong hướng dẫn khớp công cụ, truyền một tham số thì thoát 2, nêu lệnh thay, không ghi tệp nào', (t) => {
  const s = section(guide, H.upgrade);
  const rows = s.split('\n').filter((l) => /^\| `(ghi|moc-lo)` \| `--/.test(l)).map((l) => l.split('|').map((c) => c.trim()).filter(Boolean));
  assert.ok(rows.length >= 12, `bảng tham số đã bỏ thiếu hàng: ${rows.length}`);
  const values = { '--tg-thuc-hien': '120', '--tg-test': '30', '--tg-review': '45', '--tg-gop': '10', '--tg-sua-lai': '200', '--tg-cho': '40', '--tg-tam-dung': '900', '--treo': '1,610', '--truot': 'hook,xung-dot', '--bat-dau': '1000', '--ket-thuc': '2000', '--kiem-day-du': '60,xanh' };
  assert.deepEqual(rows.map((r) => r[1].replaceAll('`', '')).sort(), Object.keys(values).sort(), 'bảng liệt kê đúng các tham số đã bỏ');
  const { lot } = makeRepo(t);
  const snap = () => Object.fromEntries(fs.readdirSync(lot).map((n) => [n, fs.readFileSync(path.join(lot, n), 'utf8')]));
  const start = snap();
  for (const [cmd, param, instead] of rows) {
    const sub = cmd.replaceAll('`', '');
    const name = param.replaceAll('`', '');
    const r = sub === 'ghi' ? tf(`ghi "${path.join(lot, '02-viec.md')}" --trang-thai dat ${name} '${values[name]}'`) : tf(`moc-lo "${lot}" ${name} ${values[name]}`);
    assert.equal(r.status, 2, `${sub} ${name} phải thoát 2: ${r.err}`);
    assert.ok(r.err.includes(name), `lời báo không nêu ${name}`);
    for (const m of instead.matchAll(/`([a-z]+(?:-[a-z]+)*)`/g)) {
      if (HELP.includes(`  ${m[1]} <thư-mục-lô>`)) assert.ok(r.err.includes(m[1]), `lời báo của ${name} không nêu lệnh thay ${m[1]}`);
    }
  }
  assert.deepEqual(snap(), start, 'tham số đã bỏ không ghi tệp nào');
});

test('mục nâng cấp nêu ba lưu ý: số đo ticket bị ngắt thấp hơn thực tế, tham số thời gian cũ đã bỏ, lô chạy dở bằng bản cũ phải chạy xong trước khi nâng bản', () => {
  const up = section(guide, H.upgrade);
  assert.match(up, /lô đang chạy dở bằng bản cũ phải chạy xong trước khi nâng bản/);
  assert.match(up, /tham số thời gian cũ đã bỏ/);
  assert.match(up, /tệp số đo/);
  assert.match(up, /lô đã chạy bằng bản cũ vẫn đọc và tổng hợp được/);
  assert.match(up, /không có lý do/);
  assert.match(up, /`fullCheckTiming`[^\n]*`moi-dot`/);
  assert.match(section(guide, H.session), /số đo của ticket bị ngắt có thể thấp hơn thực tế/);
});

test('lô dạng cũ vẫn đọc và tổng hợp được: ticket có mục kết quả cũ (loại trượt, không lý do) hiện "không có lý do"', (t) => {
  const { lot } = makeRepo(t);
  fs.writeFileSync(
    path.join(lot, '02-viec.md'),
    `${ticket('02', 'Việc giao', { status: 'dat' })}\n## Kết quả\n\n- Trạng thái: dat\n- Số lần sửa đã dùng: 1\n- Thời gian (giây): thực hiện 100, test 0, review 50, gộp 10, sửa lại 20, tổng 180\n- Các lần trượt: review\n`,
  );
  const r = tf(`tong-hop "${lot}"`);
  assert.equal(r.status, 0, r.err);
  assert.match(r.out, /không có lý do/);
  assert.match(r.out, /Ticket đã xong: 2/);
});

// ---------- Cấu hình fullCheckTiming ----------

test('ví dụ cấu hình fullCheckTiming trong hướng dẫn hợp lệ; giá trị lạ bị từ chối kèm tên trường; cấu hình cũ thiếu trường nhận moi-dot', (t) => {
  const s = section(guide, H.timing);
  const [json] = fenced(s, 'json');
  assert.ok(json, 'mục có ví dụ cấu hình JSON');
  const example = JSON.parse(json);
  assert.equal(example.fullCheckTiming, 'cuoi-lo');
  const shown = (config) => {
    const { repo } = makeRepo(t, { config });
    return tfConfig(`show --json --repo "${repo}"`);
  };
  const ok = shown({ ...CONFIG, ...example });
  assert.equal(ok.status, 0, ok.err);
  assert.equal(JSON.parse(ok.out).fullCheckTiming, 'cuoi-lo');
  const old = shown(CONFIG);
  assert.equal(old.status, 0, old.err);
  assert.equal(JSON.parse(old.out).fullCheckTiming, 'moi-dot');
  const bad = shown({ ...CONFIG, fullCheckTiming: 'sau-moi-lan' });
  assert.equal(bad.status, 2);
  assert.match(bad.err, /fullCheckTiming/);
});

// ---------- Tiêu chí 3: số phiên bản ----------

/** Mọi nơi khai phiên bản của gói: tệp JSON (bản kê plugin, từng mục plugin của chợ, tệp gói Node nếu có) và dòng "Phiên bản hiện tại" của README. */
function declaredVersions() {
  const found = [];
  for (const file of ctx.files.filter((f) => f.endsWith('.json'))) {
    const json = JSON.parse(read(file));
    if (typeof json?.version === 'string') found.push([file, json.version]);
    for (const [i, p] of (Array.isArray(json?.plugins) ? json.plugins : []).entries()) {
      if (typeof p?.version === 'string') found.push([`${file}#plugins[${i}]`, p.version]);
    }
  }
  for (const m of readme.matchAll(/\*\*Phiên bản hiện tại:\*\*\s*(\S+)/g)) found.push(['README.md', m[1]]);
  return found;
}

test('số phiên bản của gói là 0.6.0 ở mọi nơi khai phiên bản và các nơi khớp nhau', () => {
  const versions = declaredVersions();
  assert.ok(versions.some(([f]) => f === '.claude-plugin/plugin.json'), 'bản kê plugin phải khai phiên bản');
  assert.ok(versions.some(([f]) => f === 'README.md'), 'README phải khai phiên bản hiện tại');
  assert.deepEqual(versions.filter(([, v]) => v !== EXPECTED_VERSION), []);
  assert.equal(new Set(versions.map(([, v]) => v)).size, 1);
  assert.equal(JSON.parse(read('.claude-plugin/plugin.json')).version, EXPECTED_VERSION);
  assert.match(section(guide, H.upgrade), /0\.5\.0/);
  for (const file of ['.claude-plugin/plugin.json', 'README.md', 'docs/huong-dan.md']) assert.doesNotMatch(read(file), /\b0\.[34]\.\d+\b/, `${file} còn số phiên bản cũ`);
});

// ---------- Tiêu chí 4: bộ kiểm của gói ----------

test('bộ kiểm của gói chạy trên gói thật không báo lỗi, kể cả liên kết nội bộ tới bốn tệp tình huống', async () => {
  const problems = await checkPackage(PACKAGE_ROOT);
  assert.deepEqual(problems, [], formatProblems(problems));
  // Hướng dẫn có liên kết tới cả bốn tệp tình huống (bộ kiểm soát chúng).
  const links = [...guide.matchAll(/\]\((begin\/[^)]+)\)/g)].map((m) => `docs/${m[1]}`);
  for (const sc of SPLIT_SCENARIOS) assert.ok(links.includes(sc.file), `hướng dẫn thiếu liên kết tới ${sc.file}`);
});

test('bộ kiểm đỏ khi liên kết tới tệp tình huống trong hướng dẫn gãy', async () => {
  const problems = await checkFixture({
    'docs/huong-dan.md': 'Xem [chạy lại](begin/khong-co-tep.md).\n',
    'docs/begin/vong-tu-thu.md': '# Vòng tự thử\n',
  });
  assert.ok(problems.some((p) => p.rule === 'lien-ket-noi-bo' && p.file === 'docs/huong-dan.md' && /begin\/khong-co-tep\.md/.test(p.message)), formatProblems(problems));
});
