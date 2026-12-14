// Bốn tình huống ít gặp của lệnh chạy lô nằm ở bốn tệp riêng ngoài thư mục lệnh (vòng tự thử cuối lô, tài liệu ghép cuối lô,
// phát hiện treo và tạm dừng, chạy lại sau khi bị ngắt); lời chính (commands/begin.md) giữ một câu dẫn ở đúng chỗ mỗi tình huống.
// - hàm kiểm câu dẫn trả danh sách thiếu sót: chạy trên lời chính thật (phải rỗng) và trên bản bị phá từng ý (phải báo đúng chỗ);
// - mọi lệnh gọi công cụ ghi trong bốn tệp tách được lấy ra, thay chỗ giữ chỗ và chạy thật như tiến trình con trên lô tạm;
//   bản bị gõ sai tên lệnh hay tuỳ chọn thì chạy đỏ;
// - bộ kiểm cấu trúc gói phủ cả bốn tệp: gói thật không báo lỗi, gói mẫu có một tệp tách chứa liên kết hỏng thì báo đúng tệp đó.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, checkPackage, createContext, formatProblems, parseFrontmatter } from '../lib/check/index.mjs';
import { checkFixture } from '../lib/check/fixture.mjs';
import { componentKind } from '../lib/check/rules/phan-dau-tep.mjs';
import { SPLIT_SCENARIOS, pointerPath, readSplit } from '../lib/check/tep-tach.mjs';

const ctx = createContext(PACKAGE_ROOT);
const fm = parseFrontmatter(ctx.read('commands/begin.md'));
assert.ok(fm.ok, fm.error);
const MAIN = fm.body;
const SPLIT = readSplit(ctx);
const byKey = (key) => SPLIT_SCENARIOS.find((s) => s.key === key);

// ---------- Tiêu chí 1: câu dẫn ở lời chính nêu điều kiện và trỏ tới tệp tồn tại ngoài thư mục lệnh ----------

/**
 * Thiếu sót của lời chính: mỗi tình huống phải có ít nhất một câu dẫn (dòng chứa đường dẫn tệp tách theo gốc gói),
 * mọi câu dẫn của nó nêu điều kiện của tình huống và bảo đọc tệp trước khi làm tiếp, tệp tách có thật trong gói,
 * và mọi đường dẫn tới thư mục tệp tách trong lời chính đều trỏ tới tệp có thật.
 */
function pointerProblems(main, exists) {
  const problems = [];
  for (const s of SPLIT_SCENARIOS) {
    const lines = main.split('\n').filter((l) => l.includes(pointerPath(s.file)));
    if (lines.length === 0) {
      problems.push(`${s.label}: lời chính không có câu dẫn trỏ tới ${s.file}`);
      continue;
    }
    for (const line of lines) {
      if (!s.condition.test(line)) problems.push(`${s.label}: câu dẫn không nêu điều kiện của tình huống`);
      if (!/đọc[^\n]*trước khi làm tiếp/.test(line)) problems.push(`${s.label}: câu dẫn không bảo đọc tệp trước khi làm tiếp`);
    }
    if (!exists(s.file)) problems.push(`${s.label}: tệp ${s.file} không có trong gói`);
  }
  for (const m of main.matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/(docs\/begin\/[^\s`")]+)/g)) {
    if (!exists(m[1])) problems.push(`đường dẫn trỏ tới tệp không có: ${m[1]}`);
  }
  return problems;
}

/** Bỏ mọi dòng của lời chính chứa `needle`; báo lỗi nếu không có dòng nào để bỏ. */
function withoutLines(text, needle) {
  const lines = text.split('\n');
  const kept = lines.filter((l) => !l.includes(needle));
  assert.ok(kept.length < lines.length, `không có dòng chứa "${needle}" để bỏ`);
  return kept.join('\n');
}

/** Phá một ý: thay mọi `from` bằng `to`; báo lỗi nếu không có gì để thay. */
function broken(text, from, to = '') {
  assert.ok(text.includes(from), `không có "${from}" để phá`);
  return text.split(from).join(to);
}

test('bốn tệp tách có thật, nằm ngoài thư mục lệnh nên nền tảng không nhận thành lệnh, và nằm trong tập tệp mà bộ kiểm duyệt', () => {
  assert.equal(SPLIT_SCENARIOS.length, 13, 'bốn tệp tình huống và chín tệp phần dài của lời chính');
  for (const s of SPLIT_SCENARIOS) {
    assert.ok(ctx.exists(s.file), `thiếu ${s.file}`);
    assert.ok(ctx.files.includes(s.file), `bộ kiểm không duyệt ${s.file}`);
    assert.ok(!s.file.startsWith('commands/'), `${s.file} nằm trong thư mục lệnh`);
    assert.equal(componentKind(s.file), null, `${s.file} bị nhận thành lệnh, skill hoặc agent`);
    assert.ok(SPLIT[s.key].trim().length > 0, `${s.file} rỗng`);
  }
});

test('mỗi tình huống có câu dẫn ở lời chính nêu điều kiện, bảo đọc tệp trước khi làm tiếp và trỏ tới tệp có thật', () => {
  assert.deepEqual(pointerProblems(MAIN, (f) => ctx.exists(f)), []);
  // Bốn tình huống đều có câu dẫn theo đường dẫn gốc gói như các lệnh gọi công cụ.
  for (const s of SPLIT_SCENARIOS) assert.ok(MAIN.includes(`\${CLAUDE_PLUGIN_ROOT}/${s.file}`), s.label);
});

test('hàm kiểm câu dẫn đỏ đúng chỗ: xoá câu dẫn, trỏ sai tệp, bỏ điều kiện, bỏ lời bảo đọc trước khi làm tiếp', () => {
  const exists = (f) => ctx.exists(f);
  // Xoá câu dẫn của từng tình huống thì đúng tình huống đó báo thiếu.
  for (const s of SPLIT_SCENARIOS) {
    const problems = pointerProblems(withoutLines(MAIN, pointerPath(s.file)), exists);
    assert.ok(problems.some((p) => p.startsWith(`${s.label}: lời chính không có câu dẫn`)), `${s.label}: ${problems.join(' | ')}`);
    assert.equal(problems.filter((p) => !p.startsWith(s.label)).length, 0, `xoá câu dẫn của ${s.label} làm báo cả tình huống khác`);
  }
  // Trỏ tới tệp không tồn tại.
  const wrongFile = broken(MAIN, byKey('treoTamDung').file, 'docs/begin/khong-co.md');
  const wrongFileProblems = pointerProblems(wrongFile, exists);
  assert.ok(wrongFileProblems.some((p) => p.includes('phát hiện treo') && p.includes('không có câu dẫn')));
  assert.ok(wrongFileProblems.some((p) => p.includes('docs/begin/khong-co.md')));
  // Trỏ nhầm sang tệp khác của gói (có thật): câu dẫn không còn khớp điều kiện của tệp được trỏ tới.
  const swapped = broken(MAIN, byKey('treoTamDung').file, byKey('chayLai').file);
  const swappedProblems = pointerProblems(swapped, exists);
  assert.ok(swappedProblems.some((p) => p.startsWith('phát hiện treo, tạm dừng và chạy tiếp: lời chính không có câu dẫn')));
  assert.ok(swappedProblems.some((p) => p.startsWith('chạy lại sau khi bị ngắt: câu dẫn không nêu điều kiện')));
  // Bỏ điều kiện khỏi câu dẫn.
  const noCondition = broken(MAIN, 'Khi chạy lại một lô đã bị ngắt', 'Luôn luôn');
  assert.ok(pointerProblems(noCondition, exists).some((p) => p.startsWith('chạy lại sau khi bị ngắt: câu dẫn không nêu điều kiện')));
  const noCondition2 = broken(MAIN, 'Khi `repo.docCoupling` bật và `repo.docUpdateTiming` là `cuoi-lo` (báo cáo', 'Khi cần (báo cáo');
  assert.ok(pointerProblems(noCondition2, exists).some((p) => p.startsWith('tài liệu ghép cuối lô: câu dẫn không nêu điều kiện')));
  // Bỏ lời bảo đọc trước khi làm tiếp.
  const noRead = broken(MAIN, 'trước khi làm tiếp và làm đúng như tệp đó nói, từ mục "Điều kiện bắt đầu"', 'và làm đúng như tệp đó nói, từ mục "Điều kiện bắt đầu"');
  assert.ok(pointerProblems(noRead, exists).some((p) => p.startsWith('vòng tự thử cuối lô: câu dẫn không bảo đọc')));
  // Gói không có tệp tách thì báo thiếu tệp.
  const missing = pointerProblems(MAIN, (f) => f !== byKey('vongTuThu').file && ctx.exists(f));
  assert.ok(missing.some((p) => p.includes('vòng tự thử cuối lô') && p.includes('không có trong gói')));
});

test('nội dung đã chuyển hẳn sang tệp tách, không còn nằm hai nơi: mỗi tệp có ý riêng của tình huống mà lời chính không còn', () => {
  const samples = {
    vongTuThu: 'Điểm dừng sớm',
    taiLieuGhep: 'Làm lại khi cần: lượt kiểm đầy đủ đỏ rồi bản sửa của ticket gây lỗi gộp lại',
    treoTamDung: 'Hỏi lại đúng một lần cho mỗi lần im lặng',
    chayLai: 'ghi bằng `ghi-truot` với loại đã biết và lý do "không rõ (phiên trước bị ngắt)"',
    soDoMocLo: 'Không agent nào bị dừng vì vượt mục tiêu',
    suKienSoDoLuot: 'Công cụ trả một trong ba câu',
    thoiDiemKiem: '"không tìm ra thủ phạm trong nhóm"',
    nhanhChung: 'Hai câu hỏi một lần cho chủ dự án, TRƯỚC khi giao ticket đầu tiên',
    vongDieuPhoi: 'Ticket bị giữ không hỏng và không bị chặn',
    loiGiaoViec: 'Thấy ticket thiếu hay sai thì DỪNG ticket đó',
    nopTicket: 'Xử lý từng kết quả (mã thoát',
    reviewKiemDayDu: 'Quy tắc chạy test của agent review',
    suaLaiTongKet: 'Ticket hỏng vì `kiem-dot-gop` vẫn còn code trên nhánh lô',
  };
  for (const s of SPLIT_SCENARIOS) {
    assert.ok(SPLIT[s.key].includes(samples[s.key]), `${s.file} thiếu ý riêng: ${samples[s.key]}`);
    assert.ok(!MAIN.includes(samples[s.key]), `lời chính còn giữ ý đã chuyển: ${samples[s.key]}`);
  }
});

// ---------- Tiêu chí 2: mọi lệnh gọi công cụ trong bốn tệp tách chạy thật trên lô tạm ----------

/** Mọi dòng lệnh `node "${CLAUDE_PLUGIN_ROOT}/bin/…"` của văn bản (trong khối ``` hay giữa hai dấu backtick), theo thứ tự xuất hiện, không trùng. */
function toolCommands(text) {
  const all = [...text.matchAll(/(?:```[^\n]*\n([\s\S]*?)```|`(node "\$\{CLAUDE_PLUGIN_ROOT\}[^`]*)`)/g)]
    .flatMap((m) => (m[1] ?? m[2]).split('\n'))
    .map((l) => l.trim())
    .filter((l) => l.startsWith('node "${CLAUDE_PLUGIN_ROOT}/bin/'));
  return [...new Set(all)];
}

const TICKET_NAME = '01-chuc-nang.md';
const SCENARIOS = ['## Kịch bản thử', '', '### Tạo bản ghi', '', '1. Mở trang danh sách', '', '**Kết quả mong đợi:** bản ghi mới hiện ở đầu danh sách', ''].join('\n');
const ticket = `# 1: Chức năng mới\n\n**What to build:** việc 1\n\n**Blocked by:** None\n\n**Status:** dat\n\n- [ ] tiêu chí một\n\n${SCENARIOS}`;

/** Repo tạm có cấu hình và lô `lo-thu` với ticket 01 đã đạt, có một kịch bản. */
function makeRepo(t) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-tep-tach-')));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  fs.mkdirSync(path.join(repo, '.git'));
  fs.mkdirSync(path.join(repo, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(repo, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', testEnv: { target: '', login: '', allowWrite: false } }));
  const lot = path.join(repo, '.scratch', 'lo-thu', 'issues');
  fs.mkdirSync(lot, { recursive: true });
  fs.writeFileSync(path.join(lot, TICKET_NAME), ticket);
  fs.writeFileSync(path.join(repo, '.scratch', 'lo-thu', 'spec.md'), '# spec\n');
  return { repo, lot };
}

const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

/** Chạy một dòng lệnh shell của văn bản: `${CLAUDE_PLUGIN_ROOT}` là gốc gói, `node` là node đang chạy test. */
function sh(command, cwd) {
  const env = { ...cleanEnv(), CLAUDE_PLUGIN_ROOT: PACKAGE_ROOT, PATH: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH ?? ''}` };
  const r = spawnSync('sh', ['-c', command], { cwd, env, encoding: 'utf8' });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

/** Giá trị thử cho từng chỗ giữ chỗ của lệnh; phần tuỳ chọn trong ngoặc vuông (`[,<đã-hỏi-lúc>]`) bị bỏ. */
function fill(command, lot) {
  const values = {
    '<lô>': lot,
    '<NN>': '1',
    '<số-ticket>': '1',
    '<tên-kịch-bản>': 'Tạo bản ghi',
    '<lượt>': '1',
    '<điều-đã-thấy>': 'trang mở được',
    '<mã-lỗi>': 'loi-thu',
    '<nguồn>': 'lo',
    '<vì-sao-chưa-thử>': 'chưa có môi trường thử',
    '<epoch-bây-giờ>': '2000',
    '<hoạt-động-gần-nhất>': '1000',
    '<silentSeconds>': '700',
    '<tài liệu>': 'docs/a.md',
    '<một dòng, tối đa 200 ký tự>': 'lỗi có sẵn ở trang duyệt',
  };
  // Mỗi `--agent` một tên khác nhau (lệnh `treo` từ chối hai agent trùng tên).
  const names = ['ticket-01', 'review-02', 'ticket-03'];
  let n = 0;
  let out = command.replace(/\[[^\]]*\]/g, '').replace(/<tên>/g, () => names[n++]);
  for (const [k, v] of Object.entries(values)) out = out.replaceAll(k, v);
  assert.doesNotMatch(out, /<[^>\n]+>/, `còn chỗ giữ chỗ chưa thay trong: ${out}`);
  return out;
}

/** Chạy mọi lệnh công cụ của các văn bản theo thứ tự trên lô tạm; trả danh sách lệnh không thoát 0. */
function failingCommands(texts, lot, cwd) {
  const failures = [];
  for (const text of texts) {
    for (const cmd of toolCommands(text)) {
      const r = sh(fill(cmd, lot), cwd);
      if (r.status !== 0) failures.push({ cmd, status: r.status });
    }
  }
  return failures;
}

test('mọi lệnh gọi công cụ ghi trong bốn tệp tách lấy ra và chạy thật trên lô tạm, thoát 0', (t) => {
  const { repo, lot } = makeRepo(t);
  const four = SPLIT_SCENARIOS.slice(0, 4);
  const texts = four.map((s) => SPLIT[s.key]);
  // Có đủ các lệnh đặc trưng của từng tình huống để phép thử có nghĩa.
  const expected = {
    vongTuThu: ['kich-ban', 'ghi-thu', 'bao-cao-thu', 'gioi-han-sua', 'kiem', 'thu-xong'],
    taiLieuGhep: ['ghi-tai-lieu'],
    treoTamDung: ['treo', 'ghi-treo', 'tam-dung', 'chay-tiep'],
    chayLai: ['giay-chang'],
  };
  for (const s of four) {
    const subs = new Set(toolCommands(SPLIT[s.key]).map((c) => /bin\/tf-lo\.mjs" ([a-z-]+)/.exec(c)?.[1]));
    for (const sub of expected[s.key]) assert.ok(subs.has(sub), `${s.file} không còn lệnh ${sub}`);
  }
  assert.deepEqual(failingCommands(texts, lot, repo), []);
});

test('lệnh bị gõ sai tên hay tuỳ chọn trong tệp tách thì chạy đỏ (mã thoát 2), nên phép thử lệnh có răng', (t) => {
  const { repo, lot } = makeRepo(t);
  const wrongName = broken(SPLIT.treoTamDung, 'tf-lo.mjs" ghi-treo "<lô>"', 'tf-lo.mjs" ghi-treoo "<lô>"');
  const failures = failingCommands([wrongName], lot, repo);
  assert.ok(failures.some((f) => f.cmd.includes('ghi-treoo') && f.status === 2), JSON.stringify(failures));
  const wrongFlag = broken(SPLIT.treoTamDung, '--giay <silentSeconds>', '--giaay <silentSeconds>');
  const flagFailures = failingCommands([wrongFlag], lot, repo);
  assert.ok(flagFailures.some((f) => f.cmd.includes('--giaay') && f.status === 2), JSON.stringify(flagFailures));
  const wrongPhase = broken(SPLIT.chayLai, 'giay-chang "<lô>" --ticket <NN> --json', 'giay-chang "<lô>" --json');
  const phaseFailures = failingCommands([wrongPhase], lot, repo);
  assert.ok(phaseFailures.some((f) => f.cmd.includes('giay-chang') && f.status !== 0), JSON.stringify(phaseFailures));
});

// ---------- Tiêu chí 4: bộ kiểm của gói phủ cả bốn tệp ----------

test('bộ kiểm của gói chạy trên gói thật không báo lỗi', async () => {
  const problems = await checkPackage(PACKAGE_ROOT);
  assert.equal(problems.length, 0, formatProblems(problems));
});

test('bộ kiểm báo đúng tệp tách chứa liên kết nội bộ hỏng, kể cả khi lời chính trỏ tới nó', async () => {
  const file = byKey('vongTuThu').file;
  const mainFile = `---\ndescription: Lệnh mẫu\n---\n\nKhi cần, đọc \`\${CLAUDE_PLUGIN_ROOT}/${file}\` trước khi làm tiếp.\n`;
  const good = await checkFixture({ 'commands/begin.md': mainFile, [file]: '# Vòng tự thử\n\nXem [hướng dẫn](../huong-dan.md).\n', 'docs/huong-dan.md': '# Hướng dẫn\n' });
  assert.deepEqual(good, []);
  const bad = await checkFixture({ 'commands/begin.md': mainFile, [file]: '# Vòng tự thử\n\nXem [mục hỏng](khong-co.md).\n' });
  const hit = bad.filter((p) => p.rule === 'lien-ket-noi-bo');
  assert.equal(hit.length, 1, JSON.stringify(bad));
  assert.equal(hit[0].file, file);
  assert.match(hit[0].message, /khong-co\.md/);
  assert.equal(bad.filter((p) => p.file !== file).length, 0, 'chỉ tệp tách bị báo');
});
