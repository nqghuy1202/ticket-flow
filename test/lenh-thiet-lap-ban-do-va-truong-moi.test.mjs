// Nội dung lệnh thiết lập (commands/setup.md): hai nhánh bản đồ, bước trình duyệt trước khi ghi bản đồ,
// không commit, hỏi hạ mức suy luận, trình hai trường số mới; cùng logic hạ mức ở lib/config.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { DEFAULTS, EFFORTS, KNOWN_KEYS, buildProposal, effortDowngrades } from '../lib/config/index.mjs';
import { DEFAULT_MAP_FILE } from '../lib/config/detect.mjs';

const ctx = createContext(PACKAGE_ROOT);
const body = parseFrontmatter(ctx.read('commands/setup.md')).body;
const step = (n) => {
  const start = body.indexOf(`## Bước ${n}:`);
  const next = body.indexOf('## Bước ', start + 1);
  return body.slice(start, next === -1 ? undefined : next);
};
const mapSection = body.slice(body.indexOf('### Bản đồ hệ thống'), body.indexOf('## Bước 4:'));
const BAN_DO_CLI = 'node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ban-do';

// ---------- Tiêu chí 3: hai nhánh bản đồ, trình duyệt trước khi ghi, không commit ----------

test('lệnh thiết lập mô tả nhánh repo đã có bản đồ: đề xuất trỏ repo.systemMap, không ghi tệp', () => {
  assert.ok(mapSection.length > 0, 'phải có mục Bản đồ hệ thống');
  assert.ok(KNOWN_KEYS.includes('repo.systemMap'));
  assert.match(mapSection, /đã có bản đồ hoặc bộ tài liệu mô tả hệ thống/);
  assert.match(mapSection, /trỏ `repo\.systemMap` tới đó/);
  assert.match(mapSection, /Không dựng bản đồ mới, không ghi tệp nào/);
});

test('lệnh thiết lập mô tả nhánh repo chưa có bản đồ: dò repo, soạn theo định dạng của gói, người dùng duyệt', () => {
  assert.match(mapSection, /Repo chưa có/);
  assert.match(mapSection, /để gói lập bản đồ/);
  assert.match(mapSection, /dò repo/);
  assert.match(mapSection, /soạn nội dung bản đồ theo định dạng của gói/);
  // Định dạng nêu đủ các nhãn mà công cụ đọc bản đồ của gói nhận.
  for (const label of ['**Commit:**', '**Mô tả:**', '**Đường dẫn:**', '**Tệp chính:**', '**Quy ước:**', '**Lệnh test:**']) {
    assert.ok(mapSection.includes(label), `định dạng bản đồ thiếu ${label}`);
  }
  assert.match(mapSection, /## <Tên vùng>/);
  assert.ok(mapSection.includes(DEFAULT_MAP_FILE), 'nêu tên tệp mặc định');
  assert.equal(DEFAULT_MAP_FILE, 'docs/ban-do-he-thong.md');
});

test('bản đồ được TRÌNH cho người dùng duyệt trước khi ghi tệp bản đồ; bước ghi đứng sau bước duyệt', () => {
  assert.match(mapSection, /TRÌNH nội dung đó \(hiển thị toàn bộ\) cho người dùng duyệt ở bước 4, TRƯỚC khi ghi/);
  const s4 = step(4);
  const s5 = step(5);
  assert.match(s4, /toàn bộ nội dung bản đồ đã soạn/);
  assert.match(s4, /chỉ được ghi sau khi duyệt/);
  const approve = s4.search(/chờ người dùng duyệt/);
  assert.ok(approve !== -1);
  assert.match(s4.slice(approve - 400, approve + 40), /bản đồ vào/, 'câu duyệt nhắc cả tệp bản đồ');
  // Thứ tự trong toàn lệnh: soạn và trình (bước 3, 4) → duyệt → ghi tệp bản đồ (bước 5).
  const trinh = body.indexOf('TRÌNH nội dung đó');
  const duyet = body.indexOf('chờ người dùng duyệt');
  const ghiBanDo = body.indexOf('ghi đúng nội dung đã duyệt vào tệp bản đồ');
  assert.ok(trinh !== -1 && duyet !== -1 && ghiBanDo !== -1);
  assert.ok(trinh < duyet && duyet < ghiBanDo, 'trình → duyệt → ghi tệp bản đồ');
  assert.ok(s5.includes('ghi đúng nội dung đã duyệt vào tệp bản đồ'), 'ghi tệp bản đồ nằm ở bước ghi sau duyệt');
  assert.equal(s4.includes('ghi đúng nội dung đã duyệt'), false);
});

test('sau khi ghi bản đồ lệnh kiểm bằng công cụ đọc bản đồ, thoát 0; không qua thì không trỏ cấu hình tới tệp đó', () => {
  const s5 = step(5);
  // Kiểm trên đúng tệp người dùng đã duyệt (tên có thể đổi), không ghi cứng tên mặc định trong lệnh; tên mặc định chỉ nêu bằng lời.
  assert.ok(s5.includes(`${BAN_DO_CLI} <tên tệp bản đồ đã duyệt>`), 'phải chạy tf-lo ban-do trên tệp vừa ghi');
  assert.equal(s5.includes(`${BAN_DO_CLI} ${DEFAULT_MAP_FILE}`), false, 'lệnh kiểm không ghi cứng tên tệp mặc định');
  assert.ok(s5.includes(DEFAULT_MAP_FILE), 'tên mặc định vẫn được nêu bằng lời');
  assert.match(s5, /phải thoát 0/);
  assert.match(s5, /chưa ghi cấu hình trỏ tới tệp này/);
  assert.ok(s5.indexOf(BAN_DO_CLI) < s5.indexOf('tf-config.mjs" write'), 'kiểm bản đồ trước khi ghi cấu hình');
  assert.match(s5, /không ghi đè/);
  const lo = fs.readFileSync(path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs'), 'utf8');
  assert.match(lo, /'ban-do': \{/, 'lệnh con ban-do phải có thật trong tf-lo');
});

test('lệnh thiết lập khẳng định không commit tệp bản đồ lẫn tệp cấu hình và luật ghi nêu đúng hai tệp sau khi duyệt', () => {
  const rules = body.slice(body.indexOf('Luật chung'), body.indexOf('## Bước 1'));
  assert.match(rules, /tối đa hai tệp, cả hai chỉ sau khi người dùng duyệt/);
  assert.ok(rules.includes('.claude/ticket-flow.json'));
  assert.ok(rules.includes(DEFAULT_MAP_FILE));
  assert.match(rules, /không commit \(kể cả tệp bản đồ/);
  assert.match(rules, /không push/);
  assert.equal(/đúng một tệp/.test(body), false, 'luật cũ "đúng một tệp" phải bỏ');
  assert.match(step(5), /gói không commit tệp bản đồ lẫn tệp cấu hình/);
  assert.match(mapSection, /Người dùng không muốn thì giữ `repo\.systemMap` là `null`/);
  // Không có lệnh git ghi nào trong bước ghi.
  assert.equal(/git (commit|push|add)\b/.test(body), false);
});

test('lệnh thiết lập hỏi thời điểm sửa tài liệu ghép theo bằng chứng dò, hai giá trị hợp lệ', () => {
  const s3 = step(3);
  assert.ok(KNOWN_KEYS.includes('repo.docUpdateTiming'));
  assert.match(s3, /`repo\.docUpdateTiming`[^\n]*`cung-commit` hoặc `cuoi-lo`/);
  assert.match(s3, /buộc sửa tài liệu trong cùng commit thì đề xuất `cung-commit`/);
  assert.match(s3, /không buộc thì đề xuất `cuoi-lo`/);
  assert.match(step(2), /`cung-commit` khi hook commit có kiểm tài liệu ghép/);
});

// ---------- Tiêu chí 4: hạ mức suy luận, hai trường số mới ----------

test('lệnh thiết lập hỏi hạ mức suy luận của chặng thực hiện khi cấu hình cũ cao hơn mặc định mới', () => {
  const s3 = step(3);
  assert.match(s3, /`downgrades`/);
  assert.match(s3, /`stages\.implementer\.effort`/);
  assert.match(s3, /cao hơn mặc định mới/);
  assert.match(s3, /HỎI có hạ về mặc định không/);
  assert.match(s3, /--set stages\.implementer\.effort=<default>/);
  assert.match(s3, /từ chối thì giữ nguyên giá trị cũ, không tự đổi/);
  // Mặc định mới nêu trong lệnh khớp cấu hình của gói.
  assert.equal(DEFAULTS.stages.implementer.effort, 'medium');
  assert.match(s3, new RegExp(`mặc định mới là \`${DEFAULTS.stages.implementer.effort}\``));
  assert.match(step(2), /`downgrades`/);
  assert.match(step(4), /`downgrades` có mục mà người dùng chưa trả lời: hỏi lại ở bước 3/);
});

test('lệnh thiết lập trình hai trường số mới cùng bản cấu hình, nêu mặc định lấy từ cấu hình', () => {
  const s3 = step(3);
  const s4 = step(4);
  for (const key of ['ticketTargetSeconds', 'silenceThresholdSeconds']) {
    assert.ok(KNOWN_KEYS.includes(key), `${key} phải là khoá cấu hình`);
    assert.match(s3, new RegExp(`\`${key}\`, mặc định ${DEFAULTS[key]}`), `bước 3 phải hỏi ${key} và nêu mặc định ${DEFAULTS[key]}`);
    assert.ok(s4.includes(`\`${key}\``), `bước 4 phải trình ${key} để duyệt`);
  }
  assert.match(s4, /hai trường số mới/);
  assert.match(s4, /để người dùng duyệt từng giá trị/);
  // Bước liệt kê phần giữ nguyên nhắc đủ bốn trường mới.
  const gop = s3.slice(s3.indexOf('Một câu gộp cho phần còn lại'));
  for (const key of ['repo.docUpdateTiming', 'repo.systemMap', 'ticketTargetSeconds', 'silenceThresholdSeconds']) {
    assert.ok(gop.includes(`\`${key}\``), `câu gộp phải nhắc ${key}`);
  }
});

test('hai trường số mới đi được qua --set của tf-config propose và nằm trong bản đề xuất', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-so-moi-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const run = (...args) => JSON.parse(spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-config.mjs'), 'propose', '--repo', root, '--set', 'targetBranch=main', ...args], { encoding: 'utf8' }).stdout);
  const mac = run();
  assert.equal(mac.config.ticketTargetSeconds, DEFAULTS.ticketTargetSeconds);
  assert.equal(mac.config.silenceThresholdSeconds, DEFAULTS.silenceThresholdSeconds);
  const doi = run('--set', 'ticketTargetSeconds=300', '--set', 'silenceThresholdSeconds=900');
  assert.deepEqual([doi.config.ticketTargetSeconds, doi.config.silenceThresholdSeconds], [300, 900]);
  assert.equal(run('--set', 'ticketTargetSeconds=0').errors[0].field, 'ticketTargetSeconds');
});

// ---------- Logic hạ mức suy luận (để lệnh không phải tự so sánh) ----------

test('effortDowngrades: chỉ báo khi mức cũ của chặng thực hiện cao hơn mặc định mới', () => {
  const field = 'stages.implementer.effort';
  const mac = DEFAULTS.stages.implementer.effort;
  const cao = EFFORTS.filter((e) => EFFORTS.indexOf(e) > EFFORTS.indexOf(mac));
  assert.ok(cao.length > 0);
  for (const effort of cao) {
    assert.deepEqual(effortDowngrades({ stages: { implementer: { effort } } }), [{ field, current: effort, default: mac }]);
  }
  for (const effort of EFFORTS.filter((e) => EFFORTS.indexOf(e) <= EFFORTS.indexOf(mac))) {
    assert.deepEqual(effortDowngrades({ stages: { implementer: { effort } } }), [], `${effort} không cao hơn mặc định`);
  }
  assert.deepEqual(effortDowngrades(null), [], 'chưa có cấu hình cũ');
  assert.deepEqual(effortDowngrades({ stages: { implementer: {} } }), [], 'cũ không ghi mức');
  assert.deepEqual(effortDowngrades({ stages: { implementer: { effort: 'khong-co' } } }), [], 'mức không hợp lệ do validate bắt');
  assert.deepEqual(effortDowngrades({ stages: { reviewer: { effort: 'max' } } }), [], 'chỉ xét chặng thực hiện');
});

test('buildProposal: có downgrades khi cũ cao hơn; người dùng chốt qua --set (hạ hoặc giữ) thì hết hỏi; cũ vẫn được giữ nếu chưa đổi', () => {
  const existing = { targetBranch: 'main', stages: { implementer: { model: 'claude-sonnet-5-5', effort: 'xhigh' } } };
  const hoi = buildProposal({ existing, detected: {} });
  assert.deepEqual(hoi.downgrades.map((d) => [d.current, d.default]), [['xhigh', 'medium']]);
  assert.equal(hoi.config.stages.implementer.effort, 'xhigh', 'chưa chốt thì giữ cũ, không tự hạ');

  const ha = buildProposal({ existing, detected: {}, overrides: { 'stages.implementer.effort': 'medium' } });
  assert.deepEqual(ha.downgrades, []);
  assert.equal(ha.config.stages.implementer.effort, 'medium');
  const giu = buildProposal({ existing, detected: {}, overrides: { 'stages.implementer.effort': 'xhigh' } });
  assert.deepEqual(giu.downgrades, []);
  assert.equal(giu.config.stages.implementer.effort, 'xhigh');
  assert.deepEqual(buildProposal({ existing: null, detected: {} }).downgrades, []);
});

test('tf-config propose in downgrades cho cấu hình cũ có mức cao, và không in khi đã --set', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-ha-muc-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, '.claude'));
  fs.writeFileSync(path.join(root, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', stages: { implementer: { model: 'claude-sonnet-5-5', effort: 'high' } } }));
  const run = (...args) => JSON.parse(spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-config.mjs'), 'propose', '--repo', root, ...args], { encoding: 'utf8' }).stdout);
  assert.deepEqual(run().downgrades, [{ field: 'stages.implementer.effort', current: 'high', default: 'medium' }]);
  const ha = run('--set', 'stages.implementer.effort=medium');
  assert.deepEqual(ha.downgrades, []);
  assert.equal(ha.config.stages.implementer.effort, 'medium');
});
