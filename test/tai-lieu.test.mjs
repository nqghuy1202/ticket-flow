// Kiểm tài liệu của gói (README.md và docs/*.md): tồn tại, liên kết nội bộ đúng, nhắc đủ và đúng lệnh của gói,
// bảng model theo chặng khớp DEFAULTS, có danh sách kiểm trước lô đầu và mục an toàn, khớp hành vi của /begin.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGE_ROOT, checkPackage, createContext, formatProblems, loadRules, parseFrontmatter } from '../lib/check/index.mjs';
import { j } from '../lib/check/fixture.mjs';
import { extractInternalLinks } from '../lib/check/rules/lien-ket-noi-bo.mjs';
import { findForbidden } from '../lib/check/rules/noi-dung-cam.mjs';
import { CONFIG_FILE, DEFAULTS } from '../lib/config/index.mjs';
import { TICKET_STATUSES } from '../lib/tickets/index.mjs';
import { RESULT_FIELDS } from '../lib/tickets/write.mjs';

const ctx = createContext(PACKAGE_ROOT);
const README = 'README.md';
const GUIDE = 'docs/huong-dan.md';
/** Mọi tệp tài liệu của gói. */
const DOCS = [README, ...ctx.files.filter((f) => /^docs\/.+\.md$/.test(f))];
const read = (f) => ctx.read(f);
const allDocs = () => DOCS.map(read).join('\n');

/** Phần thân từ tiêu đề `## <đầu>` tới tiêu đề `## ` kế tiếp. */
function section(text, heading) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${heading}`));
  assert.ok(start !== -1, `thiếu mục "## ${heading}"`);
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

// ---------- Hàm kiểm (logic thuần, có ca đỏ ở dưới) ----------

/**
 * Lệnh của gói người dùng gõ được: mỗi tệp `commands/<tên>.md`, và mỗi skill
 * `skills/<tên>/SKILL.md` không khai `user-invocable: false`.
 */
function packageCommands(c) {
  const out = new Set();
  for (const f of c.files) {
    const cmd = /^commands\/([^/]+)\.md$/.exec(f);
    if (cmd) out.add(cmd[1]);
    const skill = /^skills\/([^/]+)\/SKILL\.md$/.exec(f);
    if (skill) {
      const fm = parseFrontmatter(c.read(f));
      if (!fm.ok || fm.data['user-invocable'] !== 'false') out.add(skill[1]);
    }
  }
  return out;
}

/** Lệnh `/ticket-flow:<tên>` được nhắc trong văn bản. */
const commandRefs = (text) => new Set([...text.matchAll(/\/ticket-flow:([a-z0-9-]+)/g)].map((m) => m[1]));

/** Vấn đề: lệnh của gói không được nhắc, và lệnh được nhắc mà gói không có. */
function commandProblems(text, commands) {
  const refs = commandRefs(text);
  return [
    ...[...commands].filter((n) => !refs.has(n)).map((n) => `tài liệu không nhắc /ticket-flow:${n}`),
    ...[...refs].filter((n) => !commands.has(n)).map((n) => `tài liệu nhắc /ticket-flow:${n} nhưng gói không có`),
  ];
}

/** Dòng bảng model: `| … | \`stages.<chặng>\` | \`<model>\` | \`<mức>\` | … |`. */
const modelRows = (text) =>
  [...text.matchAll(/^\|[^\n]*?`stages\.([a-z]+)`\s*\|\s*`([^`]+)`\s*\|\s*`([^`]+)`\s*\|/gm)].map((m) => ({
    stage: m[1],
    model: m[2],
    effort: m[3],
  }));

/** Vấn đề của bảng model so với giá trị mặc định (thiếu chặng, chặng lạ, lệch model hay mức). */
function modelTableProblems(rows, stages = DEFAULTS.stages) {
  const problems = [];
  for (const stage of Object.keys(stages)) {
    const found = rows.filter((r) => r.stage === stage);
    if (found.length !== 1) problems.push(`chặng ${stage}: có ${found.length} dòng, cần đúng 1`);
    for (const r of found) {
      if (r.model !== stages[stage].model) problems.push(`chặng ${stage}: model ${r.model} khác mặc định ${stages[stage].model}`);
      if (r.effort !== stages[stage].effort) problems.push(`chặng ${stage}: mức ${r.effort} khác mặc định ${stages[stage].effort}`);
    }
  }
  for (const r of rows) if (!(r.stage in stages)) problems.push(`chặng lạ: ${r.stage}`);
  return problems;
}

/** Liên kết nội bộ trỏ vào thư mục làm việc `.scratch/` (nằm ngoài gói khi cài). */
const scratchLinks = (file, text) =>
  extractInternalLinks(text)
    .filter(({ target }) => /(^|\/)\.scratch(\/|$)/.test(target))
    .map(({ line, target }) => `${file}:${line}: liên kết tới thư mục làm việc ${target}`);

// ---------- Tiêu chí 1: tồn tại và liên kết nội bộ ----------

test('README và trang hướng dẫn tồn tại; README dẫn tới trang hướng dẫn', () => {
  for (const f of [README, GUIDE]) assert.ok(ctx.files.includes(f), `thiếu ${f}`);
  const targets = extractInternalLinks(read(README)).map((l) => l.target);
  assert.ok(targets.includes(GUIDE), 'README phải liên kết tới trang hướng dẫn');
});

test('mọi liên kết nội bộ trong tài liệu trỏ tới tệp có thật, không trỏ vào thư mục làm việc', async () => {
  const problems = (await checkPackage(PACKAGE_ROOT)).filter((p) => p.rule === 'lien-ket-noi-bo' && DOCS.includes(p.file));
  assert.deepEqual(problems, [], formatProblems(problems));
  assert.deepEqual(DOCS.flatMap((f) => scratchLinks(f, read(f))), []);
  // Hàm kiểm đỏ khi có liên kết vào thư mục làm việc.
  assert.equal(scratchLinks('x.md', 'xem [spec](.scratch/a/spec.md) và [b](../.scratch/b.md)').length, 2);
  assert.deepEqual(scratchLinks('x.md', 'xem [hd](docs/huong-dan.md)'), []);
});

// ---------- Tiêu chí 2: lệnh của gói ----------

test('tài liệu nhắc mọi lệnh của gói (lệnh và skill gọi được) và không nhắc lệnh nào không có', () => {
  const commands = packageCommands(ctx);
  // Gói hiện có bốn lệnh và ba skill gọi được.
  for (const n of ['setup', 'start', 'begin', 'review', 'to-spec', 'to-tickets', 'grilling']) assert.ok(commands.has(n), n);
  assert.deepEqual(commandProblems(allDocs(), commands), []);
  // Trang vào (README) tự đủ: nhắc mọi lệnh.
  assert.deepEqual(commandProblems(read(README), commands), []);
  // Hàm kiểm đỏ ở cả hai chiều.
  const problems = commandProblems('/ticket-flow:setup /ticket-flow:khong-co', new Set(['setup', 'begin']));
  assert.ok(problems.some((p) => p.includes('không nhắc /ticket-flow:begin')));
  assert.ok(problems.some((p) => p.includes('/ticket-flow:khong-co nhưng gói không có')));
  // Skill tắt gọi trực tiếp không tính là lệnh.
  const hidden = { files: ['skills/an/SKILL.md'], read: () => '---\nname: an\ndescription: x\nuser-invocable: false\n---\n' };
  assert.deepEqual([...packageCommands(hidden)], []);
});

test('README có sáu bước, mỗi lệnh một ví dụ một dòng theo đúng thứ tự, kèm tiền tố tên gói', () => {
  const steps = ['setup', 'start', 'to-spec', 'to-tickets', 'begin', 'review'];
  const lines = read(README).split('\n');
  const examples = steps.map((s) => lines.findIndex((l) => l.startsWith(`/ticket-flow:${s}`)));
  assert.ok(examples.every((i) => i !== -1), `thiếu ví dụ: ${steps.filter((_, k) => examples[k] === -1)}`);
  assert.deepEqual([...examples].sort((a, b) => a - b), examples, 'ví dụ phải theo thứ tự quy trình');
  assert.match(lines[examples[1]], /^\/ticket-flow:start [^|]+\|[^|]+\|[^|]+$/, 'ví dụ /start có đủ ba phần');
  // Không nhắc lệnh dạng trần (thiếu tiền tố) trong tài liệu.
  for (const name of steps) {
    assert.doesNotMatch(allDocs(), new RegExp(`(^|[\\s\`(])/${name}\\b`), `/${name} phải viết kèm tiền tố /ticket-flow:`);
  }
});

test('README nêu cách cài từ chợ plugin, kể cả repo riêng tư', () => {
  const readme = read(README);
  const plugin = JSON.parse(read('.claude-plugin/plugin.json')).name;
  const market = JSON.parse(read('.claude-plugin/marketplace.json')).name;
  assert.match(readme, /\/plugin marketplace add <chủ>\/<repo>/);
  assert.ok(readme.includes(`/plugin install ${plugin}@${market}`), 'lệnh cài phải dùng đúng tên gói và tên chợ');
  assert.match(readme, /riêng tư/);
  // Claude Code chạy git không có lời nhắc tương tác: thông tin đăng nhập phải dùng được không cần gõ.
  assert.match(readme, /không có lời nhắc tương tác/);
  assert.match(readme, /`gh auth login` rồi `gh auth setup-git`/);
  assert.match(readme, /không đòi passphrase \(hoặc đã nạp vào `ssh-agent`\)/);
  assert.match(readme, /`known_hosts`/);
  // Câu sai cũ: clone được ở terminal (có thể hỏi mật khẩu) không chứng minh Claude Code tải được.
  assert.doesNotMatch(readme, /clone được thì Claude Code cũng tải được/);
});

test('README nói người phát hành phải tăng version mỗi lần phát hành và người dùng cập nhật thế nào', () => {
  const readme = read(README);
  const manifest = JSON.parse(read('.claude-plugin/plugin.json'));
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/, 'giữ trường version để phát hành theo version');
  assert.match(readme, /mỗi lần phát hành phải \*\*tăng `version`\*\* trong `\.claude-plugin\/plugin\.json`/);
  assert.match(readme, /chỉ đưa bản mới cho người dùng khi `version` đổi/);
  assert.match(readme, /`\/plugin marketplace update ticket-flow`, rồi `\/reload-plugins` hoặc mở phiên mới/);
});

// ---------- Tiêu chí 3: bảng model ----------

test('bảng model theo chặng trong tài liệu khớp giá trị mặc định của cấu hình', () => {
  const rows = modelRows(read(README));
  assert.deepEqual(modelTableProblems(rows), []);
  // Trang nào khác có bảng model thì cũng phải khớp.
  for (const f of DOCS.filter((x) => x !== README)) {
    const r = modelRows(read(f));
    if (r.length) assert.deepEqual(modelTableProblems(r), [], f);
  }
  // Hàm kiểm đỏ khi lệch model, lệch mức, thiếu chặng hay thừa chặng.
  const bad = modelRows(
    ['| a | `stages.reviewer` | `model-khac` | `low` | x |', '| b | `stages.la` | `m` | `high` | x |'].join('\n'),
  );
  const problems = modelTableProblems(bad);
  for (const re of [/reviewer: model model-khac/, /reviewer: mức low/, /implementer: có 0 dòng/, /chặng lạ: la/]) {
    assert.ok(problems.some((p) => re.test(p)), `${re}: ${problems}`);
  }
});

test('README nói chặng suy nghĩ chạy theo model của phiên, hai agent cố định model, đổi ở stages của tệp cấu hình', () => {
  const s = section(read(README), 'Model theo chặng');
  assert.match(s, /chạy theo model và mức suy luận của phiên Claude/);
  assert.doesNotMatch(s, /claude-fable/);
  assert.match(s, /Hai agent cố định model trong tệp agent/);
  assert.ok(s.includes(`sửa \`stages\` trong \`${CONFIG_FILE}\``), 'phải nói cách đổi model');
});

// ---------- Tiêu chí 4: danh sách kiểm và mục an toàn ----------

test('trang hướng dẫn có danh sách kiểm trước lô đầu đủ các ý', () => {
  const s = section(read(GUIDE), 'Danh sách kiểm trước lô đầu');
  const items = s.split('\n').filter((l) => l.startsWith('- [ ] '));
  assert.ok(items.length >= 9, `quá ít mục: ${items.length}`);
  const has = (re) => items.some((l) => re.test(l));
  for (const [what, re] of [
    ['đã khai lệnh kiểm của hook và cách tìm tài liệu ghép', /đã khai lệnh kiểm của hook.*cách tìm tài liệu ghép/i],
    ['bỏ qua test cần mạng và nhạy thời gian', /bỏ qua test cần mạng và test nhạy thời gian/],
    ['thư mục phụ thuộc được git bỏ qua', /Thư mục phụ thuộc .*git bỏ qua/],
    ['thư mục lô có phụ thuộc để chạy test', /tf-lo dung-thu-muc-lo.*thư mục lô dùng được/],
    ['lệnh test chạy được ở thư mục lô', /Lệnh test chạy được từ gốc thư mục lô/],
    ['hook chạy đủ bộ test thì làm nhẹ hook', /hook commit chạy cả lint, typecheck và toàn bộ test thì làm nhẹ hook/],
    ['sự kiện đã kiểm theo ký hiệu và khớp code', /ký hiệu \(không số dòng\).*tf-lo kiem-su-kien/],
    ['ghép code với tài liệu có câu nhắc', /ghép code với tài liệu: ticket đã có câu nhắc/],
    ['chưa commit sẽ không có mặt', /chỉ thấy code đã commit trên nhánh đó.*chưa commit.*không có mặt/],
    ['lô thử đầu nên nhỏ', /Lô thử đầu tiên nên nhỏ/],
  ]) assert.ok(has(re), `danh sách kiểm thiếu: ${what}`);
});

test('trang hướng dẫn có mục an toàn: không tự push, không sandbox nên không chạy lệnh ghi dữ liệu thật, không bỏ qua hook', () => {
  const s = section(read(GUIDE), 'An toàn');
  assert.match(s, /Không tự push, không đụng nhánh đích/);
  assert.match(s, /Không có sandbox/);
  assert.match(s, /ticket \*\*không được\*\* chạy lệnh ghi dữ liệu thật/);
  assert.match(s, /Không bỏ qua hook/);
  assert.match(s, /Quy tắc của repo thắng/);
});

// ---------- Tài liệu khớp hành vi thật của gói ----------

test('trang hướng dẫn khớp /begin: tên nhánh, worktree, gộp --no-ff, ghi bằng tf-lo ghi, giá trị mặc định', () => {
  const guide = read(GUIDE);
  const begin = read('commands/begin.md');
  for (const s of [
    'lo/<f>',
    'ticket/<f>/<NN>',
    '<thư-mục-cha>/<tên-repo>-worktrees/<f>/lo',
    'merge --ff-only',
    'tf-lo.mjs" ghi',
  ]) assert.ok(begin.includes(s), `begin.md không còn "${s}": cập nhật test và tài liệu`);
  // Một thư mục lô, ticket lần lượt: không còn worktree theo từng ticket, gộp tua nhanh thay cho gộp --no-ff của ticket.
  for (const s of ['lo/<f>', 'ticket/<f>/<NN>', '<thư-mục-cha>/<tên-repo>-worktrees/<f>/lo', 'merge --ff-only ticket/<f>/<NN>', 'merge --no-ff lo/<f>', 'tf-lo ghi']) {
    assert.ok(guide.includes(s), `trang hướng dẫn thiếu "${s}"`);
  }
  assert.ok(!guide.includes('<thư-mục-cha>/<tên-repo>-worktrees/<f>/<NN>`: nhánh'), 'bảng nhánh không còn hàng worktree ticket');
  assert.doesNotMatch(guide, /`parallel` của cấu hình, mặc định 3/);
  assert.match(guide, new RegExp(`\`maxFixAttempts\` lần sửa \\(mặc định ${DEFAULTS.maxFixAttempts}\\)`));
  // Chạy lại sau khi ngắt: điều kiện "đã gộp" chỉ xét commit gộp của riêng lô, không dựa vào thông điệp.
  const resume = guide.slice(guide.indexOf('**Chạy lại sau khi bị ngắt.**'), guide.indexOf('**Tổng kết.**'));
  assert.match(resume, /[Tt]rạng thái nhánh trong thư mục lô/);
  assert.match(resume, /nhánh ticket nằm trọn trong nhánh lô/);
  assert.match(resume, /ít nhất một commit riêng/);
  assert.match(resume, /Không dựa vào thông điệp commit/);
  // Điều kiện chi tiết (kể cả lô cũ gộp bằng commit gộp) nằm ở tệp tình huống mà mục trỏ tới.
  const resumeFile = read('docs/begin/chay-lai-sau-khi-bi-ngat.md');
  assert.match(resume, /\(begin\/chay-lai-sau-khi-bi-ngat\.md\)/);
  assert.match(resumeFile, /<đích>\.\.lo\/<f>/);
  assert.match(resumeFile, /cha thứ hai/);
  // Cổng kiểm hai tầng: cổng của ticket có agent review và không có test riêng; test của đợt là lượt kiểm đầy đủ sau gộp.
  assert.ok(guide.includes('`ticket-flow:reviewer`'), 'cổng của ticket có agent review');
  assert.ok(guide.indexOf('Người điều phối không chạy lệnh test cho từng ticket ở cổng này') < guide.indexOf('MỘT lượt kiểm đầy đủ trên nhánh lô'), 'cổng ticket trước lượt kiểm đầy đủ');
  // Trạng thái và nhãn mục kết quả lấy đúng từ module ticket.
  for (const s of TICKET_STATUSES) assert.ok(guide.includes(`\`${s}\``), `thiếu trạng thái ${s}`);
  for (const [, label] of RESULT_FIELDS) assert.ok(guide.includes(`- ${label}:`), `thiếu nhãn mục kết quả ${label}`);
});

test('trang hướng dẫn có cách đọc /review, cách tự gộp nhánh lô + push + dọn worktree bằng tay', () => {
  const guide = read(GUIDE);
  const review = section(guide, '6. Cách đọc');
  for (const s of ['**Lô:**', '**Bảng từng ticket:**', '**Đã kiểm / Không kiểm được:**', '**Bước tiếp theo:**']) assert.ok(review.includes(s), s);
  assert.match(review, /hỏng thắng/);
  assert.match(review, /`can-nguoi`/);
  const merge = section(guide, '7. Tự gộp');
  for (const re of [/git switch <đích>/, /git merge --no-ff lo\/<f>/, /git push origin <đích>/, /git worktree remove/, /git branch -d lo\/<f>/]) {
    assert.match(merge, re);
  }
  assert.ok(merge.indexOf('git merge --no-ff') < merge.indexOf('git push'), 'gộp và chạy test trước khi push');
});

test('có nguồn và giấy phép của skill chép ngoài, và đoạn dán vào tệp hướng dẫn agent của repo đích', () => {
  const src = section(read(GUIDE), 'Nguồn và giấy phép');
  assert.match(src, /mattpocock\/skills/);
  assert.match(src, /commit `5beb35b`/);
  assert.match(src, /MIT/);
  for (const name of ['grilling', 'to-spec', 'to-tickets']) assert.ok(src.includes(`../skills/${name}/LICENSE`), name);
  assert.match(section(read(README), 'Nguồn và giấy phép'), /MIT/);
  // Đoạn dán có tiêu đề `## ticket-flow` trong khối code, nên cắt tới mục kế tiếp thay vì tới `## ` đầu tiên.
  const guide = read(GUIDE);
  const snippet = guide.slice(guide.indexOf('## Đoạn dán vào tệp hướng dẫn agent'), guide.indexOf('## Nguồn và giấy phép'));
  assert.ok(snippet.length > 0, 'thiếu mục đoạn dán');
  assert.match(snippet, /```markdown\n## ticket-flow/);
  assert.ok(snippet.includes(CONFIG_FILE));
  assert.match(snippet, /không push/);
});

// ---------- Dọn nợ README ----------

test('README nói đúng thực tế: không còn câu "chưa có lệnh" và liệt kê mọi quy tắc của bộ kiểm', async () => {
  const readme = read(README);
  assert.doesNotMatch(readme, /chưa có lệnh, skill hay agent nào/);
  assert.doesNotMatch(readme, /đang dựng khung/);
  for (const rule of await loadRules()) assert.ok(readme.includes(`\`${rule.id}\``), `README thiếu quy tắc ${rule.id}`);
  assert.match(readme, /node --test/);
});

// ---------- Tiêu chí 5: không tên dự án gốc, không đường dẫn máy ----------

test('tài liệu không chứa tên dự án gốc hay đường dẫn máy riêng', async () => {
  const problems = (await checkPackage(PACKAGE_ROOT)).filter((p) => p.rule === 'noi-dung-cam' && DOCS.includes(p.file));
  assert.deepEqual(problems, [], formatProblems(problems));
  // Bộ kiểm dùng ở trên đỏ với đường dẫn máy (chuỗi ghép lúc chạy để tệp này không tự vi phạm).
  assert.ok(findForbidden(j('xem /', 'Users', '/ai-do/repo')).length > 0);
});
