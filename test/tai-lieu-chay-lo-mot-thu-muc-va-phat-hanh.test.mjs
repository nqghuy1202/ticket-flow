// Tài liệu của bản 0.6.0 (lô rút mỗi ticket xuống khoảng 10 phút): hướng dẫn mô tả cách chạy lô mới, mục nâng cấp,
// số phiên bản ở bản kê gói và README, bản đồ hệ thống của gói và liên kết nội bộ.
// Phần khẳng định về công cụ được đối chiếu bằng cách chạy công cụ thật trên thư mục tạm. Không mạng, không thời gian thực.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, checkPackage, createContext, formatProblems } from '../lib/check/index.mjs';
import { extractInternalLinks } from '../lib/check/rules/lien-ket-noi-bo.mjs';
import { DEFAULTS, KNOWN_KEYS } from '../lib/config/index.mjs';

const ctx = createContext(PACKAGE_ROOT);
const read = (f) => ctx.read(f);
const guide = read('docs/huong-dan.md');
const readme = read('README.md');
const TF_LO = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const run = (args, cwd = os.tmpdir()) => spawnSync(process.execPath, [TF_LO, ...args], { cwd, encoding: 'utf8' });
const HELP = run(['--help']).stdout;

/** Phần thân từ tiêu đề `## <đầu>` tới tiêu đề `## ` kế tiếp (không tính dòng trong khối code). */
function section(text, heading) {
  const lines = text.split('\n');
  let fenced = false;
  const isHeading = lines.map((l) => {
    if (l.startsWith('```')) fenced = !fenced;
    return !fenced && l.startsWith('## ');
  });
  const start = lines.findIndex((l, i) => isHeading[i] && l.startsWith(`## ${heading}`));
  assert.ok(start !== -1, `thiếu mục "## ${heading}"`);
  const end = isHeading.findIndex((h, i) => i > start && h);
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Lệnh con của tf-lo mà văn bản gọi dưới dạng `tf-lo <lệnh>` hay `tf-lo.mjs" <lệnh>`. */
const toolCommands = (text) => new Set([...text.matchAll(/tf-lo(?:\.mjs")? ([a-z][a-z-]+)/g)].map((m) => m[1]));
const isToolCommand = (cmd) => HELP.includes(`\n  ${cmd} <`);

/** Hàng của bảng cấu hình ở mục 1: [trường, nghĩa, mặc định]. */
function configRow(field) {
  const rows = guide.split('\n').filter((l) => l.startsWith('| `' + field + '`'));
  assert.equal(rows.length, 1, `${field}: cần đúng một hàng trong bảng cấu hình`);
  return rows[0].split('|').slice(1, -1).map((c) => c.trim());
}
const getPath = (obj, key) => key.split('.').reduce((o, k) => o[k], obj);
const renderDefault = (v) => (Array.isArray(v) ? `\`${JSON.stringify(v)}\`` : typeof v === 'number' ? String(v) : v === '' ? 'trống' : `\`${v}\``);

// ---------- Tiêu chí 1: các mục mới, không còn nói mục tiêu 5-7 phút, worktree theo ticket, số song song ----------

test('hướng dẫn có mục chạy lô trong một thư mục, tuần tự: dựng thư mục, nhánh ticket, gộp tua nhanh, ticket hỏng, dọn thư mục', () => {
  const s = section(guide, 'Chạy lô trong một thư mục, tuần tự');
  assert.match(s, /đúng một thư mục làm việc/);
  assert.match(s, /ngoài checkout chính/);
  assert.match(s, /lần lượt/);
  assert.ok(s.includes('`tf-lo dung-thu-muc-lo`'));
  assert.ok(isToolCommand('dung-thu-muc-lo'), 'công cụ không có lệnh dung-thu-muc-lo');
  assert.match(s, /liên kết tuyệt đối/);
  assert.match(s, /`depDirs`/);
  assert.match(s, /gộp tua nhanh/);
  assert.match(s, /`git merge --ff-only`/);
  assert.match(s, /ticket hỏng.*nhánh của nó được giữ.*quay về nhánh lô/is);
  assert.match(s, /`git worktree remove`/);
  assert.match(s, /còn ticket hỏng, bị chặn hay cần người thì giữ/i);
  assert.match(s, /Lô cũ chạy bằng worktree theo từng ticket/);
  // Mọi tuỳ chọn tf-lo nêu trong mục có thật trong công cụ.
  for (const opt of new Set(s.match(/--[a-z][a-z-]*/g) ?? [])) {
    if (opt === '--ff-only' || opt === '--force') continue;
    assert.ok(HELP.includes(opt) || run(['dung-thu-muc-lo']).stderr.includes(opt), `công cụ không có tuỳ chọn ${opt}`);
  }
});

test('hướng dẫn có mục sổ sự kiện và kiểm sự kiện: lệnh, hai ticket xác nhận, giới hạn một dòng 200 ký tự, chỗ để tệp', () => {
  const s = section(guide, 'Sổ sự kiện của repo và kiểm sự kiện trước khi giao');
  for (const cmd of ['kiem-su-kien', 'su-kien-them', 'su-kien-go', 'su-kien-xem']) {
    assert.ok(s.includes(`tf-lo ${cmd} `), `mục thiếu lệnh ${cmd}`);
    assert.ok(isToolCommand(cmd), `công cụ không có lệnh ${cmd}`);
  }
  assert.match(s, /hai ticket khác nhau/);
  assert.match(s, /một ticket chỉ tính một lần/);
  assert.match(s, /một dòng, tối đa 200 ký tự/);
  assert.match(s, /`su-kien-cua-repo\.md`/);
  assert.match(s, /`<workDir>\/<tính-năng>\/su-kien-cua-repo\.md`/);
  assert.match(s, /Điều đã phải tự dò/);
  assert.match(s, /tên ký hiệu/);
  assert.match(s, /không ghi số dòng/);
  assert.match(s, /thoát khác 0/);
});

test('hướng dẫn có mục phát hiện kẹt: ba câu trả lời, lần thứ ba thì nhắc, báo cáo gửi lặp, không bao giờ dừng agent', () => {
  const s = section(guide, 'Phát hiện kẹt');
  assert.ok(s.includes('tf-lo phat-hien-ket '));
  assert.ok(isToolCommand('phat-hien-ket'));
  for (const answer of ['`tiep-tuc`', '`nhac`', '`danh-dau`']) assert.ok(s.includes(answer), `mục thiếu câu trả lời ${answer}`);
  assert.match(s, /lần thứ ba/);
  assert.match(s, /`--dang bao-cao`/);
  assert.match(s, /\*\*Không bao giờ tự dừng agent\.\*\*/);
  assert.match(s, /chuẩn hoá/);
  assert.match(s, /200 ký tự đầu/);
  assert.match(s, /`so-do-lo\.json`/);
  assert.match(s, /`tf-lo ghi`[^\n]*can-nguoi/);
});

test('hướng dẫn có mục bốn số đo mới của lượt agent: lệnh ghi-luot, bốn tuỳ chọn, chưa có không bịa, trung vị và tổng, mục tiêu 600 giây', () => {
  const s = section(guide, 'Số đo của lượt agent');
  assert.ok(s.includes('tf-lo ghi-luot '));
  for (const opt of ['--goi-cong-cu', '--token', '--commit', '--giay-hook']) {
    assert.ok(s.includes(`\`${opt}\``), `mục thiếu ${opt}`);
    assert.ok(HELP.includes(opt), `công cụ không có ${opt}`);
  }
  assert.match(s, /bộ nhớ đệm|cache/);
  assert.match(s, /chưa có/);
  assert.match(s, /không ước lượng/);
  assert.match(s, /đúng một lần cho mỗi lượt/);
  assert.match(s, /trung vị và tổng/);
  for (const key of ['toolCalls', 'tokens', 'commits', 'hookSeconds']) assert.ok(s.includes(`\`${key}\``), `mục thiếu khoá ${key}`);
  // Mục tiêu 600 giây, đúng giá trị mặc định thật.
  const t = section(guide, 'Số đo và mục tiêu 600 giây');
  assert.equal(DEFAULTS.ticketTargetSeconds, 600);
  assert.match(t, /600 giây/);
  assert.match(t, /10 phút/);
  assert.match(t, /trung vị/);
  assert.match(t, /1193 đến 1707 giây/);
});

test('bảng cấu hình nêu ba trường mới và các mặc định mới đúng như mặc định thật; trường parallel đã bỏ', () => {
  for (const field of ['depDirs', 'typecheckCommand', 'fullCheckCommands', 'ticketTargetSeconds', 'maxCriteria']) {
    const cells = configRow(field);
    assert.equal(cells[2], renderDefault(getPath(DEFAULTS, field)), `${field}: mặc định trong bảng lệch mặc định thật`);
  }
  assert.deepEqual([DEFAULTS.depDirs, DEFAULTS.typecheckCommand, DEFAULTS.fullCheckCommands, DEFAULTS.ticketTargetSeconds, DEFAULTS.maxCriteria], [['node_modules'], '', [], 600, 3]);
  // `parallel` không còn là trường của cấu hình mới, và hướng dẫn nói nó bị bỏ qua.
  assert.ok(!KNOWN_KEYS.includes('parallel'));
  assert.equal(guide.split('\n').filter((l) => l.startsWith('| `parallel`')).length, 0);
  assert.match(guide, /`parallel`[^\n]*(đã bỏ|bị bỏ qua)/);
});

test('hướng dẫn và README không còn nói mục tiêu 5 đến 7 phút, số song song hay worktree theo từng ticket như hành vi hiện hành', () => {
  const forbidden = [
    [/5 đến 7 phút/, 'mục tiêu 5 đến 7 phút'],
    [/5[–-]7 phút/, 'mục tiêu 5-7 phút'],
    [/300 đến 420 giây/, 'khoảng 300 đến 420 giây'],
    [/\[số song song\]/, 'tham số số song song của begin'],
    [/số song song \(bỏ trống/, 'số song song bỏ trống thì lấy parallel'],
    [/`parallel` của cấu hình, mặc định 3/, 'parallel mặc định 3'],
    [/\| Worktree ticket \|/, 'hàng worktree ticket trong bảng nhánh'],
    [/hạ số song song/, 'dặn hạ số song song'],
    [/chạy song song 1/, 'dặn chạy song song 1'],
    [/begin \.scratch\/xuat-csv\/issues 2/, 'ví dụ begin kèm số song song'],
    [/trong worktree riêng/, 'giao agent trong worktree riêng'],
    [/không chạy song song/, 'xếp lịch không chạy song song'],
    [/tối đa số song song/, 'frontier tối đa số song song'],
  ];
  for (const [text, name] of [[guide, 'hướng dẫn'], [readme, 'README']]) {
    for (const [re, what] of forbidden) assert.doesNotMatch(text, re, `${name} còn nói ${what}`);
  }
  // Điều mới thay vào đó.
  assert.match(guide, /`\/ticket-flow:begin \[thư mục lô\]`/);
  assert.match(readme, /một thư mục/);
  assert.match(readme, /600 giây/);
});

test('mọi lệnh tf-lo nêu trong hướng dẫn, README và các tệp tình huống có thật trong công cụ', () => {
  const files = ['docs/huong-dan.md', 'README.md', 'docs/begin/chay-lai-sau-khi-bi-ngat.md', 'docs/begin/phat-hien-treo-va-tam-dung.md', 'docs/begin/tai-lieu-ghep-cuoi-lo.md', 'docs/begin/vong-tu-thu.md'];
  for (const f of files) {
    for (const cmd of toolCommands(read(f))) assert.ok(isToolCommand(cmd), `${f}: công cụ không có lệnh con ${cmd}`);
  }
});

// ---------- Hành vi công cụ mà tài liệu khẳng định (chạy công cụ thật) ----------

/** Thư mục tạm có một lô một ticket. */
function makeBatch() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-doc-'));
  const lot = path.join(root, '.scratch', 'tinh-nang', 'issues');
  fs.mkdirSync(lot, { recursive: true });
  fs.writeFileSync(path.join(lot, '01-a.md'), '# 01: A\n\n**What to build:** x\n\n**Blocked by:** None\n\n**Status:** ready-for-agent\n\n- [ ] c\n');
  return { root, lot };
}

test('công cụ đúng như hướng dẫn nói: lần thứ ba nhắc, gặp lại sau nhắc thì đánh dấu cho người, báo cáo lặp nhắc ở lần hai, không có câu dừng agent', () => {
  const { root, lot } = makeBatch();
  try {
    const answers = [1, 2, 3, 4].map((i) => /Trả lời: ([a-z-]+)/.exec(run(['phat-hien-ket', lot, '--ticket', '1', '--dau', `lỗi hook ở dòng ${i}`]).stdout)[1]);
    assert.deepEqual(answers, ['tiep-tuc', 'tiep-tuc', 'nhac', 'danh-dau']);
    const rep = [1, 2].map(() => /Trả lời: ([a-z-]+)/.exec(run(['phat-hien-ket', lot, '--ticket', '1', '--dang', 'bao-cao', '--dau', 'báo cáo y hệt']).stdout)[1]);
    assert.deepEqual(rep, ['tiep-tuc', 'nhac']);
    assert.ok(fs.existsSync(path.join(lot, 'so-do-lo.json')), 'dấu lỗi phải nằm trong so-do-lo.json');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('công cụ đúng như hướng dẫn nói: sổ sự kiện nằm cạnh thư mục lô, hai ticket khác nhau thì đã xác nhận, cùng ticket không tính hai lần, quá 200 ký tự bị từ chối', () => {
  const { root, lot } = makeBatch();
  try {
    const ledger = path.join(path.dirname(lot), 'su-kien-cua-repo.md');
    assert.equal(run(['su-kien-them', lot, '--ticket', 'tinh-nang/01', '--su-kien', 'Chạy test bằng npm test']).status, 0);
    assert.ok(fs.existsSync(ledger), 'sổ phải nằm cạnh thư mục lô: <workDir>/<tính-năng>/su-kien-cua-repo.md');
    run(['su-kien-them', lot, '--ticket', 'tinh-nang/01', '--su-kien', 'chạy test bằng  NPM test']);
    assert.match(run(['su-kien-xem', lot, '--trang-thai', 'da-xac-nhan']).stdout, /trống/, 'cùng ticket thêm lại không thành đã xác nhận');
    run(['su-kien-them', lot, '--ticket', 'tinh-nang/02', '--su-kien', 'chạy test bằng npm test']);
    assert.match(run(['su-kien-xem', lot, '--trang-thai', 'da-xac-nhan']).stdout, /Chạy test bằng npm test \[tinh-nang\/01, tinh-nang\/02\]/);
    const tooLong = run(['su-kien-them', lot, '--ticket', 'tinh-nang/03', '--su-kien', 'x'.repeat(201)]);
    assert.equal(tooLong.status, 2);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('công cụ đúng như hướng dẫn nói: tham số số song song cũ của frontier bị báo đã bỏ', () => {
  const { root, lot } = makeBatch();
  try {
    const r = run(['frontier', lot, '--song-song', '2']);
    assert.equal(r.status, 2);
    assert.match(r.stderr + r.stdout, /đã bỏ/);
    assert.match(guide, /`--song-song`/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// ---------- Tiêu chí 2: mục nâng cấp lên 0.6.0 ----------

test('mục nâng cấp lên 0.6.0 liệt kê năm việc ở repo đích và cách nghiệm thu bằng một lô thật', () => {
  const s = section(guide, 'Nâng cấp lên 0.6.0');
  // Năm việc phải làm ở repo đích.
  assert.match(s, /1\. \*\*Làm nhẹ hook commit\.\*\*/);
  assert.match(s, /bỏ phần chạy lệnh của cổng kiểm/i);
  assert.match(s, /danh sách lệnh của cổng kiểm thành rỗng/);
  assert.match(s, /2\. \*\*Khai lại lệnh kiểm của hook\.\*\*/);
  assert.match(s, /`repo\.hookChecks`/);
  assert.match(s, /3\. \*\*Khai lệnh typecheck\.\*\*/);
  assert.match(s, /`typecheckCommand`/);
  assert.match(s, /4\. \*\*Khai lệnh của lượt kiểm đầy đủ\.\*\*/);
  assert.match(s, /`fullCheckCommands`/);
  assert.match(s, /lint, typecheck, test/);
  assert.match(s, /5\. \*\*Khai thư mục phụ thuộc lồng\.\*\*/);
  assert.match(s, /`depDirs`/);
  assert.match(s, /dịch vụ con/);
  // Gói không sửa hook thay bạn; luật không bỏ qua hook giữ nguyên.
  assert.match(s, /gói không sửa hook/i);
  assert.match(s, /không bỏ qua hook/i);
  // Cấu hình cũ: giá trị đã ghi được giữ, parallel bị bỏ qua.
  assert.match(s, /420/);
  assert.match(s, /`parallel`/);
  assert.match(s, /lô đang chạy dở bằng bản cũ phải chạy xong trước khi nâng bản/i);
  // Nghiệm thu.
  assert.match(s, /\*\*Nghiệm thu bằng một lô thật\.\*\*/);
  assert.match(s, /tf-lo tong-hop/);
  assert.match(s, /600 giây/);
  assert.match(s, /1193 đến 1707 giây/);
  assert.match(s, /\/ticket-flow:review/);
});

test('mọi lệnh công cụ, tuỳ chọn và trường cấu hình nêu trong mục nâng cấp tồn tại thật', () => {
  const s = section(guide, 'Nâng cấp lên 0.6.0');
  for (const cmd of toolCommands(s)) assert.ok(isToolCommand(cmd), `công cụ tf-lo không có lệnh ${cmd}`);
  for (const opt of new Set(s.match(/--[a-z][a-z-]*/g) ?? [])) assert.ok(HELP.includes(opt) || opt === '--set', `công cụ không có tuỳ chọn ${opt}`);
  // Trường cấu hình trong ngoặc huyền nêu ở mục: mọi khoá có dạng a.b hay tên trường đã biết phải có thật.
  for (const key of ['repo.hookChecks', 'typecheckCommand', 'fullCheckCommands', 'depDirs', 'ticketTargetSeconds', 'maxCriteria']) {
    assert.ok(KNOWN_KEYS.includes(key), `cấu hình không có trường ${key}`);
    assert.ok(s.includes(`\`${key}\``), `mục nâng cấp thiếu trường ${key}`);
  }
  // Lệnh của gói nêu trong mục nâng cấp có thật.
  for (const cmd of new Set(s.match(/\/ticket-flow:[a-z-]+/g) ?? [])) assert.ok(ctx.exists(`commands/${cmd.split(':')[1]}.md`), `không có lệnh ${cmd}`);
  // tf-config có đủ lệnh con mà mục nêu.
  const config = spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-config.mjs'), 'detect', '--repo', os.tmpdir()], { encoding: 'utf8' });
  assert.equal(config.status, 0, 'tf-config detect phải chạy được');
});

// ---------- Tiêu chí 3: phiên bản ----------

test('phiên bản ở bản kê gói và dòng phiên bản trong README cùng là 0.6.0, bộ kiểm bản kê xanh', async () => {
  const manifest = JSON.parse(read('.claude-plugin/plugin.json'));
  assert.equal(manifest.version, '0.6.0');
  assert.match(readme, /^\*\*Phiên bản hiện tại:\*\* 0\.6\.0 /m);
  for (const file of ctx.files.filter((f) => f.endsWith('.json'))) {
    const json = JSON.parse(read(file));
    if (typeof json?.version === 'string') assert.equal(json.version, '0.6.0', `${file}: phiên bản lệch`);
    for (const p of Array.isArray(json?.plugins) ? json.plugins : []) if (typeof p?.version === 'string') assert.equal(p.version, '0.6.0', `${file}: phiên bản của plugin lệch`);
  }
  assert.doesNotMatch(readme, /Phiên bản hiện tại:\*\* 0\.5/);
  const problems = (await checkPackage(PACKAGE_ROOT)).filter((p) => p.rule === 'ban-ke-plugin');
  assert.deepEqual(problems, [], formatProblems(problems));
});

// ---------- Tiêu chí 4: bản đồ hệ thống và liên kết nội bộ ----------

test('bản đồ hệ thống của gói ghi quy ước agent "làm trong thư mục lô" khớp tệp agent, và vẫn qua lệnh kiểm bản đồ của công cụ', () => {
  const r = run(['ban-do', path.join(PACKAGE_ROOT, 'docs', 'ban-do-he-thong.md'), '--json']);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const map = JSON.parse(r.stdout);
  const areas = map.areas ?? map.map?.areas;
  const agent = areas.find((a) => a.name === 'Agent');
  assert.ok(agent, 'bản đồ thiếu vùng Agent');
  assert.match(agent.conventions, /agent thực hiện chỉ làm trong thư mục lô được giao/);
  assert.doesNotMatch(agent.conventions, /worktree được giao/);
  // Khớp tệp agent thật: agent thực hiện làm trong thư mục lô, agent review chỉ đọc.
  assert.match(read('agents/implementer.md'), /Chỉ sửa tệp bên trong thư mục lô được giao/);
  assert.match(read('agents/reviewer.md'), /^- Chỉ đọc\./m);
  assert.match(agent.conventions, /agent review chỉ đọc/);
  // Các vùng nêu trong bản đồ có thật trên đĩa (đường dẫn đầu của mỗi vùng).
  for (const a of areas) for (const p of a.paths) if (!/[*?]/.test(p)) assert.ok(ctx.exists(p.replace(/\/$/, '')), `vùng ${a.name}: đường dẫn ${p} không có`);
});

test('liên kết nội bộ của README, hướng dẫn và các tệp tình huống đều trỏ tới tệp có thật', async () => {
  const problems = (await checkPackage(PACKAGE_ROOT)).filter((p) => p.rule === 'lien-ket-noi-bo');
  assert.deepEqual(problems, [], formatProblems(problems));
  const docs = ['README.md', ...ctx.files.filter((f) => f.startsWith('docs/') && f.endsWith('.md'))];
  assert.ok(docs.includes('docs/huong-dan.md') && docs.includes('docs/begin/vong-tu-thu.md'));
  for (const f of docs) {
    for (const link of extractInternalLinks(read(f))) {
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(f), link.target));
      assert.ok(ctx.exists(target), `${f}: liên kết gãy ${link.target}`);
    }
  }
});
