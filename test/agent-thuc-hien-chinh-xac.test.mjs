// Kiểm nội dung agents/implementer.md về các chỉ dẫn rút từ nhật ký các lô đã chạy: bảng tự soát theo tiêu chí,
// test khóa hiện trạng cho ticket chuyển đổi, luật test chứng minh hành vi (và ngoại lệ cho tiêu chí về văn bản),
// tài liệu ghép trước commit đầu, cách làm việc với hook và tệp, kéo nhánh lô trước commit cuối, một commit mỗi lượt.
// Mọi tiêu chí ở đây nói về chính văn bản của lời agent, nên dò văn bản là cách kiểm đúng (ngoại lệ của luật test).
// Mỗi điểm có hàm kiểm trả danh sách nhãn thiếu sót; test chạy hàm trên tệp thật (phải rỗng) và trên bản đã bị phá
// một ý (phải đỏ đúng chỗ), nên test đỏ khi lời agent thiếu ý.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';

const ctx = createContext(PACKAGE_ROOT);
const IMPL = 'agents/implementer.md';

const body = () => {
  assert.ok(ctx.files.includes(IMPL), `thiếu ${IMPL}`);
  const r = parseFrontmatter(ctx.read(IMPL));
  assert.ok(r.ok, `${IMPL}: ${r.error}`);
  return r.body;
};

/** Văn bản của mục `## <tên>` tới mục `## ` kế tiếp. */
function section(text, name) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${name}`));
  assert.ok(start !== -1, `không có mục "${name}"`);
  const end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Phá một ý: thay `from` bằng `to`; báo lỗi nếu không có gì để thay. */
function break_(text, from, to) {
  assert.ok(text.includes(from), `không có "${from}" để phá`);
  return text.split(from).join(to);
}

/** Nhãn của các điểm không khớp hết các mẫu, tìm trong mục "Cách làm" (cộng thêm các mục khác nếu điểm khai). */
const lacking = (text, points) =>
  points
    .filter((p) => {
      const scope = p.section ? section(text, p.section) : text;
      return !p.tests.every((re) => re.test(scope));
    })
    .map((p) => p.label);

/** Kiểm điểm thật (rỗng) rồi phá từng ý (phải báo đúng nhãn). */
function checkPoints(points, breaks) {
  assert.deepEqual(lacking(body(), points), []);
  const t = body();
  for (const [from, to, re] of breaks) {
    const problems = lacking(break_(t, from, to), points);
    assert.ok(problems.some((p) => re.test(p)), `phá "${from}": mong ${re}; nhận ${JSON.stringify(problems)}`);
  }
}

// ---------- Tiêu chí 1: bảng tự soát theo tiêu chí, test khóa hiện trạng cho ticket chuyển đổi ----------

const TABLE = [
  { label: 'bảng tự soát cho từng tiêu chí trước khi commit', section: 'Cách làm', tests: [/Lập bảng tự soát theo từng tiêu chí trước khi commit/] },
  { label: 'bảng nêu test chứng minh tiêu chí', tests: [/test chứng minh nó \(tệp và tên test\)/], section: 'Cách làm' },
  { label: 'bảng nêu đã thấy test đỏ khi chưa có thay đổi', tests: [/đã thấy đỏ khi chưa có thay đổi/], section: 'Cách làm' },
  { label: 'bảng đi vào báo cáo', tests: [/Bảng này đi nguyên vào báo cáo/], section: 'Cách làm' },
  { label: 'mục báo cáo nhắc bảng tự soát', tests: [/bảng tự soát ở bước 8/, /đã thấy đỏ khi chưa có thay đổi hay chưa/], section: 'Báo cáo' },
];
const CONVERSION = [
  { label: 'ticket chuyển đổi viết test khóa hành vi hiện tại', section: 'Cách làm', tests: [/Ticket chuyển đổi/, /viết test khóa hành vi hiện tại/] },
  { label: 'test khóa viết và chạy xanh trước khi sửa code', section: 'Cách làm', tests: [/trước khi sửa code/, /xanh trên code chưa sửa, rồi mới chuyển đổi/] },
  { label: 'test khóa còn xanh sau khi sửa', section: 'Cách làm', tests: [/test khóa phải còn xanh sau khi sửa/] },
  { label: 'báo cáo nêu test khóa hiện trạng', section: 'Báo cáo', tests: [/test khóa hiện trạng nào đã viết trước khi sửa/] },
];

test('lời agent yêu cầu bảng tự soát theo từng tiêu chí (test chứng minh, đã thấy đỏ) và đưa vào báo cáo', () => {
  checkPoints(TABLE, [
    ['Lập bảng tự soát theo từng tiêu chí trước khi commit', 'Soát qua loa', /bảng tự soát cho từng tiêu chí/],
    ['test chứng minh nó (tệp và tên test)', 'ghi chú', /test chứng minh tiêu chí/],
    ['đã thấy đỏ khi chưa có thay đổi', 'ghi chú', /thấy test đỏ/],
    ['Bảng này đi nguyên vào báo cáo', 'Bảng này giữ riêng', /đi vào báo cáo/],
    ['bảng tự soát ở bước 8', 'bảng nào đó', /mục báo cáo/],
  ]);
});

test('lời agent yêu cầu ticket chuyển đổi viết test khóa hiện trạng trước khi sửa code', () => {
  checkPoints(CONVERSION, [
    ['Ticket chuyển đổi', 'Ticket thường', /ticket chuyển đổi/],
    ['viết test khóa hành vi hiện tại', 'viết test mới', /test khóa hành vi hiện tại/],
    ['xanh trên code chưa sửa, rồi mới chuyển đổi', 'xanh sau cùng', /trước khi sửa code/],
    ['test khóa phải còn xanh sau khi sửa', 'test khóa bỏ được', /còn xanh sau/],
    ['test khóa hiện trạng nào đã viết trước khi sửa', 'ghi chú khác', /báo cáo nêu test khóa/],
  ]);
});

// ---------- Tiêu chí 2: luật test chứng minh hành vi và ngoại lệ ----------

const BEHAVIOR_RULE = [
  { label: 'test hành vi phải gọi code thật', tests: [/test của tiêu chí về hành vi phải gọi code thật/] },
  { label: 'test hành vi kiểm đầu ra hoặc tác dụng', tests: [/kiểm đầu ra hoặc tác dụng của nó/] },
  { label: 'test chỉ dò chuỗi mã nguồn không chứng minh hành vi', tests: [/Test chỉ dò chuỗi trong mã nguồn không chứng minh hành vi/] },
  { label: 'ngoại lệ: dò văn bản cho tiêu chí về văn bản', tests: [/Ngoại lệ: test dò văn bản chỉ dùng cho tiêu chí nói về chính văn bản/] },
  { label: 'thấy test đỏ khi chưa có thay đổi', tests: [/chạy test của nó khi chưa có thay đổi tương ứng và thấy nó đỏ đúng lý do/] },
].map((p) => ({ ...p, section: 'Cách làm' }));

test('lời agent nêu luật test chứng minh hành vi (gọi code thật, kiểm đầu ra) và ngoại lệ cho tiêu chí về văn bản', () => {
  checkPoints(BEHAVIOR_RULE, [
    ['phải gọi code thật', 'chỉ cần tồn tại', /gọi code thật/],
    ['kiểm đầu ra hoặc tác dụng của nó', 'kiểm có chạy là đủ', /đầu ra/],
    ['Test chỉ dò chuỗi trong mã nguồn không chứng minh hành vi', 'Test dò chuỗi đủ chứng minh hành vi', /dò chuỗi/],
    ['Ngoại lệ: test dò văn bản chỉ dùng cho tiêu chí nói về chính văn bản', 'Test dò văn bản dùng cho mọi tiêu chí', /ngoại lệ/],
    ['thấy nó đỏ đúng lý do', 'thấy nó xanh', /thấy test đỏ/],
  ]);
});

// ---------- Tiêu chí 3: tài liệu ghép, hook, đọc trước khi sửa, mẫu trong nháy, trả lại tệp ----------

const WORK_HABITS = [
  { label: 'tìm tài liệu ghép trước lần commit đầu', tests: [/Tìm tài liệu ghép trước lần commit đầu/, /trước lần commit đầu của lượt/] },
  { label: 'tài liệu ghép không dồn tới commit cuối', tests: [/không để dồn tới lần commit cuối/] },
  { label: 'tài liệu sửa ở cuối lô thì làm đúng lời giao việc', tests: [/tài liệu được sửa ở cuối lô thì bỏ qua bước này, làm đúng lời giao việc/] },
  { label: 'không chạy tay lệnh mà hook commit chạy', tests: [/không chạy tay các lệnh mà hook commit sẽ chạy/] },
  { label: 'đọc tệp bằng công cụ đọc trước khi sửa', tests: [/Đọc tệp bằng công cụ đọc trước khi sửa nó/] },
  { label: 'đặt mẫu tìm tệp trong dấu nháy', tests: [/đặt mẫu trong dấu nháy/, /find \. -name "\*\.mjs"/] },
  { label: 'trả lại tệp do hook sinh ra hay đổi ngoài ý muốn', tests: [/tệp do hook sinh ra/, /mọi tệp bạn đổi ngoài ý muốn đều phải được trả về như cũ/] },
  { label: 'chỉ commit tệp thuộc ticket', tests: [/Chỉ commit tệp thuộc ticket/] },
  { label: 'soát bằng git status trước khi commit', tests: [/`git status`/] },
].map((p) => ({ ...p, section: 'Cách làm' }));

test('lời agent yêu cầu tìm tài liệu ghép trước commit đầu, không chạy tay lệnh của hook, đọc trước khi sửa, mẫu trong nháy, trả lại tệp do hook sinh ra', () => {
  checkPoints(WORK_HABITS, [
    ['Tìm tài liệu ghép trước lần commit đầu', 'Tìm tài liệu ghép khi nhớ ra', /tài liệu ghép trước lần commit đầu/],
    ['trước lần commit đầu của lượt', 'lúc nào cũng được', /tài liệu ghép trước lần commit đầu/],
    ['không để dồn tới lần commit cuối', 'dồn tới lần commit cuối cũng được', /không dồn/],
    ['bỏ qua bước này, làm đúng lời giao việc', 'vẫn làm như thường', /cuối lô/],
    ['không chạy tay các lệnh mà hook commit sẽ chạy', 'chạy tay các lệnh trước cho chắc', /không chạy tay/],
    ['Đọc tệp bằng công cụ đọc trước khi sửa nó', 'Sửa tệp ngay', /đọc tệp bằng công cụ đọc/],
    ['đặt mẫu trong dấu nháy', 'để mẫu trần', /mẫu tìm tệp trong dấu nháy/],
    ['tệp do hook sinh ra', 'tệp nào đó', /trả lại tệp/],
    ['mọi tệp bạn đổi ngoài ý muốn đều phải được trả về như cũ', 'tệp đổi ngoài ý muốn cứ để', /trả lại tệp/],
    ['Chỉ commit tệp thuộc ticket', 'Commit mọi tệp đang đổi', /chỉ commit tệp/],
    ['`git status`', 'cách nào đó', /git status/],
  ]);
});

test('ràng buộc cũ về chạy test gọn và hook vẫn nguyên khi thêm chỉ dẫn mới', () => {
  const t = body();
  assert.match(t, /Không chạy cả bộ test của repo và không chạy riêng các lệnh mà hook commit chạy/);
  assert.match(t, /Hook chặn thì sửa nguyên nhân rồi commit lại/);
  assert.doesNotMatch(t, /trước mỗi lần commit|ngay sau thay đổi đầu tiên|đủ bộ test/);
});

// ---------- Tiêu chí 4: kéo nhánh lô trước commit cuối, tự giải xung đột, một commit mỗi lượt ----------

const MERGE = [
  { label: 'kéo nhánh lô vào nhánh ticket ngay trước lần commit cuối', section: 'Cách làm', tests: [/Ngay trước lần commit cuối của lượt, kéo nhánh lô mới nhất vào nhánh ticket/] },
  { label: 'tự giải xung đột', section: 'Cách làm', tests: [/tự giải xung đột/, /có xung đột thì tự giải/] },
  { label: 'giữ thay đổi của ticket khác khi giải xung đột', section: 'Cách làm', tests: [/giữ thay đổi của ticket khác đã vào lô/] },
  { label: 'chạy lại test liên quan sau khi gộp', section: 'Cách làm', tests: [/chạy lại các test liên quan tới phần vừa gộp/] },
  { label: 'chỉ gộp nhánh lô vào nhánh ticket, không đổi nhánh lô, không đẩy', section: 'Cách làm', tests: [/Chỉ đọc nhánh lô, không đổi nó/, /Không đẩy lên đâu cả và không rebase/] },
  { label: 'ràng buộc cứng cho phép gộp nhánh lô vào nhánh ticket trước commit cuối', section: 'Ràng buộc cứng', tests: [/gộp nhánh lô VÀO nhánh ticket/, /ngay trước lần commit cuối của mỗi lượt/] },
  { label: 'một commit cho mỗi lượt', section: 'Cách làm', tests: [/Commit trên nhánh ticket đúng một lần cho mỗi lượt làm/] },
  { label: 'lượt sửa lại cũng một commit mới', section: 'Cách làm', tests: [/tạo commit MỚI/, /đúng một commit cho lượt sửa đó/] },
  { label: 'lượt sửa lại cũng kéo nhánh lô trước commit', section: 'Cách làm', tests: [/lượt sửa lại cũng kéo nhánh lô mới nhất vào trước commit/] },
];

test('lời agent yêu cầu kéo nhánh lô vào nhánh ticket trước lần commit cuối, tự giải xung đột, một commit cho mỗi lượt kể cả lượt sửa lại', () => {
  checkPoints(MERGE, [
    ['Ngay trước lần commit cuối của lượt, kéo nhánh lô mới nhất vào nhánh ticket', 'Khi rảnh, xem nhánh lô', /kéo nhánh lô/],
    ['tự giải xung đột', 'báo người điều phối giải xung đột', /tự giải xung đột/],
    ['giữ thay đổi của ticket khác đã vào lô', 'xóa chúng nếu cần', /ticket khác/],
    ['chạy lại các test liên quan tới phần vừa gộp', 'không cần chạy lại', /chạy lại test liên quan sau khi gộp/],
    ['Chỉ đọc nhánh lô, không đổi nó', 'Sửa nhánh lô nếu cần', /chỉ gộp nhánh lô/],
    ['gộp nhánh lô VÀO nhánh ticket', 'gộp nhánh ticket vào nhánh lô', /ràng buộc cứng cho phép gộp/],
    ['Commit trên nhánh ticket đúng một lần cho mỗi lượt làm', 'Commit nhiều lần', /một commit cho mỗi lượt/],
    ['đúng một commit cho lượt sửa đó', 'vài commit cho lượt sửa đó', /lượt sửa lại cũng một commit/],
    ['lượt sửa lại cũng kéo nhánh lô mới nhất vào trước commit', 'lượt sửa lại không cần kéo', /lượt sửa lại cũng kéo/],
  ]);
});

test('bước kéo nhánh lô nằm trước bước commit trong thứ tự các bước', () => {
  const steps = section(body(), 'Cách làm').split('\n').filter((l) => /^\d+\. /.test(l));
  const at = (re) => steps.findIndex((l) => re.test(l));
  assert.ok(at(/kéo nhánh lô mới nhất/) !== -1 && at(/^\d+\. Commit trên nhánh ticket/) !== -1);
  assert.ok(at(/Lập bảng tự soát/) < at(/kéo nhánh lô mới nhất/), 'bảng tự soát phải trước bước kéo nhánh lô');
  assert.ok(at(/kéo nhánh lô mới nhất/) < at(/^\d+\. Commit trên nhánh ticket/), 'kéo nhánh lô phải trước bước commit');
  assert.ok(at(/Tìm tài liệu ghép trước lần commit đầu/) < at(/^\d+\. Commit trên nhánh ticket/), 'tài liệu ghép phải trước bước commit');
});

test('phần đầu tệp agent thực hiện (mô tả, model, effort) vẫn nguyên', () => {
  const { data } = parseFrontmatter(ctx.read(IMPL));
  assert.equal(data.name, 'implementer');
  assert.equal(data.model, 'claude-sonnet-5-5');
  assert.equal(data.effort, 'medium');
});
