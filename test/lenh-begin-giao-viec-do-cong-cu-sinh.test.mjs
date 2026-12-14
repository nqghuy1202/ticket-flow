// Lệnh chạy lô (commands/begin.md) dùng lời giao việc do công cụ sinh: ở cả ba chỗ giao việc (thực hiện, review, sửa lại)
// lệnh bảo chạy `tf-lo giao-viec` và đưa nguyên đầu ra cho agent, không còn danh sách hướng dẫn tự soạn.
//
// Các lệnh `giao-viec` trong văn bản lệnh được lấy ra, thay chỗ giữ chỗ bằng giá trị của lô tạm và chạy thật như tiến trình con.
// Những ý trước đây được canh trong mục "Lời giao việc cho agent thực hiện" và bước 4 của lệnh (danh sách tự soạn) nay được canh
// ở đầu ra thật của lệnh `giao-viec` (nhóm test "ý cũ chuyển sang đầu ra thật" cuối tệp) hoặc ở phần văn bản lệnh còn giữ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { readMainWithSplits } from '../lib/check/tep-tach.mjs';
import { CODES } from '../lib/check/rules/quy-tac-giao-dien.mjs';

const ctx = createContext(PACKAGE_ROOT);
const bodyOf = (file) => {
  const fm = parseFrontmatter(ctx.read(file));
  assert.ok(fm.ok, `${file}: ${fm.error}`);
  return fm.body;
};
const BEGIN = readMainWithSplits(ctx);
const REVIEWER = bodyOf('agents/reviewer.md');
const HEADING = 'Lời giao việc do công cụ sinh';

/** Phần thân từ tiêu đề `## <đầu>` tới tiêu đề `## ` kế tiếp. */
function section(text, heading) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${heading}`));
  assert.ok(start !== -1, `thiếu mục "## ${heading}"`);
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Mục đánh số `n. ` của một phần (từ đầu mục tới mục đánh số kế tiếp ở cột đầu). */
function item(text, n) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`${n}. `));
  assert.ok(start !== -1, `thiếu mục ${n}`);
  const end = lines.findIndex((l, i) => i > start && /^\d+\. /.test(l));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Điểm còn thiếu: nhãn của các điểm có mẫu không khớp. */
const lacking = (text, points) => points.filter((p) => !p.tests.every((re) => re.test(text))).map((p) => p.label);

/** Phá một ý: thay `from` bằng `to`; báo lỗi nếu không có gì để thay. */
function broken(text, from, to = '') {
  assert.ok(text.includes(from), `không có "${from}" để phá`);
  return text.split(from).join(to);
}

/** Kiểm hàm kiểm: bản thật không thiếu gì, bản bị phá thiếu đúng điểm có nhãn đó. */
function assertDetects(text, points, breaks) {
  assert.deepEqual(lacking(text, points), []);
  for (const [label, from, to] of breaks) assert.ok(lacking(broken(text, from, to), points).includes(label), `phá "${from}" mà không báo thiếu: ${label}`);
}

/** Nội dung các khối mã ```<lang> của văn bản (bỏ thụt lề chung của khối nếu khối nằm trong mục danh sách). */
function fenced(text, lang) {
  return [...text.matchAll(new RegExp(`^( *)\`\`\`${lang}\\n([\\s\\S]*?)\\n\\1\`\`\`$`, 'gm'))].map((m) =>
    m[2]
      .split('\n')
      .map((l) => (l.startsWith(m[1]) ? l.slice(m[1].length) : l))
      .join('\n'),
  );
}

// ---------- Hạ tầng: lô tạm và chạy lệnh của văn bản ----------

const WORKTREE = '/tmp/gv-worktrees/lo-thu/03';
const TICKET_NAME = '03-viec.md';
const TICKET = [
  '# 03: Việc thử lời giao việc',
  '',
  '**What to build:** Làm việc thử.  ',
  '',
  '**Blocked by:** None',
  '',
  '**Status:** ready-for-agent',
  '',
  '**Vùng chạm:** Thư viện, Không có vùng này',
  '',
  '- [ ] Tiêu chí một',
  '- [ ] Tiêu chí hai',
  '',
].join('\n');
const RESULT_BLOCK = '## Kết quả\n\n**Test:** BAO-CAO-CUA-AGENT-THUC-HIEN\n';

const FULL_CONFIG = {
  targetBranch: 'main',
  testCommand: 'npm run kiem-thu-rieng',
  language: { docs: 'vi', commit: 'en' },
  repo: {
    commitHook: true,
    hookChecks: ['npm run lint-rieng'],
    docCoupling: true,
    docCouplingRule: 'Sửa lib/** thì sửa docs/ghep.md',
    docUpdateTiming: 'cuoi-lo',
    webUi: true,
    astryx: true,
  },
};
const MIN_CONFIG = { targetBranch: 'main' };

const MAP = [
  '# Bản đồ',
  '',
  '**Commit:** abcdef1',
  '',
  '## Thư viện',
  '**Mô tả:** Mã dùng chung.',
  '**Đường dẫn:** lib/',
  '**Tệp chính:** lib/a.js',
  '**Quy ước:** QUY-UOC-THU-VIEN',
  '**Lệnh test:** node --test test/a.test.mjs',
  '',
  '## Tài liệu',
  '**Mô tả:** Hướng dẫn.',
  '**Đường dẫn:** docs/',
  '**Tệp chính:** docs/d.md',
  '**Quy ước:** KHONG-DUOC-TRICH',
  '**Lệnh test:** node --test test/d.test.mjs',
  '',
].join('\n');

/** Repo tạm có cấu hình, lô `lo-thu` với tệp ticket và spec; `<repo>/.scratch/lo-thu/issues/03-viec.md`. */
function makeRepo(t, { config, ticket = TICKET, map, extraTickets = {} }) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-begin-gv-')));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  fs.mkdirSync(path.join(repo, '.git'));
  fs.mkdirSync(path.join(repo, '.claude'), { recursive: true });
  if (config !== undefined) fs.writeFileSync(path.join(repo, '.claude', 'ticket-flow.json'), JSON.stringify(config));
  const lot = path.join(repo, '.scratch', 'lo-thu', 'issues');
  fs.mkdirSync(lot, { recursive: true });
  fs.writeFileSync(path.join(lot, TICKET_NAME), ticket);
  for (const [name, text] of Object.entries(extraTickets)) fs.writeFileSync(path.join(lot, name), text);
  fs.writeFileSync(path.join(repo, '.scratch', 'lo-thu', 'spec.md'), '# spec\n');
  if (map !== undefined) fs.writeFileSync(path.join(repo, 'ban-do.md'), map);
  return { repo, lot, ticketFile: path.join(lot, TICKET_NAME) };
}

const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

/** Chạy một dòng lệnh shell của văn bản như tiến trình con: `${CLAUDE_PLUGIN_ROOT}` là gốc gói, `node` là node đang chạy test. */
function sh(command) {
  const env = { ...cleanEnv(), CLAUDE_PLUGIN_ROOT: PACKAGE_ROOT, PATH: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH ?? ''}` };
  const r = spawnSync('sh', ['-c', command], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  // Lệnh có `--ra-tep` ghi lời giao vào tệp và chỉ in đường dẫn: nội dung lời giao là nội dung tệp đó.
  const written = /^Lời giao đã ghi vào tệp: (.+)$/m.exec(r.stdout ?? '');
  return { status: r.status, out: written ? fs.readFileSync(written[1].trim(), 'utf8') : r.stdout, err: r.stderr, summary: r.stdout };
}

/** Thay chỗ giữ chỗ của lệnh bằng giá trị của lô tạm; còn sót chỗ giữ chỗ nào thì lỗi (shell sẽ hiểu `<` là chuyển hướng). */
function fill(command, lot, extra = {}) {
  const values = {
    '<lô>': lot,
    '<tệp>': TICKET_NAME,
    '<worktree>': WORKTREE,
    '<f>': 'lo-thu',
    '<NN>': '03',
    '<lý-do-trượt>': 'Test A đỏ: mong 1, nhận 2',
    '<ghi chú sửa ngay>': 'Đổi tên biến cho rõ nghĩa',
    ...extra,
  };
  let out = command;
  for (const [k, v] of Object.entries(values)) out = out.replaceAll(k, v);
  assert.doesNotMatch(out, /<[^>\n]+>/, `còn chỗ giữ chỗ chưa thay trong: ${out}`);
  return out;
}

/** Các lệnh `giao-viec` ghi trong khối mã của văn bản lệnh chạy lô, kèm dạng của chúng. */
function giaoViecCommands(text) {
  return fenced(text, 'sh')
    .filter((c) => c.includes('tf-lo.mjs" giao-viec "')) // không lấy `giao-viec-lo` (review cả lô, test riêng ở lenh-begin-luong-nhieu-worktree.test.mjs)
    .map((c) => ({ command: c.trim(), form: /--dang (\S+)/.exec(c)?.[1] }));
}

/** Chạy lệnh `giao-viec` của dạng `form` lấy từ văn bản, thêm `extra` (đoạn lệnh đã quote) vào cuối. */
function runForm(form, lot, { extra = '', text = BEGIN, values = {} } = {}) {
  const found = giaoViecCommands(text).filter((c) => c.form === form);
  assert.equal(found.length, 1, `mong đúng một lệnh giao-viec dạng ${form} trong văn bản, được ${found.length}`);
  return sh(`${fill(found[0].command, lot, values)} ${extra}`.trim());
}

// ---------- Tiêu chí 1: ba lệnh trong văn bản chạy thật ----------

test('năm lệnh giao-viec ghi trong lệnh chạy lô, lấy từ văn bản và chạy thật trên lô tạm: cả năm dạng ghi lời giao ra tệp (--ra-tep)', (t) => {
  const commands = giaoViecCommands(BEGIN);
  assert.deepEqual(commands.map((c) => c.form).sort(), ['review', 'review-lai', 'sua-ghi-chu', 'sua-lai', 'thuc-hien'], 'đúng năm lệnh, mỗi dạng một lệnh');
  for (const c of commands) assert.match(c.command, / --ra-tep$/, `${c.form}: lệnh ghi lời giao ra tệp`);
  const { lot, ticketFile } = makeRepo(t, { config: FULL_CONFIG, ticket: `${TICKET}\n${RESULT_BLOCK}` });
  const titles = {
    'thuc-hien': '# Lời giao việc cho agent thực hiện',
    review: '# Lời giao việc cho agent review',
    'sua-lai': '# Lời giao việc cho lượt sửa lại',
    'sua-ghi-chu': '# Lời giao việc cho lượt sửa ghi chú',
    'review-lai': '# Lời giao việc cho agent review lại (sau lượt sửa lại)',
  };
  for (const { form } of commands) {
    const r = runForm(form, lot);
    assert.equal(r.status, 0, `${form}: ${r.err}`);
    assert.ok(r.out.startsWith(titles[form]), `${form}: đầu ra phải mở bằng tiêu đề của dạng, được: ${r.out.slice(0, 60)}`);
    for (const v of [WORKTREE, 'lo/lo-thu', 'ticket/lo-thu/03', ticketFile, '- [ ] Tiêu chí một', '- [ ] Tiêu chí hai']) assert.ok(r.out.includes(v), `${form}: thiếu ${v}`);
    assert.equal(r.err, '', `${form}: không in gì ra stderr`);
    assert.match(r.summary, /^Lời giao đã ghi vào tệp: .+\n/, `${form}: đầu ra chuẩn chỉ nêu tệp lời giao`);
    assert.ok(r.summary.length < 600 && !r.summary.includes('- [ ] Tiêu chí một'), `${form}: đầu ra chuẩn không chép nội dung lời giao`);
  }
  // Dạng sửa lại mang lý do trượt nguyên văn; hai dạng kia không có khối lý do.
  assert.ok(runForm('sua-lai', lot).out.includes('Test A đỏ: mong 1, nhận 2'));
  assert.ok(!runForm('thuc-hien', lot).out.includes('Lý do trượt (nguyên văn)'));
  // Dạng sửa ghi chú mang ghi chú nguyên văn, và không mang khối lý do trượt.
  const notes = runForm('sua-ghi-chu', lot).out;
  assert.ok(notes.includes('Đổi tên biến cho rõ nghĩa'));
  assert.ok(!notes.includes('Lý do trượt (nguyên văn)'));
  // Dạng review bỏ báo cáo ở mục kết quả; dạng thực hiện giữ nguyên văn cả tệp.
  assert.ok(!runForm('review', lot).out.includes('BAO-CAO-CUA-AGENT-THUC-HIEN'));
  assert.ok(runForm('thuc-hien', lot).out.includes('BAO-CAO-CUA-AGENT-THUC-HIEN'));
});

test('cách chạy lệnh của văn bản đỏ khi lệnh sai: dạng lạ, thiếu tham số bắt buộc, thiếu lý do trượt, tệp ticket không có', (t) => {
  const { lot } = makeRepo(t, { config: FULL_CONFIG });
  const mutate = (form, from, to) => ({ ...giaoViecCommands(BEGIN).find((c) => c.form === form) }).command.replace(from, to);
  const run = (command) => sh(fill(command, lot));
  assert.notEqual(run(mutate('review', '--dang review', '--dang xem')).status, 0, 'dạng lạ');
  assert.notEqual(run(mutate('thuc-hien', '--nhanh-lo "lo/<f>" ', '')).status, 0, 'thiếu nhánh lô');
  assert.notEqual(run(mutate('sua-lai', ' --ly-do-truot "<lý-do-trượt>"', '')).status, 0, 'sửa lại thiếu lý do trượt');
  const gone = sh(fill(giaoViecCommands(BEGIN).find((c) => c.form === 'thuc-hien').command, lot, { '<tệp>': '99-khong-co.md' }));
  assert.notEqual(gone.status, 0, 'tệp ticket không có thì lệnh thoát khác 0');
  assert.equal(gone.out, '', 'và không in lời giao việc nào để đưa cho agent');
});

test('tham số thêm trong văn bản chạy thật: --trich-them có ở dạng thực hiện và sửa lại, dạng review không nhận; --chay-song-song đã bỏ (ticket 09 của lô rút ngắn)', (t) => {
  const s = section(BEGIN, HEADING);
  const extraArg = /`(--trich-them "[^`"]*")`/.exec(s)?.[1];
  assert.ok(extraArg, 'văn bản phải nêu tham số --trich-them');
  const { lot } = makeRepo(t, { config: FULL_CONFIG });
  const extra = fill(extraArg, lot, { '<phần-trích>': 'Bản đồ riêng: vùng X có lệnh test make x' });
  for (const form of ['thuc-hien', 'sua-lai']) {
    const r = runForm(form, lot, { extra });
    assert.equal(r.status, 0, `${form}: ${r.err}`);
    assert.doesNotMatch(r.out, /Ticket đang chạy song song/, `${form}: không còn mục song song`);
    assert.equal(runForm(form, lot, { extra: '--chay-song-song "ticket-04=/tmp/gv-worktrees/lo-thu/04"' }).status, 2, `${form}: --chay-song-song đã bỏ`);
    const block = r.out.slice(r.out.indexOf('BẮT ĐẦU PHẦN NGƯỜI ĐIỀU PHỐI THÊM'), r.out.indexOf('HẾT PHẦN NGƯỜI ĐIỀU PHỐI THÊM'));
    assert.ok(block.includes('Bản đồ riêng: vùng X có lệnh test make x'), `${form}: phần trích riêng nằm trong khối được đánh dấu`);
  }
  // Dạng review không nhận các tham số thêm (công cụ từ chối).
  for (const arg of [extra, '--ban-do "x.md"']) assert.equal(runForm('review', lot, { extra: arg }).status, 2, arg);
  // Không truyền --trich-them thì không có khối "người điều phối thêm" (văn bản chỉ cho một cửa duy nhất).
  assert.doesNotMatch(runForm('thuc-hien', lot).out, /Phần người điều phối thêm/);
});

// ---------- Tiêu chí 2: luật cho người điều phối ----------

const RULES = [
  { label: 'ghi lời giao ra tệp rồi gọi agent bằng lời ngắn cố định, không chép nội dung lời giao', tests: [/gọi lệnh con sinh lời giao với tuỳ chọn `--ra-tep`/, /không chép nội dung lời giao vào lời gọi agent/, /không thêm, không sửa, không bớt chữ nào/] },
  { label: 'người điều phối không thêm sự kiện về code', tests: [/Không thêm sự kiện về code vào lời giao việc/, /Mọi sự kiện về code nằm trong tệp ticket/, /không viết thêm câu nào vào tệp lời giao/] },
  { label: 'thấy ticket thiếu hay sai thì dừng ticket đó và báo người dùng, không vá bằng lời giao việc', tests: [/Thấy ticket thiếu hay sai thì DỪNG ticket đó và báo người dùng; KHÔNG vá bằng lời giao việc/] },
  { label: 'nêu các trường hợp ticket thiếu hay sai', tests: [/lệnh `giao-viec` thoát khác 0 vì chính tệp ticket/, /lệch với code thật/, /agent thực hiện báo ticket lệch code/, /mục "Đối chiếu sự kiện" của kết luận review/] },
  { label: 'cách xử lý: không giao, ghi cần người kèm lý do, giữ worktree và nhánh ticket, nói với người dùng', tests: [/không giao agent và không giao lượt kế tiếp/, /--trang-thai can-nguoi --ly-do/, /giữ worktree và nhánh ticket nếu đã có \(bước 3 mục 6\)/, /nói với người dùng ticket nào sai ở đâu/] },
  { label: 'ticket phụ thuộc chờ, không bi-chan; ticket khác chạy tiếp', tests: [/Ticket phụ thuộc vào nó chờ, không ghi `bi-chan`; ticket khác chạy tiếp/] },
  { label: 'phần trích bản đồ riêng của repo chỉ đi qua --trich-them', tests: [/chỉ đi qua `--trich-them`: chép NGUYÊN VĂN/, /Không có chỗ nào khác để thêm phần trích/, /Phần người điều phối thêm \(không do công cụ sinh từ ticket\)/] },
];

test('lệnh chạy lô cấm người điều phối thêm sự kiện về code và nêu cách xử lý khi ticket thiếu hay sai', () => {
  assertDetects(section(BEGIN, HEADING), RULES, [
    ['ghi lời giao ra tệp rồi gọi agent bằng lời ngắn cố định, không chép nội dung lời giao', 'không chép nội dung lời giao vào lời gọi agent', 'chép tóm tắt lời giao vào lời gọi agent'],
    ['người điều phối không thêm sự kiện về code', 'Không thêm sự kiện về code vào lời giao việc', 'Thêm sự kiện về code vào lời giao việc'],
    ['thấy ticket thiếu hay sai thì dừng ticket đó và báo người dùng, không vá bằng lời giao việc', 'KHÔNG vá bằng lời giao việc', 'vá bằng lời giao việc'],
    ['nêu các trường hợp ticket thiếu hay sai', 'lệch với code thật', 'khác'],
    ['cách xử lý: không giao, ghi cần người kèm lý do, giữ worktree và nhánh ticket, nói với người dùng', '--trang-thai can-nguoi', '--trang-thai hong'],
    ['ticket phụ thuộc chờ, không bi-chan; ticket khác chạy tiếp', 'không ghi `bi-chan`', 'ghi `bi-chan`'],
    ['phần trích bản đồ riêng của repo chỉ đi qua --trich-them', 'Không có chỗ nào khác để thêm phần trích', ''],
  ]);
});

test('cách xử lý ticket sai khớp các chỗ giao việc: bước 3 mục 5, bước 5 mục 2 và bước 6 mục 2 trỏ về mục lời giao việc do công cụ sinh', () => {
  assert.match(item(section(BEGIN, 'Bước 3'), 5), /Thoát 3: ticket lệch code[^\n]*Không giao; xử lý như ticket sai \(mục "Lời giao việc do công cụ sinh"\)/);
  assert.match(section(BEGIN, 'Bước 5'), /ticket sai \(không phải code sai\) thì đó là ticket thiếu hay sai: dừng ticket theo mục "Lời giao việc do công cụ sinh", không gửi sửa lại/);
  assert.match(item(section(BEGIN, 'Bước 6'), 2), /không thêm nhận định hay sự kiện về code vào lý do/);
});

test('lệnh ghi can-nguoi của văn bản chạy thật: ticket ra khỏi frontier, ticket phụ thuộc chờ chứ không bị ghi bi-chan, ticket khác chạy tiếp', (t) => {
  const dependent = '# 04: Phụ thuộc\n\n**What to build:** việc\n\n**Blocked by:** 03\n\n**Status:** ready-for-agent\n\n- [ ] tiêu chí\n';
  const other = '# 05: Khác\n\n**What to build:** việc\n\n**Blocked by:** None\n\n**Status:** ready-for-agent\n\n- [ ] tiêu chí\n';
  const { lot, ticketFile } = makeRepo(t, { config: FULL_CONFIG, extraTickets: { '04-phu-thuoc.md': dependent, '05-khac.md': other } });
  const cmd = fenced(section(BEGIN, HEADING), 'sh').find((c) => c.includes('--trang-thai can-nguoi'));
  assert.ok(cmd, 'thiếu lệnh ghi can-nguoi');
  const r = sh(fill(cmd, lot, { '<ticket thiếu hay sai ở đâu>': 'Tiêu chí hai nêu hàm không có trong code' }));
  assert.equal(r.status, 0, r.err + r.out);
  const written = fs.readFileSync(ticketFile, 'utf8');
  assert.match(written, /can-nguoi|ready-for-human/);
  assert.ok(written.includes('Tiêu chí hai nêu hàm không có trong code'), 'lý do được ghi vào mục kết quả');
  const state = JSON.parse(sh(`node "\${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" frontier "${lot}" --json`).out);
  assert.deepEqual(state.frontier.map((x) => x.number), [5], 'ticket 03 không vào frontier; ticket không phụ thuộc vẫn chạy');
  assert.deepEqual(state.markBlocked, [], 'ticket phụ thuộc không bị ghi bi-chan');
  assert.deepEqual(state.waiting.map((w) => w.number), [4]);
  assert.equal(state.summary['can-nguoi'], 1);
});

test('ticket đã ghi can-nguoi chỉ chạy lại khi người dùng đổi Status về ready-for-agent: văn bản dặn đúng điều đó (chạy thật với frontier)', (t) => {
  const s = section(BEGIN, HEADING);
  assert.match(s, /họ cần sửa tệp ticket VÀ đổi dòng `\*\*Status:\*\*` về `ready-for-agent`/);
  assert.match(s, /chỉ sửa nội dung thì chạy lại lô vẫn bỏ qua nó và lô báo xong/);
  // Hàm kiểm đỏ khi câu dặn bị bỏ.
  assert.doesNotMatch(broken(s, 'VÀ đổi dòng `**Status:**` về `ready-for-agent`', ''), /đổi dòng `\*\*Status:\*\*` về `ready-for-agent`/);

  const { lot, ticketFile } = makeRepo(t, { config: FULL_CONFIG });
  const cmd = fenced(s, 'sh').find((c) => c.includes('--trang-thai can-nguoi'));
  assert.equal(sh(fill(cmd, lot, { '<ticket thiếu hay sai ở đâu>': 'Tiêu chí hai nêu hàm không có' })).status, 0);
  const frontierOf = () => JSON.parse(sh(`node "\${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" frontier "${lot}" --json`).out).frontier.map((x) => x.number);
  assert.deepEqual(frontierOf(), [], 'vừa ghi can-nguoi: không vào frontier');
  // Người dùng chỉ sửa nội dung ticket: vẫn không vào frontier (lô báo xong mà bỏ qua ticket).
  fs.writeFileSync(ticketFile, `${fs.readFileSync(ticketFile, 'utf8')}\nĐã sửa nội dung.\n`);
  assert.deepEqual(frontierOf(), [], 'chỉ sửa nội dung thì ticket vẫn nằm ngoài frontier');
  // Đổi Status về ready-for-agent thì chạy lại được.
  fs.writeFileSync(ticketFile, fs.readFileSync(ticketFile, 'utf8').replace(/^\*\*Status:\*\*.*$/m, '**Status:** ready-for-agent'));
  assert.deepEqual(frontierOf(), [3], 'đổi Status về ready-for-agent thì vào frontier');
});

/** Dấu vết lời dặn do người điều phối tự viết ở bước trượt (công cụ đã sinh các lời dặn này trong đầu ra dạng sua-lai). */
const FIX_SELF_WRITTEN = [
  [/yêu cầu agent (cập nhật nhánh ticket|sửa nguyên nhân)/, 'lời dặn "yêu cầu agent …" do người điều phối viết'],
  [/đưa kèm lệnh đỏ[^\n]*test đỏ đã đối chiếu/, 'đưa test đỏ đã đối chiếu (suy luận của người điều phối) vào lý do'],
  [/test đỏ đã đối chiếu với thay đổi của ticket/, 'test đỏ đã đối chiếu với thay đổi của ticket'],
];
const fixSelfWritten = (text) => FIX_SELF_WRITTEN.filter(([re]) => re.test(text)).map(([, label]) => label);

test('bước trượt không bảo người điều phối viết thêm lời dặn vào lời giao việc: lý do truyền nguyên văn, kiem-dot-gop chỉ gồm lệnh đỏ và phần lỗi', () => {
  const s6 = section(BEGIN, 'Bước 6');
  assert.deepEqual(fixSelfWritten(s6), []);
  // Hàm kiểm đỏ khi các câu cũ quay lại.
  const old = '- Xung đột hoặc kiểm đợt gộp đỏ: yêu cầu agent cập nhật nhánh ticket theo nhánh lô. Với kiểm đợt gộp, đưa kèm lệnh đỏ, phần lỗi của đầu ra và test đỏ đã đối chiếu với thay đổi của ticket.\n- Gộp bị hook chặn: yêu cầu agent sửa nguyên nhân';
  assert.equal(fixSelfWritten(old).length, 3);
  assert.match(s6, /Lượt kiểm đầy đủ sau gộp đỏ \(`kiem-dot-gop`\): `--ly-do-truot` chỉ gồm lệnh đỏ và phần lỗi của đầu ra, nguyên văn/);
  assert.match(s6, /KHÔNG đưa vào lý do/);
  assert.match(s6, /Gộp bị hook chặn: `--ly-do-truot` là nguyên văn đầu ra lỗi của hook/);
  assert.match(s6, /Xung đột khi gộp: `--ly-do-truot` là danh sách tệp xung đột/);
  // Chọn ticket gây lỗi là việc của công cụ (kiem-ke-tiep), người điều phối không tự đối chiếu bằng tay.
  assert.match(item(section(BEGIN, 'Bước 5'), 4), /KHÔNG tự dò thủ phạm bằng tay[^\n]*hỏi công cụ bằng `kiem-ke-tiep`/);
});

test('lý do trượt nhiều dòng có dấu nháy đơn, đặt trong nháy đơn nối bằng \'\\\'\' như văn bản dặn, đi nguyên văn qua shell vào lời giao việc sửa lại', (t) => {
  assert.match(section(BEGIN, HEADING), /dấu nháy đơn bên trong nối bằng `'\\''`/);
  const { lot } = makeRepo(t, { config: FULL_CONFIG });
  const reason = "Lỗi phải sửa:\n- test 'a' đỏ: mong \"1\", nhận $HOME `x`\n  thụt lề giữ nguyên";
  const quoted = `'${reason.replaceAll("'", "'\\''")}'`;
  const command = giaoViecCommands(BEGIN).find((c) => c.form === 'sua-lai').command.replace('"<lý-do-trượt>"', quoted);
  const r = sh(fill(command, lot));
  assert.equal(r.status, 0, r.err);
  assert.ok(r.out.includes(reason), 'lý do nguyên văn, shell không đổi ký tự nào');
});

// ---------- Tiêu chí 3: định dạng kết luận trùng với lời agent review (so trực tiếp hai tệp) ----------

/** Khối ```text duy nhất của văn bản; không đúng một khối thì lỗi. */
function onlyTextBlock(text, label) {
  const blocks = fenced(text, 'text');
  assert.equal(blocks.length, 1, `${label}: mong đúng một khối \`\`\`text, được ${blocks.length}`);
  return blocks[0];
}

/** Vấn đề: hai khối định dạng kết luận không trùng nhau từng ký tự. */
const formatProblems = (a, b) => (a === b ? [] : ['định dạng kết luận của lệnh chạy lô khác định dạng của agent review']);

test('định dạng kết luận trong lệnh chạy lô trùng nguyên văn với định dạng trong lời agent review (so trực tiếp hai tệp)', () => {
  const inBegin = onlyTextBlock(BEGIN, 'commands/begin.md');
  const inReviewer = onlyTextBlock(REVIEWER, 'agents/reviewer.md');
  assert.deepEqual(formatProblems(inBegin, inReviewer), []);
  // Có đủ các tiêu đề theo thứ tự và khối danh mục kiểm bảy dòng (không so rỗng với rỗng).
  const headings = ['KẾT LUẬN: ĐẠT | TRƯỢT', 'Tiêu chí:', 'Đối chiếu sự kiện:', 'Danh mục kiểm:', 'Lỗi phải sửa:', 'Ghi chú không chặn:'];
  const at = headings.map((h) => inBegin.split('\n').indexOf(h));
  assert.ok(at.every((i) => i !== -1) && at.every((i, k) => k === 0 || i > at[k - 1]), `tiêu đề thiếu hoặc sai thứ tự: ${at}`);
  assert.equal(inBegin.split('\n').filter((l) => /^- (Bảo mật|Hiệu năng) \//.test(l)).length, 7, 'danh mục kiểm đủ bảy dòng');
  // Hàm so đỏ khi một bên đổi dù chỉ một ký tự, hay thiếu một dòng của danh mục.
  assert.ok(formatProblems(inBegin.replace('Ghi chú không chặn:', 'Ghi chú:'), inReviewer).length > 0);
  assert.ok(formatProblems(inBegin.replace(/^- Hiệu năng \/ Tải thừa dữ liệu:.*\n/m, ''), inReviewer).length > 0);
  assert.ok(formatProblems(`${inBegin}\n`, inReviewer).length > 0);
  // Lệnh nói định dạng này là định dạng duy nhất của agent review.
  assert.match(item(section(BEGIN, 'Bước 5'), 2), /định dạng DUY NHẤT của agent review/);
});

const REVIEW_TEST_RULE = [
  { label: 'không nhận và không chạy lệnh test đầy đủ', tests: [/không nhận và không chạy lệnh test đầy đủ/] },
  { label: 'chỉ chạy riêng test liên quan khi nghi một tiêu chí', tests: [/Chỉ khi nghi một tiêu chí/, /chạy riêng test liên quan/] },
  { label: 'chạy test liên quan ngay trong thư mục lô được giao', tests: [/chạy riêng test liên quan[^\n]*ngay trong thư mục lô/] },
  { label: 'không dựng bản xuất tạm và không sao chép thư mục', tests: [/không dựng bản xuất tạm và không sao chép thư mục/] },
];

// Cùng một bộ điểm cho cả hai tệp: tệp agent review và lời lệnh chạy lô nói giống nhau.
const REVIEW_TEST_RULE_REVIEWER = REVIEW_TEST_RULE;

test('quy tắc agent review chạy test nào trong lệnh chạy lô khớp tệp agent review (cùng các điểm, so trực tiếp hai tệp)', () => {
  const s4 = section(BEGIN, 'Bước 5');
  assert.deepEqual(lacking(s4, REVIEW_TEST_RULE), [], 'lệnh chạy lô');
  // Tệp agent review và lời lệnh chạy lô nói cùng một quy tắc: chạy test ngay trong thư mục được giao, không bản xuất tạm.
  assert.deepEqual(lacking(REVIEWER, REVIEW_TEST_RULE_REVIEWER), [], 'tệp agent review');
  assertDetects(s4, REVIEW_TEST_RULE, [
    ['không nhận và không chạy lệnh test đầy đủ', 'không nhận và không chạy lệnh test đầy đủ', 'chạy đủ bộ test'],
    ['chạy test liên quan ngay trong thư mục lô được giao', 'ngay trong thư mục lô', 'trên bản sao'],
    ['không dựng bản xuất tạm và không sao chép thư mục', 'không dựng bản xuất tạm và không sao chép thư mục', 'dựng bản xuất tạm bằng git archive'],
  ]);
  assert.doesNotMatch(s4, /git archive/, 'lời lệnh không còn bảo review dựng bản xuất bằng git archive');
  // Lệnh không còn bảo agent review chạy lại đủ bộ test hay đưa lệnh test đầy đủ cho nó.
  assert.doesNotMatch(s4, /chỉ đưa[^\n]*lệnh test/);
});

test('lời giao review do công cụ sinh có quy tắc tài liệu ghép và cờ giao diện, không có lệnh test đầy đủ (chạy thật lệnh review của văn bản)', (t) => {
  const { lot } = makeRepo(t, { config: FULL_CONFIG });
  const full = runForm('review', lot);
  assert.equal(full.status, 0, full.err);
  assert.ok(full.out.includes('Sửa lib/** thì sửa docs/ghep.md'), 'quy tắc tài liệu ghép nguyên văn');
  assert.match(full.out, /tài liệu ghép chưa được cập nhật trên nhánh ticket là đúng thiết kế, không trượt vì lý do đó/);
  assert.match(full.out, /Giao diện web[^\n]*bật; Astryx[^\n]*bật/);
  assert.match(full.out, /GD-1 đến GD-5/);
  assert.ok(!full.out.includes('npm run kiem-thu-rieng'), 'review không nhận lệnh test đầy đủ');
  assert.match(full.out, /Không chạy lại đủ bộ test/);
  const sameCommit = makeRepo(t, { config: { targetBranch: 'main', repo: { docCoupling: true, docUpdateTiming: 'cung-commit' } } });
  assert.match(runForm('review', sameCommit.lot).out, /kiểm mỗi tệp code đã sửa có tài liệu ghép được cập nhật cùng commit/);
});

// ---------- Tiêu chí 4: không còn danh sách hướng dẫn tự soạn ----------

/** Dấu vết của danh sách tự soạn lời giao việc trong văn bản lệnh. */
const SELF_COMPOSED_MARKERS = [
  [/^## Lời giao việc cho agent thực hiện/m, 'mục "Lời giao việc cho agent thực hiện"'],
  [/Lời giao việc phải tự đủ \(agent không thấy hội thoại này\)/, 'câu mở danh sách tự soạn'],
  [/Lời giao review gồm:/, 'danh sách lời giao review tự soạn'],
  [/Đường dẫn TUYỆT ĐỐI của worktree và tên nhánh ticket/, 'dòng worktree và nhánh tự soạn'],
  [/Nội dung đầy đủ của tệp ticket \(mô tả và mọi tiêu chí/, 'dòng nội dung ticket tự soạn'],
  [/Ticket nào đang chạy song song, ở worktree nào/, 'dòng ticket song song tự soạn'],
  [/Cách xác định test liên quan: khi có phần trích/, 'dòng cách xác định test tự soạn'],
  [/Hook commit và cách kiểm: nói repo có hook commit/, 'dòng hook tự soạn'],
  [/Cách tìm tài liệu ghép: nguyên văn `repo\.docCouplingRule`/, 'dòng cách tìm tài liệu ghép tự soạn'],
  [/Cờ Astryx \(`repo\.astryx`\): bật thì nói/, 'dòng cờ Astryx tự soạn'],
  [/Bộ quy tắc giao diện: chỉ khi `repo\.webUi` bật/, 'dòng bộ quy tắc giao diện tự soạn'],
  [/Bước dựng thư mục phụ thuộc nếu worktree còn thiếu/, 'dòng dựng phụ thuộc tự soạn'],
  [/dán nguyên chữ phần trích của các vùng/, 'dòng dán phần trích tự soạn'],
  [/ban-do-trich "<bản-đồ>" --vung/, 'lệnh trích bản đồ cho lời giao việc tự soạn'],
  [/Diff BA CHẤM `git -C "<worktree>" diff|diff BA CHẤM `git -C "<worktree>" diff/, 'lệnh diff tự soạn trong lời giao review'],
  [/Trả về đúng định dạng: `KẾT LUẬN: ĐẠT \| TRƯỢT` \/ `Tiêu chí:`/, 'định dạng kết luận rút gọn tự soạn'],
];

const selfComposed = (text) => SELF_COMPOSED_MARKERS.filter(([re]) => re.test(text)).map(([, label]) => label);

test('lệnh chạy lô không còn danh sách hướng dẫn tự soạn lời giao việc; ba chỗ giao việc trỏ về lệnh sinh của công cụ', () => {
  assert.deepEqual(selfComposed(BEGIN), []);
  // Hàm kiểm đỏ khi ý cũ quay lại.
  const old = `## Lời giao việc cho agent thực hiện\n\nLời giao việc phải tự đủ (agent không thấy hội thoại này), gồm:\n- Đường dẫn TUYỆT ĐỐI của worktree và tên nhánh ticket; chỉ sửa tệp.\n- Cờ Astryx (\`repo.astryx\`): bật thì nói repo dùng Astryx`;
  assert.deepEqual(selfComposed(old), ['mục "Lời giao việc cho agent thực hiện"', 'câu mở danh sách tự soạn', 'dòng worktree và nhánh tự soạn', 'dòng cờ Astryx tự soạn']);
  // Mục lời giao việc còn lại chỉ là phần dùng công cụ: không có mục danh sách dài, tiêu đề là mục mới.
  const s = section(BEGIN, HEADING);
  assert.match(s, /Người điều phối KHÔNG tự soạn lời giao việc/);
  // Ba chỗ giao việc đều dùng đầu ra của công cụ.
  assert.match(item(section(BEGIN, 'Bước 3'), 5), /ghi lời giao việc dạng `thuc-hien` vào tệp/);
  assert.match(item(section(BEGIN, 'Bước 3'), 5), /Gọi agent `ticket-flow:implementer` chạy NỀN[^\n]*lời ngắn cố định[^\n]*không chép nội dung lời giao vào lời gọi/);
  assert.match(item(section(BEGIN, 'Bước 5'), 2), /lời giao `review` do công cụ sinh/);
  assert.match(item(section(BEGIN, 'Bước 5'), 2), /lời giao `giao-viec-lo`/);
  assert.match(item(section(BEGIN, 'Bước 6'), 2), /tệp do lệnh `giao-viec` dạng `sua-lai` ghi \(`--ra-tep`/);
  // Mọi chỗ trong văn bản nhắc "lời giao việc" cũ theo tên mục đều trỏ đúng mục còn tồn tại.
  for (const m of BEGIN.matchAll(/mục "(Lời giao việc[^"]*)"/g)) assert.equal(m[1], HEADING, `trỏ tới mục không còn: ${m[1]}`);
});

test('bước chuẩn bị bản đồ riêng của repo chỉ cho một cửa đưa phần trích vào lời giao việc: --trich-them', () => {
  const s2 = item(section(BEGIN, 'Bước 2'), 5);
  assert.match(s2, /tự trích phần liên quan tới vùng ticket khai, rồi đưa phần trích đó vào lời giao việc CHỈ qua tham số `--trich-them`/);
});

// ---------- Ý cũ chuyển sang đầu ra thật của lệnh giao-viec ----------
// Bảng (ý cũ canh ở đâu → nay canh ở đâu) nằm trong báo cáo của ticket 09; mỗi test dưới đây ghi ý cũ nó tiếp nhận.

test('ý cũ "lời giao việc tự đủ" (lenh-begin.test.mjs): worktree tuyệt đối, nội dung ticket, lệnh test, ngôn ngữ, hook, ghép tài liệu, commit trên nhánh ticket', (t) => {
  const { lot, ticketFile } = makeRepo(t, { config: FULL_CONFIG });
  const out = runForm('thuc-hien', lot).out;
  const POINTS = [
    { label: 'worktree tuyệt đối', tests: [/Worktree \(đường dẫn tuyệt đối\): \/tmp\/gv-worktrees\/lo-thu\/03/] },
    { label: 'nội dung ticket nguyên văn', tests: [/BẮT ĐẦU NỘI DUNG TỆP TICKET/, /- \[ \] Tiêu chí một/] },
    { label: 'lệnh test', tests: [/`testCommand`, chạy ở gốc worktree\): `npm run kiem-thu-rieng`/] },
    { label: 'ngôn ngữ', tests: [/`language\.docs`\): vi; ngôn ngữ commit \(`language\.commit`\): en/] },
    { label: 'hook', tests: [/Không sửa hook và không bỏ qua hook/, /`repo\.commitHook`\): bật/, /repo CÓ hook commit/] },
    { label: 'ghép tài liệu', tests: [/`repo\.docCoupling`\): bật/, /tìm tài liệu ghép với tệp đó/] },
    { label: 'commit trên nhánh ticket', tests: [/Commit trên nhánh ticket `ticket\/lo-thu\/03` đúng MỘT lần/] },
    { label: 'chỉ sửa trong thư mục lô, không đụng nhánh đích hay nhánh lô', tests: [/Chỉ sửa tệp bên trong thư mục lô được giao/, /Không đụng nhánh đích hay nhánh lô `lo\/lo-thu`; không gộp nhánh nào/] },
  ];
  assert.deepEqual(lacking(out, POINTS), []);
  assert.ok(out.includes(TICKET), 'nội dung ticket không đổi một ký tự');
  assert.ok(out.includes(ticketFile));
  // Không còn mục ticket song song; hook tắt thì nói không có hook; ngôn ngữ lấy từ cấu hình.
  const min = makeRepo(t, { config: { targetBranch: 'main', language: { docs: 'en', commit: 'vi' } } });
  const plain = runForm('thuc-hien', min.lot).out;
  assert.doesNotMatch(plain, /đang chạy song song/);
  assert.match(plain, /repo không có hook commit/);
  assert.match(plain, /`language\.docs`\): en; ngôn ngữ commit \(`language\.commit`\): vi/);
});

test('ý cũ về hook và kiểm (lenh-begin-cong-kiem-hai-tang.test.mjs): có hook hay không, hook chạy gì, chỉ chạy test liên quan, commit một lần, không sửa không bỏ qua hook, báo cáo có dòng Test đã chạy', (t) => {
  const { lot } = makeRepo(t, { config: FULL_CONFIG });
  const out = runForm('thuc-hien', lot).out;
  const POINTS = [
    { label: 'nói repo có hook commit hay không và hook chạy gì', tests: [/Hook commit \(`repo\.commitHook`\): bật/, /Lệnh kiểm của hook \(`repo\.hookChecks`\):\n {2}- `npm run lint-rieng`/] },
    { label: 'chỉ chạy test liên quan, không lint và không cả bộ test', tests: [/Không chạy lint và không chạy toàn bộ bộ test của repo/] },
    { label: 'không chạy riêng các lệnh của hook', tests: [/không chạy riêng các lệnh mà hook commit chạy/] },
    { label: 'lượt kiểm đầy đủ do người điều phối chạy', tests: [/Người điều phối kiểm phần đó ở cổng kiểm của lô/] },
    { label: 'commit đúng một lần mỗi lượt', tests: [/đúng MỘT lần cho lượt này/] },
    { label: 'không sửa và không bỏ qua hook', tests: [/Không sửa hook và không bỏ qua hook \(không `--no-verify`/] },
    { label: 'báo cáo có dòng Test đã chạy', tests: [/một dòng `Test đã chạy: …`/] },
  ];
  assert.deepEqual(lacking(out, POINTS), []);
  // Không còn dặn chạy lệnh của hook sau thay đổi đầu tiên hay trước mỗi lần commit.
  for (const re of [/ngay sau thay đổi đầu tiên/, /trước mỗi lần commit/, /dặn agent chạy chúng/]) assert.doesNotMatch(out, re, `đầu ra còn ý cũ: ${re}`);
  // Hook trống thì nói không có lệnh kiểm của hook; repo không có hook thì nói không có.
  const bare = makeRepo(t, { config: MIN_CONFIG });
  const bareOut = runForm('thuc-hien', bare.lot).out;
  assert.match(bareOut, /không có lệnh kiểm của hook/);
  assert.match(bareOut, /Hook commit \(`repo\.commitHook`\): tắt/);
  // Phần còn lại trong văn bản lệnh: dòng Test đã chạy dùng để ghi ticket được kiểm bằng gì.
  const s = section(BEGIN, HEADING);
  assert.match(s, /dòng `Test đã chạy: …`/);
  assert.match(s, /ghi ticket được kiểm bằng gì \(bước 5 mục 1\)/);
});

test('ý cũ về cấu hình (lenh-begin-toc-do.test.mjs): cách tìm tài liệu ghép, cờ Astryx, bộ quy tắc giao diện khi repo.webUi bật và không nhắc khi tắt, hướng dẫn repo đích thắng', (t) => {
  const on = runForm('thuc-hien', makeRepo(t, { config: FULL_CONFIG }).lot).out;
  const off = runForm('thuc-hien', makeRepo(t, { config: MIN_CONFIG }).lot).out;
  // Cách tìm tài liệu ghép: nguyên văn quy tắc khi không trống, trống thì tự tìm theo cách repo khai.
  assert.ok(on.includes('`repo.docCouplingRule`): Sửa lib/** thì sửa docs/ghep.md'));
  const noRule = runForm('thuc-hien', makeRepo(t, { config: { targetBranch: 'main', repo: { docCoupling: true, docCouplingRule: '' } } }).lot).out;
  assert.match(noRule, /`repo\.docCouplingRule`\): không khai \(tự tìm theo cách repo khai/);
  // Cờ Astryx.
  assert.match(on, /Repo dùng Astryx: ticket đổi phần hiển thị chọn component và kiểu từ Astryx, không dựng thành phần mới và không thêm thư viện giao diện khác/);
  assert.doesNotMatch(off, /Repo dùng Astryx/);
  // Bộ quy tắc giao diện: đường dẫn tuyệt đối có thật, đủ dải mã, hướng dẫn repo đích thắng; tắt thì không nhắc.
  const rules = path.join(PACKAGE_ROOT, 'docs', 'quy-tac-giao-dien.md');
  assert.ok(on.includes(rules) && path.isAbsolute(rules) && ctx.exists('docs/quy-tac-giao-dien.md'));
  assert.ok(on.includes(`${CODES[0]} đến ${CODES.at(-1)}`), 'nêu dải mã quy tắc');
  assert.match(on, /hướng dẫn của repo đích thắng khi mâu thuẫn/);
  assert.doesNotMatch(off, /quy-tac-giao-dien|GD-1/);
  const text = ctx.read('docs/quy-tac-giao-dien.md');
  for (const code of CODES) assert.ok(text.includes(code), `tài liệu quy tắc thiếu ${code}`);
  // Mọi trường repo.* nhắc trong lời giao việc là trường cấu hình có thật.
  const fields = new Set([...on.matchAll(/`repo\.([A-Za-z]+)`/g)].map((m) => m[1]));
  for (const f of ['commitHook', 'hookChecks', 'docCoupling', 'docCouplingRule', 'docUpdateTiming', 'webUi', 'astryx']) assert.ok(fields.has(f), `đầu ra không nhắc repo.${f}`);
});

test('ý cũ về phần trích bản đồ (lenh-begin-ban-do-tai-lieu-ghep.test.mjs): theo vùng ticket khai, từ bản đồ mới nhất, nguyên chữ, vùng thiếu nêu rõ, không có phần trích thì nói rõ, lệnh test của vùng là cách xác định test', (t) => {
  const config = { ...FULL_CONFIG, repo: { ...FULL_CONFIG.repo, systemMap: 'ban-do.md' } };
  const { lot, repo } = makeRepo(t, { config, map: MAP });
  const out = runForm('thuc-hien', lot).out;
  const POINTS = [
    { label: 'vùng lấy từ dòng Vùng chạm của ticket', tests: [/trích các vùng ticket khai \(Thư viện, Không có vùng này\)/] },
    { label: 'dán nguyên chữ phần trích của vùng', tests: [/## Thư viện\n\*\*Mô tả:\*\* Mã dùng chung\.\n\*\*Đường dẫn:\*\* lib\/\n\*\*Tệp chính:\*\* lib\/a\.js\n\*\*Quy ước:\*\* QUY-UOC-THU-VIEN\n\*\*Lệnh test:\*\* node --test test\/a\.test\.mjs/] },
    { label: 'vùng khai mà bản đồ không có thì nêu rõ', tests: [/Vùng ticket khai mà chưa có trong bản đồ: Không có vùng này\./] },
    { label: 'phần trích chỉ để định hướng, code thật thắng', tests: [/chỉ để định hướng, code thật thắng/] },
    { label: 'lệnh test của vùng là cách xác định test liên quan', tests: [/Xác định test liên quan bằng dòng "Lệnh test" của vùng trong phần trích/, /Vùng không có lệnh test thì tự chọn test liên quan/] },
  ];
  assert.deepEqual(lacking(out, POINTS), []);
  assert.ok(!out.includes('KHONG-DUOC-TRICH'), 'vùng ticket không khai không được trích');
  assert.doesNotMatch(out, /Phần người điều phối thêm/, 'phần trích của bản đồ do gói lập là phần công cụ sinh, không nằm trong khối người điều phối thêm');
  // Bản đồ mới nhất: bản đã cập nhật cạnh lô thắng bản đồ trong repo.
  fs.writeFileSync(path.join(repo, '.scratch', 'lo-thu', 'ban-do-cap-nhat.md'), MAP.replace('QUY-UOC-THU-VIEN', 'QUY-UOC-BAN-CAP-NHAT'));
  const updated = runForm('thuc-hien', lot).out;
  assert.ok(updated.includes('QUY-UOC-BAN-CAP-NHAT') && !updated.includes('QUY-UOC-THU-VIEN'));
  fs.rmSync(path.join(repo, '.scratch', 'lo-thu', 'ban-do-cap-nhat.md'));
  // Ticket không khai vùng, repo không có bản đồ: nói rõ không có phần trích, không bịa.
  const noAreas = makeRepo(t, { config, map: MAP, ticket: TICKET.replace('**Vùng chạm:** Thư viện, Không có vùng này\n\n', '') });
  assert.match(runForm('thuc-hien', noAreas.lot).out, /Không có phần trích bản đồ: ticket không khai vùng chạm/);
  const noMap = makeRepo(t, { config: FULL_CONFIG });
  const noMapOut = runForm('thuc-hien', noMap.lot).out;
  assert.match(noMapOut, /Không có phần trích bản đồ: repo không có bản đồ hệ thống/);
  assert.match(noMapOut, /Không có phần trích bản đồ với lệnh test: chạy các tệp test bạn thêm hoặc sửa/);
  // Bản đồ riêng của repo (không do gói lập): không có phần trích tự động; phần trích riêng chỉ đi qua --trich-them.
  const own = makeRepo(t, { config, map: '# Kiến trúc\nBản đồ viết tay, không có dòng commit.\n' });
  const ownOut = runForm('thuc-hien', own.lot, { extra: '--trich-them "Vùng Thư viện: xem lib/a.js"' }).out;
  assert.match(ownOut, /không do gói lập/);
  assert.ok(ownOut.slice(ownOut.indexOf('BẮT ĐẦU PHẦN NGƯỜI ĐIỀU PHỐI THÊM')).includes('Vùng Thư viện: xem lib/a.js'));
  // Phần còn trong văn bản lệnh: bản đồ riêng của repo thì người điều phối tự trích.
  assert.match(item(section(BEGIN, 'Bước 2'), 5), /bản đồ riêng của repo, đọc như tài liệu/);
});

test('ý cũ về hai chế độ sửa tài liệu ghép (lenh-begin-ban-do-tai-lieu-ghep.test.mjs): cùng commit thì sửa cùng commit; cuối lô thì không sửa mà liệt kê, review không trượt vì tài liệu chưa cập nhật', (t) => {
  const sameCommit = runForm('thuc-hien', makeRepo(t, { config: { targetBranch: 'main', repo: { docCoupling: true, docUpdateTiming: 'cung-commit' } } }).lot).out;
  assert.match(sameCommit, /cập nhật trong cùng commit/);
  assert.doesNotMatch(sameCommit, /KHÔNG sửa tài liệu ghép/);
  const endOfLot = runForm('thuc-hien', makeRepo(t, { config: FULL_CONFIG }).lot).out;
  assert.match(endOfLot, /KHÔNG sửa tài liệu ghép/);
  assert.match(endOfLot, /mục riêng `Tài liệu cần cập nhật: …`/);
  const off = runForm('thuc-hien', makeRepo(t, { config: MIN_CONFIG }).lot).out;
  assert.doesNotMatch(off, /Tài liệu cần cập nhật/);
  assert.doesNotMatch(off, /cập nhật trong cùng commit/);
  // Review ở chế độ cuối lô không trượt vì tài liệu ghép chưa cập nhật.
  assert.match(runForm('review', makeRepo(t, { config: FULL_CONFIG }).lot).out, /không trượt vì lý do đó/);
});

test('ý cũ về lượt sửa lại (lenh-begin.test.mjs, lenh-begin-cong-kiem-hai-tang.test.mjs): commit mới, hook chặn thì sửa nguyên nhân (đầu ra thật của dạng sua-lai)', (t) => {
  const { lot } = makeRepo(t, { config: FULL_CONFIG });
  const out = runForm('sua-lai', lot).out;
  assert.match(out, /tạo commit MỚI \(không sửa lịch sử đã commit\), đúng một commit cho lượt này/);
  assert.doesNotMatch(out, /gộp `lo\/lo-thu` vào nhánh ticket/, 'một thư mục: không còn bước gộp nhánh lô vào nhánh ticket');
  assert.match(out, /hook chặn: sửa nguyên nhân trên nhánh ticket[^\n]*không sửa hay bỏ qua hook/);
  assert.match(out, /BẮT ĐẦU LÝ DO TRƯỢT \(nguyên văn\) -----\nTest A đỏ: mong 1, nhận 2\n-----8<----- HẾT LÝ DO TRƯỢT/);
});

test('ý cũ về lời giao review (lenh-begin.test.mjs, lenh-begin-toc-do.test.mjs): chỉ đọc, diff BA CHẤM, không đưa hội thoại agent thực hiện, đường dẫn tệp ticket gốc (đầu ra thật của dạng review)', (t) => {
  const { lot, ticketFile } = makeRepo(t, { config: FULL_CONFIG });
  const out = runForm('review', lot).out;
  const POINTS = [
    { label: 'chỉ đọc, không sửa, không commit', tests: [/Chỉ đọc\. Không sửa, tạo hay xoá tệp/, /không commit/] },
    { label: 'diff ba chấm giữa nhánh lô và nhánh ticket', tests: [/diff "lo\/lo-thu\.\.\.ticket\/lo-thu\/03"/, /Diff hai chấm sẽ hiện nhầm các ticket khác đã gộp vào nhánh lô như là bị xoá/] },
    { label: 'đọc tệp ticket gốc theo đường dẫn tuyệt đối', tests: [new RegExp(`Đọc tệp ticket gốc theo đường dẫn ${ticketFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)] },
    { label: 'không chạy lại đủ bộ test, chạy test liên quan ngay trong thư mục lô, chỉ đọc', tests: [/Không chạy lại đủ bộ test/, /test liên quan ngay trong thư mục lô/] },
    { label: 'luật test chứng minh hành vi', tests: [/Luật test chứng minh hành vi/] },
    { label: 'trả về đúng định dạng của tệp agent review', tests: [/Trả về đúng định dạng đã khai trong tệp agent review/, /KẾT LUẬN: ĐẠT \| TRƯỢT/] },
  ];
  assert.deepEqual(lacking(out, POINTS), []);
  // Không có chỗ nào trong lệnh review nhận báo cáo của agent thực hiện: cả văn bản lệnh lẫn công cụ đều nói vậy.
  assert.match(item(section(BEGIN, 'Bước 5'), 2), /KHÔNG đưa hội thoại hay báo cáo của agent thực hiện/);
  assert.equal(runForm('review', lot, { extra: '--bao-cao "BAO-CAO"' }).status, 2);
});
