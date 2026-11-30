// Kiểm tài liệu bộ quy tắc giao diện: có trong gói, đủ GD-1..GD-5, nội dung chính, câu phạm vi và
// câu repo đích thắng; và quy tắc kiểm của bộ kiểm đỏ đúng chỗ khi bản mẫu thiếu một phần.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGE_ROOT, checkPackage, createContext, formatProblems } from '../lib/check/index.mjs';
import { checkFixture } from '../lib/check/fixture.mjs';
import { CODES, PARTS, RULES_DOC, findRulesDocProblems, parseRules } from '../lib/check/rules/quy-tac-giao-dien.mjs';
import { findForbidden } from '../lib/check/rules/noi-dung-cam.mjs';

const RULE_ID = 'quy-tac-giao-dien';
const ctx = createContext(PACKAGE_ROOT);
const DOC = ctx.files.includes(RULES_DOC) ? ctx.read(RULES_DOC) : '';

/** Chạy bộ kiểm trên gói mẫu chỉ chứa `text` ở đường dẫn tài liệu quy tắc; trả vấn đề của quy tắc này. */
async function problemsFor(text) {
  const problems = await checkFixture({ [RULES_DOC]: text });
  return problems.filter((p) => p.rule === RULE_ID);
}

/** Đổi nội dung một phần (### <part>) của một quy tắc (## <code>); báo lỗi nếu phép đổi không làm gì. */
function editPart(text, code, part, fn) {
  const rules = parseRules(text);
  const original = rules.get(code).parts[part];
  assert.ok(original !== undefined, `không có ${code} / ${part}`);
  const edited = fn(original);
  assert.notEqual(edited, original, `phép đổi không làm gì ở ${code} / ${part}`);
  assert.ok(text.includes(original.trimEnd()), 'không định vị được phần cần đổi');
  return text.replace(original.trimEnd(), edited.trimEnd());
}

/** Đổi văn bản toàn tài liệu; báo lỗi nếu phép đổi không làm gì. */
function editAll(text, from, to) {
  assert.ok(text.includes(from), `không có "${from}" để đổi`);
  return text.split(from).join(to);
}

/** Bỏ nguyên một quy tắc (từ `## <code>` tới tiêu đề `## ` kế tiếp). */
function removeRule(text, code) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${code}`));
  assert.ok(start !== -1, `không có ${code}`);
  const end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  return [...lines.slice(0, start), ...(end === -1 ? [] : lines.slice(end))].join('\n');
}

/** Bỏ dòng tiêu đề `### <part>` của một quy tắc. */
function removePartHeading(text, code, part) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${code}`));
  const idx = lines.findIndex((l, i) => i > start && l.trim() === `### ${part}`);
  assert.ok(start !== -1 && idx !== -1, `không có ${code} / ${part}`);
  lines.splice(idx, 1);
  return lines.join('\n');
}

const hasProblem = (problems, re) => {
  assert.ok(problems.some((p) => p.file === RULES_DOC && re.test(p.message)), `mong vấn đề khớp ${re}; nhận: ${JSON.stringify(problems.map((p) => p.message))}`);
};

// ---------- Tiêu chí 1: tài liệu tồn tại, đủ năm mã, mỗi mã đủ bốn phần ----------

test('gói có tài liệu quy tắc giao diện và nó qua quy tắc kiểm', async () => {
  assert.ok(ctx.files.includes(RULES_DOC), `thiếu ${RULES_DOC}`);
  assert.ok(DOC.trim().length > 0);
  const problems = (await checkPackage(PACKAGE_ROOT)).filter((p) => p.rule === RULE_ID);
  assert.deepEqual(problems, [], formatProblems(problems));
});

test('tài liệu có đủ GD-1 đến GD-5, mỗi mã có phần "Phải", "Không được", ví dụ đúng và ví dụ sai không trống', () => {
  assert.deepEqual(CODES, ['GD-1', 'GD-2', 'GD-3', 'GD-4', 'GD-5']);
  const rules = parseRules(DOC);
  assert.deepEqual([...rules.keys()], CODES);
  for (const code of CODES) {
    for (const part of PARTS) {
      assert.ok(rules.get(code).parts[part]?.trim(), `${code} thiếu nội dung phần "${part}"`);
    }
  }
});

test('thiếu một mã thì đỏ và nêu đúng mã thiếu', async () => {
  for (const code of CODES) {
    const problems = await problemsFor(removeRule(DOC, code));
    hasProblem(problems, new RegExp(`thiếu quy tắc ${code}`));
    assert.equal(problems.filter((p) => /thiếu quy tắc/.test(p.message)).length, 1, `${code}: chỉ nêu đúng mã thiếu`);
  }
});

test('thiếu hoặc để trống một phần của một mã thì đỏ và nêu đúng mã, đúng phần', async () => {
  for (const code of CODES) {
    for (const part of PARTS) {
      const noHeading = await problemsFor(removePartHeading(DOC, code, part));
      hasProblem(noHeading, new RegExp(`${code} thiếu phần "${part}"`));
      const emptied = await problemsFor(editPart(DOC, code, part, () => '\n'));
      hasProblem(emptied, new RegExp(`${code} có phần "${part}" nhưng để trống`));
    }
  }
});

// ---------- Tiêu chí 2: GD-1 ----------

test('GD-1 nêu tổng 12 cột, tối đa 6 trường, ba khoảng bề rộng và cách nới khi hàng thiếu', () => {
  const must = parseRules(DOC).get('GD-1').parts['Phải'];
  for (const re of [/12 cột/, /tối đa 6 trường/, /2 đến 3/, /3 đến 4/, /4 đến 6/, /thiếu cột/, /nới/, /chữ dài/, /vượt/]) {
    assert.match(must, re);
  }
});

test('GD-1 thiếu một ý thì đỏ và nêu đúng ý thiếu', async () => {
  const cases = [
    [(s) => editAll(s, '12 cột', '12 phần'), /GD-1 thiếu tổng mỗi hàng 12 cột/],
    [(s) => editAll(s, 'tối đa 6 trường', 'nhiều trường'), /GD-1 thiếu tối đa 6 trường/],
    [(s) => editAll(s, '2 đến 3', '2 hoặc 3'), /GD-1 thiếu khoảng bề rộng trường ngắn/],
    [(s) => editAll(s, '3 đến 4', '3 hoặc 4'), /GD-1 thiếu khoảng bề rộng trường tên/],
    [(s) => editAll(s, '4 đến 6', '4 hoặc 6'), /GD-1 thiếu khoảng bề rộng ghi chú/],
    [(s) => editAll(s, 'ưu tiên nới trường chữ dài', 'nới đều'), /GD-1 thiếu cách nới khi hàng thiếu/],
    [(s) => editAll(s, 'Được nới vượt khoảng thường dùng', 'Giữ trong khoảng thường dùng'), /GD-1 thiếu cách nới khi hàng thiếu/],
  ];
  for (const [mutate, re] of cases) {
    const text = editPart(DOC, 'GD-1', 'Phải', (s) => mutate(s));
    hasProblem(await problemsFor(text), re);
  }
});

// ---------- Tiêu chí 3: GD-3 sáu điểm, GD-5 hai trường hợp ----------

test('GD-3 nêu đủ sáu điểm của mẫu hộp thoại', () => {
  const must = parseRules(DOC).get('GD-3').parts['Phải'];
  const points = must.split('\n').filter((l) => /^\d+\. /.test(l));
  assert.equal(points.length, 6, 'phần "Phải" của GD-3 có đúng sáu điểm đánh số');
  const [url, ready, layout, size, closing, focus] = points;
  assert.match(url, /địa chỉ/);
  assert.match(ready, /dựng sẵn[\s\S]*hiện ngay/i);
  assert.match(layout, /tiêu đề[\s\S]*nút đóng[\s\S]*thân cuộn[\s\S]*góc phải dưới/i);
  assert.match(size, /bề rộng cố định[\s\S]*85%/);
  assert.match(closing, /Esc[\s\S]*nút đóng[\s\S]*Hủy[\s\S]*nền[\s\S]*không đóng/);
  assert.match(focus, /trường đầu tiên/);
});

test('GD-3 thiếu một điểm thì đỏ và nêu đúng điểm thiếu', async () => {
  const cases = [
    [(s) => editAll(s, 'địa chỉ', 'đường dẫn'), /mở theo địa chỉ trang/],
    [(s) => editAll(s, 'hiện ngay', 'hiện lên'), /form dựng sẵn nên hiện ngay/],
    [(s) => editAll(s, 'thân cuộn', 'thân trượt'), /thân cuộn, Hủy và Lưu dính góc phải dưới/],
    [(s) => editAll(s, 'góc phải dưới', 'cuối form'), /thân cuộn, Hủy và Lưu dính góc phải dưới/],
    [(s) => editAll(s, '85%', '90%'), /một bề rộng cố định, cao tối đa khoảng 85%/],
    [(s) => editAll(s, 'bề rộng cố định', 'bề rộng tuỳ ý'), /một bề rộng cố định/],
    [(s) => editAll(s, 'bấm vào nền thì không đóng', 'bấm vào nền thì đóng'), /Esc, nút đóng và Hủy đóng được, bấm nền không đóng/],
    [(s) => editAll(s, 'trường đầu tiên', 'một trường'), /con trỏ ở trường đầu tiên/],
  ];
  for (const [mutate, re] of cases) {
    const problems = await problemsFor(editPart(DOC, 'GD-3', 'Phải', (s) => mutate(s)));
    hasProblem(problems, /GD-3 thiếu điểm/);
    hasProblem(problems, re);
  }
});

test('GD-5 nêu cả hai trường hợp repo có và chưa có Astryx, và việc thêm Astryx cần người quyết', () => {
  const rule = parseRules(DOC).get('GD-5');
  assert.match(rule.parts['Phải'], /đã có Astryx[^\n]*bắt buộc[^\n]*token/);
  assert.match(rule.parts['Phải'], /chưa có Astryx[^\n]*GD-1 đến GD-4/);
  assert.match(rule.body, /cần người quyết/);
});

test('GD-5 thiếu một trường hợp thì đỏ và nêu đúng trường hợp thiếu', async () => {
  const noHas = await problemsFor(editPart(DOC, 'GD-5', 'Phải', (s) => editAll(s, 'đã có Astryx', 'dùng Astryx')));
  hasProblem(noHas, /GD-5 thiếu trường hợp repo đã có Astryx/);
  const noMissing = await problemsFor(editPart(DOC, 'GD-5', 'Phải', (s) => editAll(s, 'chưa có Astryx', 'không dùng Astryx')));
  hasProblem(noMissing, /GD-5 thiếu trường hợp repo chưa có Astryx/);
  const noDecision = await problemsFor(editAll(DOC, 'cần người quyết', 'tự quyết'));
  hasProblem(noDecision, /GD-5 thiếu ý thêm Astryx là việc cần người quyết/);
});

// ---------- Tiêu chí 4: phạm vi máy tính, khi nào áp, repo đích thắng ----------

test('tài liệu có câu phạm vi máy tính, câu khi nào áp và câu repo đích thắng khi mâu thuẫn', () => {
  assert.match(DOC, /web trên màn hình máy tính, rộng từ 1280 trở lên/);
  assert.match(DOC, /Tablet và điện thoại chưa có quy tắc/);
  assert.match(DOC, /ticket đổi phần hiển thị cho người dùng cuối/);
  assert.match(DOC, /hướng dẫn của repo đích thắng bộ quy tắc này/);
  assert.match(DOC, /mâu thuẫn/);
});

test('thiếu câu phạm vi máy tính thì đỏ và nêu đúng câu thiếu', async () => {
  const noDesktop = await problemsFor(editAll(DOC, 'màn hình máy tính', 'màn hình'));
  hasProblem(noDesktop, /thiếu câu phạm vi máy tính/);
  const noWidth = await problemsFor(editAll(DOC, '1280', 'lớn'));
  hasProblem(noWidth, /thiếu câu phạm vi máy tính/);
  const noMobile = await problemsFor(editAll(DOC, 'chưa có quy tắc', 'chưa rõ'));
  hasProblem(noMobile, /thiếu câu nói tablet và điện thoại chưa có quy tắc/);
});

test('thiếu câu repo đích thắng hoặc câu khi nào áp thì đỏ và nêu đúng câu thiếu', async () => {
  const noWins = await problemsFor(editAll(DOC, 'hướng dẫn của repo đích thắng', 'hướng dẫn của repo đích đứng sau'));
  hasProblem(noWins, /thiếu câu repo đích thắng khi mâu thuẫn/);
  const noWhen = await problemsFor(editAll(DOC, 'đổi phần hiển thị', 'đổi mã'));
  hasProblem(noWhen, /thiếu câu khi nào áp/);
});

// ---------- Tiêu chí 5: bản mẫu thiếu thì đỏ, bản đủ thì xanh ----------

test('chạy bộ kiểm trên bản mẫu: bản đủ thì xanh, bản thiếu mã hoặc thiếu câu phạm vi thì đỏ, nêu đúng phần thiếu', async () => {
  assert.deepEqual(await problemsFor(DOC), []);
  assert.deepEqual(findRulesDocProblems(DOC), []);

  const noCode = await problemsFor(removeRule(DOC, 'GD-4'));
  assert.deepEqual(noCode.map((p) => p.message), ['thiếu quy tắc GD-4']);

  const noScope = await problemsFor(editAll(DOC, 'màn hình máy tính', 'màn hình'));
  assert.equal(noScope.length, 1);
  assert.match(noScope[0].message, /^thiếu câu phạm vi máy tính/);
});

test('tài liệu sơ sài không mã nào thì đỏ ở cả năm mã và ở các câu chung', async () => {
  const problems = await problemsFor('# Quy tắc\n\nChưa có gì.\n');
  for (const code of CODES) hasProblem(problems, new RegExp(`thiếu quy tắc ${code}`));
  hasProblem(problems, /thiếu câu phạm vi máy tính/);
  hasProblem(problems, /thiếu câu repo đích thắng/);
});

test('gói không có tài liệu quy tắc thì quy tắc kiểm không báo gì (sự tồn tại do test gói khẳng định)', async () => {
  const problems = (await checkFixture()).filter((p) => p.rule === RULE_ID);
  assert.deepEqual(problems, []);
});

// ---------- Tài liệu viết chung ----------

test('tài liệu quy tắc không chứa nội dung cấm (đường dẫn máy, tên dự án gốc, phần mềm bảng ticket)', () => {
  assert.deepEqual(findForbidden(DOC), []);
});
