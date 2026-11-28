// Ba skill chép từ mattpocock/skills (grilling, to-spec, to-tickets) và quy tắc
// skill chép từ ngoài phải còn LICENSE + dòng ghi nguồn kèm commit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { checkFixture } from '../lib/check/fixture.mjs';
import { ATTRIBUTION } from '../lib/check/rules/skill-chep-ngoai.mjs';
import { findForbidden } from '../lib/check/rules/noi-dung-cam.mjs';
import { extractInternalLinks, check as checkLinks } from '../lib/check/rules/lien-ket-noi-bo.mjs';

const ctx = createContext(PACKAGE_ROOT);
const SKILLS = ['grilling', 'to-spec', 'to-tickets'];
const WITH_TRACKER = ['to-spec', 'to-tickets'];
const TRACKER_FILES = ['issue-tracker-local.md', 'triage-labels.md'];
const COMMIT = '5beb35b';

/** Phần thân của mục `## ticket-flow` (mục cuối tệp). */
function ticketFlowSection(text) {
  const i = text.search(/^## ticket-flow\s*$/m);
  assert.ok(i !== -1, 'thiếu mục "## ticket-flow"');
  const rest = text.slice(i);
  assert.ok(!/^## /m.test(rest.split('\n').slice(1).join('\n')), 'mục "## ticket-flow" phải là mục cuối tệp');
  return rest;
}

const skillText = (name) => ctx.read(`skills/${name}/SKILL.md`);

// Tiêu chí 1: ba skill tồn tại, đủ phần đầu tệp, có LICENSE và dòng ghi nguồn kèm commit.
test('ba skill grilling, to-spec, to-tickets tồn tại với phần đầu tệp của bản gốc', () => {
  for (const name of SKILLS) {
    assert.ok(ctx.files.includes(`skills/${name}/SKILL.md`), `thiếu skills/${name}/SKILL.md`);
    const fm = parseFrontmatter(skillText(name));
    assert.ok(fm.ok, `${name}: ${fm.error}`);
    assert.equal(fm.data.name, name);
    assert.ok(fm.data.description?.trim(), `${name} thiếu description`);
  }
  assert.equal(parseFrontmatter(skillText('to-spec')).data['disable-model-invocation'], 'true');
  assert.equal(parseFrontmatter(skillText('to-tickets')).data['disable-model-invocation'], 'true');
  assert.equal(parseFrontmatter(skillText('grilling')).data['disable-model-invocation'], undefined);
});

test('mỗi skill có LICENSE MIT của kho gốc và dòng ghi nguồn kèm commit trong mục ticket-flow', () => {
  for (const name of SKILLS) {
    const license = ctx.read(`skills/${name}/LICENSE`);
    assert.match(license, /^MIT License/);
    assert.match(license, /Copyright \(c\) 2026 Matt Pocock/);
    const section = ticketFlowSection(skillText(name));
    const line = section.split('\n').find((l) => ATTRIBUTION.test(l));
    assert.ok(line, `${name}: mục ticket-flow thiếu dòng ghi nguồn kèm commit`);
    assert.match(line, /mattpocock\/skills/);
    assert.match(line, new RegExp(`commit \`${COMMIT}\``));
    assert.match(line, /MIT/);
  }
});

// Tiêu chí 2: hai tệp tracker và nhãn đi kèm to-spec, to-tickets; liên kết không gãy.
test('to-spec và to-tickets có hai tệp tracker, nhãn đi kèm và SKILL.md liên kết tới cả hai', () => {
  for (const name of WITH_TRACKER) {
    const targets = extractInternalLinks(skillText(name)).map((l) => l.target);
    for (const f of TRACKER_FILES) {
      assert.ok(ctx.files.includes(`skills/${name}/${f}`), `thiếu skills/${name}/${f}`);
      assert.ok(targets.includes(f), `skills/${name}/SKILL.md không liên kết tới ${f}`);
    }
  }
});

test('hai bản tệp tracker, nhãn của to-spec và to-tickets giống hệt nhau, có ghi nguồn', () => {
  for (const f of TRACKER_FILES) {
    const a = ctx.read(`skills/to-spec/${f}`);
    assert.equal(a, ctx.read(`skills/to-tickets/${f}`), `${f} lệch giữa hai skill`);
    assert.ok(ticketFlowSection(a).split('\n').some((l) => ATTRIBUTION.test(l)), `${f} thiếu dòng ghi nguồn kèm commit`);
  }
});

test('nhãn chuẩn của gói: ready-for-human ánh xạ sang can-nguoi, đủ các trạng thái của gói', () => {
  const labels = ctx.read('skills/to-tickets/triage-labels.md');
  assert.match(labels, /^\| `ready-for-human`\s*\| `can-nguoi`\s*\|/m);
  for (const s of ['ready-for-agent', 'can-nguoi', 'dang-chay', 'dat', 'hong', 'bi-chan']) {
    assert.match(labels, new RegExp(`\\| \`${s}\`\\s*\\|`), `thiếu trạng thái ${s}`);
  }
});

test('mọi liên kết nội bộ trong skills/ trỏ tới tệp có thật', () => {
  const problems = checkLinks(ctx).filter((p) => p.file.startsWith('skills/'));
  assert.deepEqual(problems, []);
});

// Tiêu chí 3: không tên dự án gốc, không bắt chạy lệnh thiết lập của kho gốc.
test('không tệp nào trong skills/ chứa tên dự án gốc hay nội dung cấm', () => {
  for (const f of ctx.files.filter((x) => x.startsWith('skills/'))) {
    assert.deepEqual(findForbidden(ctx.read(f)), [], f);
  }
});

test('không skill nào bắt người dùng chạy lệnh thiết lập của kho gốc', () => {
  const setupCommand = /(^|[\s`(])\/setup-matt-pocock-skills\b/;
  for (const f of ctx.files.filter((x) => x.startsWith('skills/') && x.endsWith('.md'))) {
    assert.doesNotMatch(ctx.read(f), setupCommand, f);
  }
  for (const name of SKILLS) {
    const runs = [...skillText(name).matchAll(/tell the user to run `([^`]+)`/g)].map((m) => m[1]);
    assert.ok(runs.every((cmd) => cmd === '/ticket-flow:setup'), `${name} bảo chạy lệnh lạ: ${runs}`);
  }
});

// Mục thay đổi chung của gói ở cả ba skill.
test('mục ticket-flow của mỗi skill: đọc cấu hình, thiếu thì chạy setup, không tự commit, repo đích thắng', () => {
  for (const name of SKILLS) {
    const s = ticketFlowSection(skillText(name));
    assert.match(s, /`\.claude\/ticket-flow\.json`/, name);
    assert.match(s, /`\/ticket-flow:setup`/, name);
    for (const field of ['ngôn ngữ hội thoại', 'ngôn ngữ tài liệu', 'ngôn ngữ commit', 'thư mục làm việc', 'tệp thuật ngữ', 'thư mục ADR']) {
      assert.ok(s.includes(field), `${name}: mục ticket-flow không nhắc ${field}`);
    }
    assert.match(s, /Không tự commit, push hay deploy/, name);
    assert.match(s, /tệp hướng dẫn của repo đích.*luôn thắng nội dung skill/, name);
    assert.match(s, /Thay đổi so với bản gốc/, name);
  }
  for (const name of WITH_TRACKER) {
    const s = ticketFlowSection(skillText(name));
    assert.match(s, /Tracker là markdown cục bộ theo hai tệp đi kèm; không cần chạy skill thiết lập của kho gốc/, name);
    assert.match(s, /`\.scratch\/`/, name);
  }
});

test('grilling hỏi bằng ngôn ngữ hội thoại và diễn đạt để "đồng ý" là nhận đề xuất', () => {
  const s = ticketFlowSection(skillText('grilling'));
  assert.match(s, /Hỏi bằng ngôn ngữ hội thoại/);
  assert.match(s, /"đồng ý".*nhận đề xuất/);
});

// Tiêu chí 4: to-tickets có đủ bốn ràng buộc viết ticket.
test('to-tickets có đủ bốn ràng buộc viết ticket', () => {
  const s = ticketFlowSection(skillText('to-tickets'));
  const block = s.slice(s.indexOf('Ràng buộc viết ticket'));
  const items = block.split('\n').filter((l) => /^\d+\. /.test(l));
  assert.equal(items.length, 4, 'phải có đúng bốn ràng buộc đánh số');
  const [testable, human, offline, docs] = items;
  assert.match(testable, /chỉ đặt `ready-for-agent` khi ticket có ít nhất một tiêu chí .* kiểm được bằng lệnh test của repo/);
  assert.match(human, /quyết định của người.*`\*\*Status:\*\* can-nguoi`/);
  assert.match(human, /không bao giờ đặt `ready-for-agent`/);
  assert.match(offline, /không được cần mạng.*thời gian thực/);
  assert.match(docs, /cấu hình bật cờ ghép code với tài liệu, mỗi ticket có thêm một câu nhắc agent/);
  assert.match(docs, /với mỗi tệp code sửa, tìm tài liệu liên quan/);
});

test('to-tickets chỉ đặt ready-for-agent hoặc can-nguoi', () => {
  const s = ticketFlowSection(skillText('to-tickets'));
  assert.match(s, /Chỉ đặt hai trạng thái: `ready-for-agent` và `can-nguoi`/);
  assert.match(s, /`ready-for-human` là bí danh/);
});

// Tiêu chí 5: quy tắc đỏ khi xoá LICENSE hoặc dòng ghi nguồn (gói mẫu dựng từ skill thật).
/** Mọi tệp của một skill thật trong gói, làm dữ liệu cho gói mẫu. */
const realSkill = (name) =>
  Object.fromEntries(ctx.files.filter((f) => f.startsWith(`skills/${name}/`)).map((f) => [f, ctx.read(f)]));
const dropAttribution = (text) => text.split('\n').filter((l) => !ATTRIBUTION.test(l)).join('\n');
const ruleProblems = (problems) => problems.filter((p) => p.rule === 'skill-chep-ngoai');

test('gói mẫu chứa skill chép từ ngoài đủ LICENSE và ghi nguồn thì xanh', async () => {
  for (const name of SKILLS) assert.deepEqual(await checkFixture(realSkill(name)), [], name);
});

test('đỏ khi xoá LICENSE của một skill chép từ ngoài', async () => {
  for (const name of SKILLS) {
    const problems = ruleProblems(await checkFixture({ ...realSkill(name), [`skills/${name}/LICENSE`]: null }));
    assert.ok(problems.some((p) => p.file === `skills/${name}/LICENSE` && /thiếu tệp LICENSE/.test(p.message)), `${name}: ${JSON.stringify(problems)}`);
  }
});

test('đỏ khi xoá dòng ghi nguồn của một skill chép từ ngoài', async () => {
  for (const name of SKILLS) {
    const files = { ...realSkill(name), [`skills/${name}/SKILL.md`]: dropAttribution(skillText(name)) };
    const problems = ruleProblems(await checkFixture(files));
    assert.ok(problems.some((p) => p.file === `skills/${name}/SKILL.md` && /dòng ghi nguồn/.test(p.message)), `${name}: ${JSON.stringify(problems)}`);
  }
});

test('đỏ khi dòng ghi nguồn không có commit hoặc LICENSE rỗng', async () => {
  const skill = '---\nname: mau\ndescription: Mẫu\n---\nThân.\n\n## ticket-flow\n\n- Nguồn: kho ngoài, giấy phép MIT.\n';
  const noCommit = ruleProblems(await checkFixture({ 'skills/mau/SKILL.md': skill }));
  assert.ok(noCommit.some((p) => p.file === 'skills/mau/SKILL.md'), JSON.stringify(noCommit));
  assert.ok(noCommit.some((p) => p.file === 'skills/mau/LICENSE'), JSON.stringify(noCommit));

  const emptyLicense = ruleProblems(await checkFixture({
    'skills/mau/SKILL.md': skill.replace('giấy phép MIT', 'commit `abc1234`, giấy phép MIT'),
    'skills/mau/LICENSE': '\n',
  }));
  assert.deepEqual(emptyLicense.map((p) => p.file), ['skills/mau/LICENSE']);
  assert.match(emptyLicense[0].message, /rỗng/);
});

test('đỏ khi thiếu tệp tracker hoặc nhãn mà SKILL.md liên kết tới (liên kết gãy)', async () => {
  for (const name of WITH_TRACKER) {
    for (const f of TRACKER_FILES) {
      const problems = await checkFixture({ ...realSkill(name), [`skills/${name}/${f}`]: null });
      assert.ok(
        problems.some((p) => p.rule === 'lien-ket-noi-bo' && p.file === `skills/${name}/SKILL.md` && p.message.includes(f)),
        `${name}/${f}: ${JSON.stringify(problems)}`,
      );
    }
  }
});

test('skill của chính gói (không LICENSE, không ghi nguồn) không bị đòi LICENSE', async () => {
  const problems = await checkFixture({ 'skills/rieng/SKILL.md': '---\nname: rieng\ndescription: Riêng\n---\nThân.\n' });
  assert.deepEqual(problems, []);
});
