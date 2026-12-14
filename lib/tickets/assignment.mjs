// Lời giao việc cho agent: logic thuần, dựng văn bản từ dữ liệu người gọi truyền vào.
// Module không đọc đĩa, không gọi git hay mạng và không xem đồng hồ: cùng đầu vào cho cùng đầu ra.
// Lệnh dòng lệnh mỏng `giao-viec` ở `bin/tf-lo.mjs` đọc tệp ticket, cấu hình và bản đồ rồi gọi `buildAssignment`.
//
// Ba dạng (khoá trong ASSIGNMENT_FORMS):
//   - thuc-hien: cho agent thực hiện ticket trong worktree được giao (worktree riêng của ticket), trên nhánh ticket của nó;
//   - review:    cho agent review độc lập; KHÔNG có chỗ nào nhận báo cáo của agent thực hiện;
//   - sua-lai:   cho lượt sửa lại; bắt buộc có lý do trượt, đưa nguyên văn trong một khối riêng.
//
// Nguyên văn tệp ticket đi vào đầu ra không đổi một ký tự (trừ dạng review, bỏ mục "## Kết quả" do người điều phối ghi,
// vì mục đó có thể mang kết quả của agent thực hiện). Người điều phối không thêm sự kiện về code: chỉ phần trích bản đồ
// riêng của repo được đưa vào qua `extra`, và nó luôn nằm trong khối đánh dấu EXTRA_HEADING.
import { extractAreas, formatMapArea } from './map.mjs';
import { findResultSection, formatTicketNumber } from './ticket.mjs';

/** Ba dạng lời giao việc. */
export const ASSIGNMENT_FORMS = Object.freeze(['thuc-hien', 'review', 'sua-lai', 'sua-ghi-chu', 'review-lai']);

/** Đề mục của khối ghi chú cần sửa (dạng sửa ghi chú). */
export const NOTES_HEADING = 'Ghi chú cần sửa (nguyên văn)';

/** Đề mục của khối do người điều phối thêm (phần trích bản đồ riêng của repo). */
export const EXTRA_HEADING = 'Phần người điều phối thêm (không do công cụ sinh từ ticket)';

/** Đề mục mục sự kiện đã xác nhận của sổ sự kiện (bỏ mục khi không có sự kiện nào). */
export const FACTS_HEADING = 'Sự kiện đã xác nhận của repo';

/** Đề mục khối tài liệu ghép phải sửa (lấy từ ticket, bỏ khối khi ticket không có mục). */
export const COUPLING_DOCS_HEADING = 'Tài liệu ghép phải sửa (từ ticket)';

/** Đề mục ba khối chép nguyên văn từ ticket (kế hoạch, vùng ảnh hưởng, mẫu thật); bỏ khối khi ticket không có mục. */
export const PLAN_HEADING = 'Kế hoạch thực hiện (từ ticket)';
export const IMPACT_HEADING = 'Vùng ảnh hưởng (từ ticket)';
export const SAMPLES_HEADING = 'Mẫu thật đã xem (từ ticket)';

/** Thời hạn (ms) khi gọi lệnh commit và lệnh test. */
const COMMAND_TIMEOUT_MS = 600000;

/** Cách nói về hàng đợi lệnh nặng toàn máy trong lời dặn cổng commit nhẹ. */
const HEAVY_QUEUE = 'hàng đợi lệnh nặng toàn máy của công cụ (lệnh con `xep-hang` của `tf-lo`)';

/** Đề mục của khối lý do trượt (dạng sửa lại và review lại). */
export const FAILURE_HEADING = 'Lý do trượt (nguyên văn)';

/** Đề mục khối thẻ mục tiêu của lô (chép nguyên văn khi lô có thẻ). */
export const GOAL_HEADING = 'Mục tiêu của lô';

/** Đề mục khối tệp đổi ngoài kế hoạch (lời giao review). */
export const OUTSIDE_PLAN_HEADING = 'Tệp đổi ngoài kế hoạch';

/** Số dòng tối đa của câu trả lời khi báo cáo đầy đủ đã ghi vào tệp. */
export const REPLY_MAX_LINES = 10;

const TICKET_BEGIN = '-----8<----- BẮT ĐẦU NỘI DUNG TỆP TICKET (nguyên văn) -----';
const TICKET_END = '-----8<----- HẾT NỘI DUNG TỆP TICKET -----';
const FAILURE_BEGIN = '-----8<----- BẮT ĐẦU LÝ DO TRƯỢT (nguyên văn) -----';
const FAILURE_END = '-----8<----- HẾT LÝ DO TRƯỢT -----';
const NOTES_BEGIN = '-----8<----- BẮT ĐẦU GHI CHÚ CẦN SỬA (nguyên văn) -----';
const NOTES_END = '-----8<----- HẾT GHI CHÚ CẦN SỬA -----';
const GOAL_BEGIN = '-----8<----- BẮT ĐẦU THẺ MỤC TIÊU (nguyên văn) -----';
const GOAL_END = '-----8<----- HẾT THẺ MỤC TIÊU -----';
const EXTRA_BEGIN = '-----8<----- BẮT ĐẦU PHẦN NGƯỜI ĐIỀU PHỐI THÊM -----';
const EXTRA_END = '-----8<----- HẾT PHẦN NGƯỜI ĐIỀU PHỐI THÊM -----';

/** Nội dung đặt giữa hai dòng đánh dấu; thêm dấu xuống dòng nếu nội dung chưa kết thúc bằng nó (không đổi ký tự nào của nội dung). */
const block = (begin, body, end) => [begin, body.endsWith('\n') ? body.slice(0, -1) : body, end].join('\n');

/** Bỏ mục "## Kết quả" khỏi nội dung ticket (giữ nguyên phần còn lại, kể cả kiểu xuống dòng). */
function withoutResultSection(text) {
  const section = findResultSection(text);
  if (!section) return text;
  // `findResultSection` đếm dòng trên bản đã bỏ BOM và chuẩn hoá NFC; số dòng không đổi, nên cắt theo số dòng của bản gốc.
  const lines = String(text).split(/(?<=\n)/);
  return [...lines.slice(0, section.start), ...lines.slice(section.end)].join('');
}

/** Khối mục tiêu của lô: thẻ chép nguyên văn kèm câu dặn; lô không có thẻ thì không có dòng nào. */
function goalLines(goalText) {
  if (typeof goalText !== 'string' || goalText.trim() === '') return [];
  return [
    '',
    `## ${GOAL_HEADING}`,
    'Thẻ mục tiêu của lô, chép nguyên văn. Việc thuộc mục "Ngoài phạm vi" của thẻ thì không làm; thấy thì báo trong báo cáo.',
    block(GOAL_BEGIN, goalText, GOAL_END),
  ];
}

/** Dòng "Công cụ điều khiển lô" của khối nơi làm việc (bỏ khi người gọi không truyền đường dẫn). */
const toolLines = (toolPath) => (toolPath ? [`- Công cụ điều khiển lô (đường dẫn tuyệt đối tới tệp lệnh, chạy bằng node): ${toolPath}`] : []);

/** Câu dặn ghi báo cáo vào tệp (khi lời giao dùng --ra-tep). */
const reportLine = (reportPath) =>
  reportPath
    ? `- Tệp báo cáo (đường dẫn tuyệt đối): ${reportPath}. Ghi báo cáo đầy đủ vào tệp đó (đây là ngoại lệ duy nhất của quy tắc chỉ sửa hay chỉ đọc ở trên), trả lời tối đa ${REPLY_MAX_LINES} dòng.`
    : null;

/** Khối tệp đổi ngoài kế hoạch của một ticket (rỗng khi chưa có danh sách hay ticket không tính). */
function outsidePlanLines(entries) {
  const counted = entries.filter((e) => e.outsidePlan?.counted === true);
  if (counted.length === 0) return [];
  const out = ['', `## ${OUTSIDE_PLAN_HEADING}`, 'Do lệnh nộp ticket tính: tệp đã đổi trên nhánh ticket mà không nằm trong mục "Kế hoạch thực hiện" và "Vùng ảnh hưởng" của ticket.'];
  for (const e of counted) {
    const files = e.outsidePlan.files ?? [];
    const label = e.label ? `[ticket ${e.label}] ` : '';
    if (files.length === 0) out.push(`- ${label}không có`);
    else for (const f of files) out.push(`- ${label}${f}`);
  }
  out.push('Tệp nào trong danh sách không phục vụ tiêu chí nào của ticket thì kết luận TRƯỢT.');
  return out;
}

const yesNo = (v) => (v ? 'bật' : 'tắt');
const list = (items) => (Array.isArray(items) && items.length > 0 ? items : []);

/** Phần "Cấu hình liên quan" của từng dạng. */
function configLines(form, config, source) {
  const repo = config.repo ?? {};
  const lines = [`Nguồn: ${source}.`];
  if (form !== 'review' && form !== 'review-lai') {
    lines.push(
      `- Lệnh test (\`testCommand\`, chạy ở gốc worktree): ${config.testCommand ? `\`${config.testCommand}\`` : 'không khai (tự chọn test liên quan tới phần đang sửa)'}`,
      `- Ngôn ngữ tài liệu (\`language.docs\`): ${config.language?.docs}; ngôn ngữ commit (\`language.commit\`): ${config.language?.commit}`,
      `- Hook commit (\`repo.commitHook\`): ${yesNo(repo.commitHook)}`,
    );
    const checks = list(repo.hookChecks);
    if (checks.length === 0) lines.push('- Lệnh kiểm của hook (`repo.hookChecks`): không có lệnh kiểm của hook');
    else lines.push('- Lệnh kiểm của hook (`repo.hookChecks`):', ...checks.map((c) => `  - \`${c}\``));
  }
  lines.push(
    `- Ghép code với tài liệu (\`repo.docCoupling\`): ${yesNo(repo.docCoupling)}`,
    `- Cách tìm tài liệu ghép (\`repo.docCouplingRule\`): ${repo.docCouplingRule ? repo.docCouplingRule : 'không khai (tự tìm theo cách repo khai: bảng ghép, chỉ mục tài liệu, hook)'}`,
    `- Chế độ sửa tài liệu ghép (\`repo.docUpdateTiming\`): ${repo.docUpdateTiming}${repo.docUpdateTiming === 'cuoi-lo' ? ' (tài liệu ghép được sửa ở cuối lô)' : ' (cùng commit với code)'}`,
    `- Giao diện web (\`repo.webUi\`): ${yesNo(repo.webUi)}; Astryx (\`repo.astryx\`): ${yesNo(repo.astryx)}`,
  );
  return lines;
}

/** Phần trích bản đồ theo vùng. `map` mô tả kết quả người gọi đã tính (xem `buildAssignment`). */
function mapLines(map, areas) {
  if (map.state === 'none') return [`Không có phần trích bản đồ: ${map.reason}.`];
  if (map.state === 'own') {
    return [
      `Không có phần trích bản đồ tự động: bản đồ ${map.file} không do gói lập (không đúng định dạng của gói). Phần trích theo vùng, nếu có, do người điều phối đưa trong khối "${EXTRA_HEADING}".`,
    ];
  }
  if (areas.length === 0) return ['Không có phần trích bản đồ: ticket không khai vùng chạm.'];
  const result = extractAreas(map.map, areas);
  const lines = [
    `Bản đồ ${map.file} (commit ${map.map.commit}), trích các vùng ticket khai (${areas.join(', ')}). Phần trích chỉ để định hướng, code thật thắng; tệp chính và quy ước là chỗ bắt đầu đọc, không cần dò lại cả repo.`,
  ];
  for (const a of result.areas) lines.push('', formatMapArea(a));
  if (result.missing.length > 0) lines.push('', `Vùng ticket khai mà chưa có trong bản đồ: ${result.missing.join(', ')}.`);
  return lines;
}

/** Chỉ dẫn xác định test liên quan, theo việc có phần trích hay không. */
function testSelectionLine(map, areas) {
  const hasExcerpt = map.state === 'ok' && areas.length > 0 && extractAreas(map.map, areas).areas.length > 0;
  return hasExcerpt
    ? 'Xác định test liên quan bằng dòng "Lệnh test" của vùng trong phần trích (hoặc phần của lệnh đó chạm tới thay đổi); nhiều vùng thì chạy lệnh của từng vùng. Vùng không có lệnh test thì tự chọn test liên quan tới phần đang sửa.'
    : 'Không có phần trích bản đồ với lệnh test: chạy các tệp test bạn thêm hoặc sửa cùng các test nằm cạnh code đã sửa.';
}

/**
 * Hook nặng: repo có hook commit, `repo.hookChecks` không trống và cờ cổng nhẹ tắt (mỗi commit chạy cả bộ lệnh kiểm của hook).
 * @param {{ commitHook?: boolean, hookChecks?: unknown, lightCommitGate?: boolean } | null | undefined} repo
 */
export function hasHeavyHook(repo) {
  return repo?.commitHook === true && Array.isArray(repo.hookChecks) && repo.hookChecks.length > 0 && repo.lightCommitGate !== true;
}

/** Tên tệp đưa vào dòng lệnh in sẵn: tên chỉ gồm ký tự an toàn giữ nguyên, tên khác đặt trong dấu nháy đơn. */
const shellWord = (word) => (/^[\w./@+:=-]+$/.test(word) ? word : `'${word.replace(/'/g, `'\\''`)}'`);

/** Dòng lệnh test in sẵn của ticket (lệnh test theo tệp kèm tệp test của ticket); null khi thiếu lệnh hoặc ticket không kê tệp test. */
function ticketTestCommand(config, testFiles) {
  const command = typeof config.submitTestCommand === 'string' ? config.submitTestCommand.trim() : '';
  const files = Array.isArray(testFiles) ? testFiles.filter((f) => typeof f === 'string' && f.trim() !== '') : [];
  return command === '' || files.length === 0 ? null : [command, ...files.map(shellWord)].join(' ');
}

/** Lời dặn không chạy lệnh nặng của agent review; `allowFiles` cho phép chạy riêng tệp test để chứng minh một phát hiện. */
const reviewerNoHeavyLine = (allowFiles) =>
  '- Không chạy lint, không chạy typecheck và không chạy lệnh test đầy đủ: lượt kiểm đầy đủ của lô đã phủ.' +
  (allowFiles ? ' Chỉ được chạy riêng tệp test khi cần chứng minh một phát hiện.' : '');

/** Lời dặn của dạng thực hiện và sửa lại khi hook nặng: gom mọi thay đổi rồi mới commit, hook chặn thì sửa hết một lượt. */
const HEAVY_HOOK_LINE =
  '- Hook nặng (cờ cổng nhẹ tắt): mỗi lần commit chạy cả bộ lệnh kiểm của hook. Gom mọi thay đổi, kể cả các tài liệu ghép ticket đã kê, trước lần commit đầu; hook chặn thì đọc hết các lỗi hook nêu, sửa hết rồi mới commit lại, không commit thử từng lỗi một.';

/** Lời dặn cố định của dạng thực hiện và sửa lại (nguồn: lệnh chạy lô và tệp agent thực hiện). */
function implementerInstructions({ form, config, map, areas, uiRulesPath, ticketBranch, lotBranch, hasPlan, hasImpact, reportPath, testFiles }) {
  const repo = config.repo ?? {};
  const light = repo.lightCommitGate === true;
  const ownCommand = ticketTestCommand(config, testFiles);
  const lines = [
    '- Chỉ sửa tệp bên trong thư mục lô được giao. Không sửa checkout chính, không sửa thư mục chứa tệp ticket và spec (chỉ đọc). Không đổi nhánh, không tạo nhánh khác, không rebase, không push.',
    `- Bạn làm trong worktree được giao (worktree riêng của ticket), trên nhánh ticket \`${ticketBranch}\` đã đứng sẵn ở đó. Không đụng nhánh đích hay nhánh lô \`${lotBranch}\`; không gộp nhánh nào, không đổi nhánh.`,
    '- Mọi con số, tên và vị trí trong lời giao việc này đến từ tệp ticket. Tệp ticket gốc thắng; thấy chỗ nào trong ticket lệch với code thật thì nêu trong báo cáo, không im lặng làm theo, không tự đoán thêm sự kiện.',
    '- Đọc tệp ticket và spec, đọc code liên quan trong worktree. Mỗi tiêu chí `- [ ]` có ít nhất một test kiểm đúng hành vi đó (test phải đỏ khi hành vi sai). Làm thay đổi nhỏ nhất đủ cho các tiêu chí, không làm thêm việc ngoài ticket.',
    `- ${ownCommand === null ? testSelectionLine(map, areas) : `Lệnh test của ticket (chạy ở gốc worktree): \`${ownCommand}\`. Chỉ chạy lệnh này cho việc test, không chạy lệnh test đầy đủ.`} Không chạy lint và không chạy toàn bộ bộ test của repo${light ? '' : '; không chạy riêng các lệnh mà hook commit chạy'}. Người điều phối kiểm phần đó ở cổng kiểm của lô.`,
    `- Thời hạn lệnh: gọi lệnh commit và lệnh test với thời hạn ${COMMAND_TIMEOUT_MS} ms. Cấm vòng chờ bằng \`sleep\`, \`pgrep\` hay vòng lặp chờ tiến trình: lệnh chưa xong thì đợi nó kết thúc trong thời hạn trên, không dựng vòng chờ.`,
    '- Worktree mới chưa có thư mục phụ thuộc (vd `node_modules`): thiếu thì dựng theo đúng cách repo dùng (cài theo tệp khoá hiện có hoặc nhân bản từ checkout chính), không đổi tệp khoá; tệp khoá bị đổi thì trả lại như cũ.',
    `- Hook commit: repo ${repo.commitHook ? 'CÓ' : 'không có'} hook commit. Không sửa hook và không bỏ qua hook (không \`--no-verify\`, không biến môi trường tắt hook); hook chặn thì sửa nguyên nhân rồi commit lại.`,
  ];
  if (hasPlan) {
    lines.push('- Làm theo khối "Kế hoạch thực hiện" của ticket: sửa đúng các tệp và ký hiệu đã kê, tạo các tệp mới đã kê, viết các test đã kê. Làm khác kế hoạch ở chỗ nào thì nêu chỗ đó và lý do trong mục `Lệch kế hoạch` của báo cáo.');
  }
  lines.push('- Mỗi dòng của bảng ca hỏng và mỗi ví dụ đã chốt trong ticket (khi ticket có) phải có một test; bảng tự soát có một dòng cho từng ca hỏng và từng ví dụ, kèm cột "đã thấy đỏ".');
  if (hasImpact) {
    lines.push('- Làm theo khối "Vùng ảnh hưởng" của ticket: mỗi nơi ghi "phải sửa theo" phải được sửa theo thay đổi của bạn; mỗi test của nơi ghi "phải giữ" phải được chạy và còn xanh.');
  }
  if (repo.docCoupling && repo.docUpdateTiming === 'cuoi-lo') {
    lines.push(
      '- Tài liệu ghép được sửa ở cuối lô: KHÔNG sửa tài liệu ghép. Với mỗi tệp code đã sửa, tìm tài liệu ghép với tệp đó (theo cách tìm ở phần cấu hình) và liệt kê trong báo cáo ở mục riêng `Tài liệu cần cập nhật: …`, mỗi dòng một tài liệu kèm tệp code gây ra và ý cần cập nhật; không có thì ghi "không có". Hook chặn commit vì thiếu tài liệu ghép thì không sửa tài liệu để qua hook và không bỏ qua hook: dừng, nêu nguyên văn lỗi hook trong báo cáo.',
    );
  } else if (repo.docCoupling) {
    lines.push('- Với mỗi tệp code đã sửa, tìm tài liệu ghép với tệp đó (theo cách tìm ở phần cấu hình) và cập nhật trong cùng commit, trước lần commit đầu của lượt.');
  }
  if (repo.astryx) {
    lines.push('- Repo dùng Astryx: ticket đổi phần hiển thị chọn component và kiểu từ Astryx, không dựng thành phần mới và không thêm thư viện giao diện khác.');
  }
  if (repo.webUi) {
    lines.push(`- Repo có giao diện web: ticket đổi phần hiển thị thì đọc bộ quy tắc giao diện ${uiRulesPath} (GD-1 đến GD-5) rồi làm theo; hướng dẫn của repo đích thắng khi mâu thuẫn.`);
  }
  const typecheck = typeof config.typecheckCommand === 'string' ? config.typecheckCommand.trim() : '';
  if (light) {
    lines.push(
      `- Repo có cổng commit nhẹ (\`repo.lightCommitGate\`): hook trên nhánh ticket KHÔNG chạy test${typecheck !== '' ? ' và typecheck' : ''}, nên bạn tự chạy test liên quan tới phần đã chạm (theo dòng xác định test ở trên) qua ${HEAVY_QUEUE}, rồi mới commit.` +
        (typecheck !== '' ? ` Tự chạy typecheck đúng một lần ngay trước commit, bằng lệnh \`${typecheck}\`, cũng qua ${HEAVY_QUEUE}; lỗi thì sửa rồi commit, không chạy lại nhiều lần.` : ''),
    );
  } else if (typecheck !== '') {
    lines.push(`- Chạy typecheck đúng một lần ngay trước commit, bằng lệnh \`${typecheck}\`; lỗi thì sửa rồi commit, không chạy lại nhiều lần.`);
  }
  if (light) {
    lines.push(
      '- Cổng commit nhẹ: trước commit, chạy các test kê trong khối "Vùng ảnh hưởng" của ticket (các test của nơi "phải giữ") và chạy lint trên các tệp đã sửa (chỉ các tệp đó, không lint cả repo; đây là ngoại lệ duy nhất của dòng "không chạy lint" ở trên).',
    );
  }
  if (hasHeavyHook(repo)) lines.push(HEAVY_HOOK_LINE);
  lines.push(
    `- Commit trên nhánh ticket \`${ticketBranch}\` đúng MỘT lần cho lượt này, theo quy ước commit của repo (ngôn ngữ commit ${config.language?.commit}, kể cả dòng đồng tác giả nếu repo dùng). Không để thay đổi chưa commit.`,
    '- Báo cáo: tệp đã đổi và mã commit; bảng tiêu chí ↔ test (kèm cột đã thấy đỏ khi chưa có thay đổi); một dòng `Test đã chạy: …`; một dòng cố định `Lệnh nặng đã chạy: test <N> lần, typecheck <M> lần` (số lần bạn chạy mỗi lệnh đó trong lượt, ghi 0 khi không chạy); bốn dòng tự soát (logic và ca biên, bảo mật, pattern sẵn có, hiệu năng); điều còn nghi ngờ.' +
      (repo.docCoupling && repo.docUpdateTiming === 'cuoi-lo' ? ' Thêm mục `Tài liệu cần cập nhật: …`.' : '') +
      (hasPlan ? ' Thêm mục `Lệch kế hoạch: …` (chỗ làm khác kế hoạch và lý do; không lệch thì ghi "không").' : ''),
  );
  if (form === 'sua-lai') {
    lines.push(
      '- Đây là LƯỢT SỬA LẠI: sửa đúng lỗi nêu trong khối lý do trượt, rồi tạo commit MỚI (không sửa lịch sử đã commit), đúng một commit cho lượt này; chạy lại các test liên quan tới phần vừa sửa.',
      '- Lý do là hook chặn: sửa nguyên nhân trên nhánh ticket (vd tài liệu ghép còn thiếu, định dạng thông điệp), không sửa hay bỏ qua hook.',
      '- Chỉ sửa đúng các lỗi nêu trong lý do trượt, không sửa thêm chỗ khác.',
    );
  }
  if (form === 'sua-ghi-chu') {
    lines.push(
      '- Đây là LƯỢT SỬA GHI CHÚ: review đã ĐẠT, các ghi chú trong khối "Ghi chú cần sửa" không chặn. Sửa đúng các ghi chú đó, không làm thêm việc khác; rồi tạo commit MỚI (không sửa lịch sử đã commit), đúng một commit cho lượt này, và chạy lại các test liên quan tới phần vừa sửa.',
    );
  }
  const report = reportLine(reportPath);
  if (report) lines.push(report);
  return lines;
}

/** Lời dặn review theo cờ của repo (tài liệu ghép, Astryx, giao diện web), dùng chung cho review từng ticket và review cả lô. */
function repoReviewLines(repo) {
  const lines = [];
  if (repo.docCoupling && repo.docUpdateTiming === 'cuoi-lo') {
    lines.push('- Tài liệu ghép được sửa ở cuối lô: tài liệu ghép chưa được cập nhật trên nhánh ticket là đúng thiết kế, không trượt vì lý do đó.');
  } else if (repo.docCoupling) {
    lines.push('- Repo bật ghép code với tài liệu: kiểm mỗi tệp code đã sửa có tài liệu ghép được cập nhật cùng commit (theo quy tắc ghép ở phần cấu hình).');
  }
  if (repo.astryx) lines.push('- Repo dùng Astryx: thay đổi phần hiển thị phải dùng component và kiểu từ Astryx, không dựng thành phần mới hay thêm thư viện giao diện khác.');
  if (repo.webUi) lines.push('- Repo có giao diện web: thay đổi chạm phần hiển thị thì chấm thêm từng mã GD-1 đến GD-5 của bộ quy tắc giao diện của gói; hướng dẫn của repo đích thắng khi mâu thuẫn.');
  return lines;
}

/** Lời dặn review theo kế hoạch (dùng chung cho review từng ticket và review cả lô). */
const PLAN_REVIEW_LINES = [
  '- Tự tìm lại nơi gọi và phụ thuộc của các ký hiệu đã sửa (grep trong code thật, không tin riêng mục "Vùng ảnh hưởng" của ticket) rồi so với mục "Vùng ảnh hưởng": nơi bị ảnh hưởng bị sót hoặc sai nhãn ("phải sửa theo" / "phải giữ") làm hành vi sai thì TRƯỢT.',
  '- Đối chiếu từng dòng của bảng ca hỏng và từng ví dụ đã chốt trong ticket với test: dòng hay ví dụ thiếu test thì TRƯỢT. Đối chiếu khối "Kế hoạch thực hiện" của ticket với diff, và đọc mục "Lệch kế hoạch" của báo cáo nếu bạn được đưa báo cáo (lời giao việc này không đưa): lệch kế hoạch làm tiêu chí sai thì TRƯỢT.',
  '- Chia "Ghi chú không chặn" thành hai khối tên cố định: "Ghi chú sửa ngay" (ghi chú nằm trong tệp mà thay đổi của ticket đã chạm) và "Ghi chú để sau" (mọi ghi chú khác); khối không có gì thì ghi "không có".',
];

/** Lời dặn cố định của dạng review (nguồn: lệnh chạy lô và tệp agent review). */
function reviewerInstructions({ form, config, worktree, ticketBranch, lotBranch, ticketPath, reportPath }) {
  const repo = config.repo ?? {};
  if (form === 'review-lai') return reReviewInstructions({ worktree, ticketBranch, lotBranch, ticketPath, reportPath });
  const lines = [
    '- Chỉ đọc. Không sửa, tạo hay xoá tệp trong worktree, checkout chính hay thư mục ticket; không commit, không đổi nhánh, không gộp, không push.',
    `- Đọc tệp ticket gốc theo đường dẫn ${ticketPath} và tự đối chiếu mọi con số, tên và vị trí trong ticket với code thật. Chỗ lệch làm tiêu chí nào sai thì kết luận TRƯỢT kèm vị trí; lệch không ảnh hưởng tiêu chí thì ghi vào "Ghi chú không chặn".`,
    `- Xem thay đổi bằng diff BA CHẤM: \`git -C "${worktree}" diff "${lotBranch}...${ticketBranch}"\` và \`git -C "${worktree}" log --oneline "${lotBranch}..${ticketBranch}"\`. Diff hai chấm sẽ hiện nhầm các ticket khác đã gộp vào nhánh lô như là bị xoá.`,
    '- Đối chiếu từng tiêu chí `- [ ]`: thay đổi nào đáp ứng, test nào chứng minh. Luật test chứng minh hành vi: test của tiêu chí về hành vi phải gọi code thật với đầu vào cụ thể và kiểm đầu ra hoặc tác dụng; test chỉ dò chuỗi trong mã nguồn không phải bằng chứng, trừ tiêu chí nói về chính văn bản. Test phải đỏ khi hành vi sai; kiểm bằng cách đọc test.',
    '- Không chạy lại đủ bộ test (lượt kiểm đầy đủ chạy sau khi gộp vào nhánh lô). Chạy test liên quan ngay trong thư mục lô (thư mục đã có sẵn thư mục phụ thuộc), chỉ đọc: không sửa, tạo hay xoá tệp, không để lại tệp do lệnh test sinh ra.',
    '- Soát phạm vi: thay đổi ngoài ticket, sửa hay bỏ qua hook, tệp khoá bị đổi, dữ liệu thật, bí mật, đường dẫn tuyệt đối của máy. Chấm bốn mặt chất lượng (logic và ca biên, bảo mật, pattern sẵn có, hiệu năng) và danh mục kiểm bắt buộc của tệp agent review bằng cách đọc thay đổi.',
    reviewerNoHeavyLine(true),
  ];
  lines.push(...repoReviewLines(repo), ...PLAN_REVIEW_LINES);
  lines.push(
    '- Trả về đúng định dạng đã khai trong tệp agent review của gói: dòng `KẾT LUẬN: ĐẠT | TRƯỢT`, rồi các khối theo thứ tự tệp agent nêu (Tiêu chí, Danh mục kiểm, Lỗi phải sửa, Ghi chú không chặn, trong đó ghi chú chia hai khối "Ghi chú sửa ngay" và "Ghi chú để sau"). Mỗi lỗi phải kèm vị trí hoặc cách tái hiện.',
  );
  const report = reportLine(reportPath);
  if (report) lines.push(report);
  return lines;
}

/** Lời dặn của dạng review lại (sau lượt sửa lại): chỉ soát hai việc. */
function reReviewInstructions({ worktree, ticketBranch, lotBranch, ticketPath, reportPath }) {
  const lines = [
    '- Chỉ đọc. Không sửa, tạo hay xoá tệp trong worktree, checkout chính hay thư mục ticket; không commit, không đổi nhánh, không gộp, không push.',
    `- Đọc tệp ticket gốc theo đường dẫn ${ticketPath}.`,
    `- Xem thay đổi bằng diff BA CHẤM: \`git -C "${worktree}" diff "${lotBranch}...${ticketBranch}"\` và \`git -C "${worktree}" log --oneline "${lotBranch}..${ticketBranch}"\`. Lần sửa là commit mới nhất của nhánh ticket.`,
    '- Đây là LƯỢT REVIEW LẠI: chỉ soát đúng hai việc. (1) Các lỗi nêu trong khối lý do trượt đã hết chưa: với từng lỗi, nêu hết hay còn kèm vị trí. (2) Lần sửa có làm hỏng thêm gì không: đọc phần diff của lần sửa và các test liên quan.',
    '- Vấn đề mới không do lần sửa gây ra thì ghi lại để sau, không tính là trượt (ghi vào khối "Ghi chú để sau"). Chỉ kết luận TRƯỢT khi còn lỗi cũ hay lần sửa làm hỏng thêm.',
    '- Không chạy lại đủ bộ test; chạy test liên quan tới phần vừa sửa ngay trong thư mục lô, chỉ đọc: không sửa, tạo hay xoá tệp, không để lại tệp do lệnh test sinh ra.',
    reviewerNoHeavyLine(true),
    '- Trả về dòng `KẾT LUẬN: ĐẠT | TRƯỢT`, rồi khối "Lỗi cũ" (từng lỗi: hết hay còn), "Lỗi do lần sửa gây ra", "Ghi chú để sau". Mỗi lỗi phải kèm vị trí hoặc cách tái hiện.',
  ];
  const report = reportLine(reportPath);
  if (report) lines.push(report);
  return lines;
}

/**
 * Dựng lời giao việc.
 * @param {object} input
 * @param {'thuc-hien' | 'review' | 'sua-lai'} input.form dạng lời giao việc
 * @param {string} input.ticketPath đường dẫn tuyệt đối của tệp ticket gốc
 * @param {string} input.ticketText nguyên văn tệp ticket
 * @param {string[]} input.areas vùng chạm ticket khai
 * @param {string | null} [input.specPath] đường dẫn tuyệt đối của spec (chỉ đọc), null nếu không có
 * @param {string} input.worktree đường dẫn tuyệt đối của thư mục lô (nơi agent làm việc)
 * @param {string} input.lotBranch nhánh lô
 * @param {string} input.ticketBranch nhánh ticket
 * @param {string[]} [input.facts] sự kiện đã xác nhận của sổ sự kiện (dạng thực hiện và sửa lại; rỗng thì bỏ mục)
 * @param {string | null} [input.couplingDocs] nguyên văn mục "Tài liệu ghép phải sửa" của ticket (dạng thực hiện và sửa lại; rỗng hoặc null thì bỏ khối)
 * @param {string | null} [input.planText] nguyên văn mục "Kế hoạch thực hiện" (dạng thực hiện và sửa lại; rỗng hoặc null thì bỏ khối)
 * @param {string | null} [input.impactText] nguyên văn mục "Vùng ảnh hưởng" (như trên)
 * @param {string | null} [input.samplesText] nguyên văn mục "Mẫu thật đã xem" (như trên)
 * @param {string[]} [input.testFiles] tệp test của ticket (kế hoạch và các dòng "phải giữ"); cùng `config.submitTestCommand` không trống thì lời giao in sẵn một dòng lệnh test
 * @param {string} [input.failureReason] lý do trượt (bắt buộc cho dạng sửa lại)
 * @param {string[]} [input.notes] các ghi chú cần sửa (bắt buộc, không rỗng, cho dạng sửa ghi chú; dạng khác không nhận)
 * @param {object} input.config cấu hình đã điền mặc định
 * @param {string} input.configSource nguồn cấu hình, dạng chữ để nêu trong lời giao việc
 * @param {{ state: 'none', reason: string } | { state: 'own', file: string } | { state: 'ok', file: string, map: object }} input.map
 *   bản đồ: `none` (không có), `own` (bản đồ riêng của repo, không do gói lập), `ok` (bản đồ do gói lập, đã đọc)
 * @param {string} [input.extra] phần trích bản đồ riêng do người điều phối đưa vào (dạng thực hiện và sửa lại)
 * @param {string} [input.uiRulesPath] đường dẫn tuyệt đối của bộ quy tắc giao diện
 * @param {string | null} [input.goalText] nguyên văn thẻ mục tiêu của lô (null hoặc rỗng thì không có khối mục tiêu)
 * @param {string | null} [input.toolPath] đường dẫn tuyệt đối của tệp lệnh công cụ điều khiển lô
 * @param {string | null} [input.reportPath] đường dẫn tuyệt đối của tệp báo cáo (có khi lời giao ra tệp)
 * @param {{ counted: boolean, files: string[] } | null} [input.outsidePlan] tệp đổi ngoài kế hoạch (dạng review và review lại)
 * @returns {string}
 * @throws {RangeError} dạng lạ, thiếu lý do trượt ở dạng sửa lại, hay có lý do trượt / phần thêm ở dạng không nhận
 */
export function buildAssignment(input) {
  const { form, ticketPath, ticketText, areas, specPath = null, worktree, lotBranch, ticketBranch, config, map } = input;
  const facts = Array.isArray(input.facts) ? input.facts : [];
  const extra = input.extra ?? '';
  const couplingDocs = input.couplingDocs ?? '';
  const failureReason = input.failureReason ?? '';
  const planText = input.planText ?? '';
  const impactText = input.impactText ?? '';
  const samplesText = input.samplesText ?? '';
  if (!ASSIGNMENT_FORMS.includes(form)) throw new RangeError(`dạng lời giao việc lạ: ${form}`);
  const isReview = form === 'review' || form === 'review-lai';
  const withFailure = form === 'sua-lai' || form === 'review-lai';
  if (withFailure && failureReason.trim() === '') throw new RangeError(`dạng ${form === 'sua-lai' ? 'sửa lại' : 'review lại'} cần lý do trượt, không được trống`);
  if (!withFailure && failureReason !== '') throw new RangeError('lý do trượt chỉ dùng cho dạng sửa lại và review lại');
  const notes = Array.isArray(input.notes) ? input.notes : [];
  if (form === 'sua-ghi-chu' && notes.every((n) => String(n).trim() === '')) throw new RangeError('dạng sửa ghi chú cần ít nhất một ghi chú, không được trống');
  if (form !== 'sua-ghi-chu' && notes.length > 0) throw new RangeError('ghi chú cần sửa chỉ dùng cho dạng sửa ghi chú');
  if (isReview && extra !== '') throw new RangeError('dạng review không nhận phần người điều phối thêm');
  if (isReview && facts.length > 0) throw new RangeError('dạng review không nhận sự kiện đã xác nhận');

  const title = { 'thuc-hien': 'cho agent thực hiện', review: 'cho agent review', 'sua-lai': 'cho lượt sửa lại', 'sua-ghi-chu': 'cho lượt sửa ghi chú', 'review-lai': 'cho agent review lại (sau lượt sửa lại)' }[form];
  const out = [
    `# Lời giao việc ${title}`,
    '',
    'Lời giao việc này do công cụ sinh từ tệp ticket (`tf-lo giao-viec`). Mọi sự kiện về code nằm trong tệp ticket; người điều phối không thêm sự kiện vào đây, ngoài khối riêng được đánh dấu (nếu có).',
    '',
    '## Nơi làm việc',
    `- Worktree (đường dẫn tuyệt đối): ${worktree}`,
    `- Nhánh ticket: ${ticketBranch}`,
    `- Nhánh lô: ${lotBranch}`,
    `- Tệp ticket gốc (đường dẫn tuyệt đối, chỉ đọc): ${ticketPath}`,
    ...toolLines(input.toolPath),
  ];
  if (specPath) {
    if (!isReview) out.push(`- Spec của tính năng (đường dẫn tuyệt đối, chỉ đọc): ${specPath}`);
  } else {
    out.push('- Spec của tính năng: lô không có spec (ticket tự đủ, không có tệp spec cạnh thư mục lô)');
  }

  const ticketBody = isReview ? withoutResultSection(ticketText) : ticketText;
  out.push(
    '',
    isReview ? '## Ticket (nguyên văn tệp, bỏ mục "## Kết quả" nếu có)' : '## Ticket (nguyên văn tệp)',
    block(TICKET_BEGIN, ticketBody, TICKET_END),
  );
  out.push(...goalLines(input.goalText));

  if (withFailure) {
    out.push('', `## ${FAILURE_HEADING}`, block(FAILURE_BEGIN, failureReason, FAILURE_END));
  }
  if (form === 'sua-ghi-chu') {
    out.push('', `## ${NOTES_HEADING}`, block(NOTES_BEGIN, notes.map((n) => `- ${n}`).join('\n'), NOTES_END));
  }

  if (isReview) out.push(...outsidePlanLines(input.outsidePlan ? [{ outsidePlan: input.outsidePlan }] : []));

  if (!isReview && couplingDocs.trim() !== '') {
    out.push(
      '',
      `## ${COUPLING_DOCS_HEADING}`,
      'Lấy nguyên văn từ mục "Tài liệu ghép phải sửa" của ticket (người viết ticket đã dò theo cách repo khai).',
      couplingDocs,
    );
  }

  if (!isReview) {
    for (const [heading, label, text] of [
      [PLAN_HEADING, 'Kế hoạch thực hiện', planText],
      [IMPACT_HEADING, 'Vùng ảnh hưởng', impactText],
      [SAMPLES_HEADING, 'Mẫu thật đã xem', samplesText],
    ]) {
      if (text.trim() === '') continue;
      out.push('', `## ${heading}`, `Lấy nguyên văn từ mục "${label}" của ticket.`, text);
    }
  }

  if (!isReview && facts.length > 0) {
    out.push(
      '',
      `## ${FACTS_HEADING}`,
      'Lấy từ sổ sự kiện của repo, chỉ các sự kiện đã xác nhận (từ hai ticket khác nhau). Dùng làm điểm xuất phát, code thật thắng.',
      ...facts.map((f) => `- ${f}`),
    );
  }

  out.push('', '## Cấu hình liên quan', ...configLines(form, config, input.configSource));

  if (!isReview) {
    out.push('', '## Phần trích bản đồ hệ thống (theo vùng chạm của ticket)', ...mapLines(map, areas));
    if (extra.trim() !== '') {
      out.push(
        '',
        `## ${EXTRA_HEADING}`,
        'Phần dưới do người điều phối đưa vào qua tham số riêng (vd phần trích bản đồ riêng của repo). Công cụ không kiểm nó với code; coi là gợi ý để định hướng, ticket và code thật thắng.',
        block(EXTRA_BEGIN, extra, EXTRA_END),
      );
    }
  }

  out.push('', '## Chỉ dẫn');
  if (isReview) out.push(...reviewerInstructions({ form, config, worktree, ticketBranch, lotBranch, ticketPath, reportPath: input.reportPath }));
  else out.push(...implementerInstructions({ form, config, map, areas, uiRulesPath: input.uiRulesPath ?? 'docs/quy-tac-giao-dien.md', ticketBranch, lotBranch, hasPlan: planText.trim() !== '', hasImpact: impactText.trim() !== '', reportPath: input.reportPath, testFiles: input.testFiles }));

  return out.join('\n');
}

/** Ticket cho agent của lô: mọi ticket trừ ticket cần người (`can-nguoi`). */
export function agentTickets(tickets) {
  return tickets.filter((t) => t.status !== 'can-nguoi');
}

/**
 * Cách review của lô theo ngưỡng: số ticket cho agent không quá ngưỡng thì 'ca-lo', lớn hơn thì 'tung-ticket'.
 * @throws {RangeError} số ticket cho agent không phải số nguyên không âm, hay ngưỡng không phải số nguyên dương
 */
export function batchReviewMode(agentCount, threshold) {
  if (!Number.isInteger(agentCount) || agentCount < 0) throw new RangeError(`số ticket cho agent không hợp lệ: ${JSON.stringify(agentCount)}`);
  if (!Number.isInteger(threshold) || threshold < 1) throw new RangeError(`ngưỡng review cả lô phải là số nguyên dương: ${JSON.stringify(threshold)}`);
  return agentCount <= threshold ? 'ca-lo' : 'tung-ticket';
}

/**
 * Dựng lời giao review cả lô: nguyên văn mọi ticket cho agent (bỏ mục "## Kết quả"), diff ba chấm giữa nhánh đích và nhánh lô.
 * @param {object} input
 * @param {{ number: number | null, file: string, text: string }[]} input.tickets ticket cho agent của lô (đã lọc, sắp theo số)
 * @param {string} input.batchDir đường dẫn tuyệt đối của thư mục lô (nơi có tệp ticket gốc)
 * @param {string | null} [input.specPath] đường dẫn spec, null nếu lô không có spec
 * @param {string} input.worktree đường dẫn tuyệt đối của thư mục lô (worktree của nhánh lô)
 * @param {string} input.lotBranch nhánh lô
 * @param {string} input.targetBranch nhánh đích
 * @param {object} input.config cấu hình đã điền mặc định
 * @param {string} input.configSource nguồn cấu hình
 * @returns {string}
 * @throws {RangeError} lô không có ticket cho agent
 */
export function buildBatchReviewAssignment(input) {
  const { tickets, batchDir, specPath = null, worktree, lotBranch, targetBranch, config } = input;
  if (!Array.isArray(tickets) || tickets.length === 0) throw new RangeError('lô không có ticket cho agent: không có gì để review');
  const repo = config.repo ?? {};
  const out = [
    '# Lời giao việc cho agent review cả lô',
    '',
    'Lời giao việc này do công cụ sinh từ các tệp ticket (`tf-lo giao-viec-lo`). Mọi sự kiện về code nằm trong tệp ticket; người điều phối không thêm sự kiện vào đây.',
    '',
    '## Nơi làm việc',
    `- Thư mục lô (đường dẫn tuyệt đối): ${worktree}`,
    `- Nhánh lô: ${lotBranch}`,
    `- Nhánh đích: ${targetBranch}`,
    `- Thư mục chứa tệp ticket gốc (đường dẫn tuyệt đối, chỉ đọc): ${batchDir}`,
    ...toolLines(input.toolPath),
  ];
  if (!specPath) out.push('- Spec của tính năng: lô không có spec (ticket tự đủ, không có tệp spec cạnh thư mục lô)');
  out.push('', `## Ticket của lô (nguyên văn từng tệp, ${tickets.length} ticket cho agent, bỏ mục "## Kết quả" nếu có)`);
  for (const t of tickets) {
    out.push('', `### Ticket ${t.number === null ? '?' : formatTicketNumber(t.number)}: ${t.file}`, block(TICKET_BEGIN, withoutResultSection(t.text), TICKET_END));
  }
  out.push(...goalLines(input.goalText));
  out.push(
    ...outsidePlanLines(tickets.map((t) => ({ outsidePlan: t.outsidePlan, label: t.number === null ? '?' : formatTicketNumber(t.number) }))),
  );
  out.push('', '## Cấu hình liên quan', ...configLines('review', config, input.configSource));
  out.push(
    '',
    '## Chỉ dẫn',
    '- Chỉ đọc. Không sửa, tạo hay xoá tệp trong thư mục lô, checkout chính hay thư mục ticket; không commit, không đổi nhánh, không gộp, không push.',
    `- Xem thay đổi của cả lô bằng diff BA CHẤM: \`git -C "${worktree}" diff "${targetBranch}...${lotBranch}"\` và \`git -C "${worktree}" log --oneline "${targetBranch}..${lotBranch}"\`. Diff hai chấm sẽ hiện nhầm các thay đổi mới của nhánh đích như là bị xoá.`,
    `- Đọc các tệp ticket gốc trong ${batchDir} khi cần và tự đối chiếu mọi con số, tên và vị trí trong ticket với code thật. Chỗ lệch làm tiêu chí nào sai thì kết luận TRƯỢT kèm vị trí; lệch không ảnh hưởng tiêu chí thì ghi vào "Ghi chú không chặn".`,
    '- Đối chiếu từng tiêu chí `- [ ]` của TỪNG ticket: thay đổi nào đáp ứng, test nào chứng minh. Ghi SỐ TICKET ở đầu mỗi dòng tiêu chí (vd `[ticket 03] …`). Luật test chứng minh hành vi: test của tiêu chí về hành vi phải gọi code thật với đầu vào cụ thể và kiểm đầu ra hoặc tác dụng; test chỉ dò chuỗi trong mã nguồn không phải bằng chứng, trừ tiêu chí nói về chính văn bản. Test phải đỏ khi hành vi sai; kiểm bằng cách đọc test.',
    '- Ghi SỐ TICKET ở mỗi dòng trong khối "Lỗi phải sửa" (vd `[ticket 03] vị trí: …`): lỗi được giao lại cho đúng agent của ticket gây ra. Lỗi không gán được cho ticket nào thì ghi rõ "không rõ ticket" kèm lý do.',
    '- Mỗi ghi chú trong hai khối "Ghi chú sửa ngay" và "Ghi chú để sau" bắt đầu bằng `[ticket NN]` (vd `[ticket 03] …`): người điều phối cần số đó để giao sửa ghi chú cho đúng agent và ghi ghi chú để sau cho đúng ticket. Ghi chú không gán được cho ticket nào thì ghi "không rõ ticket" thay cho số.',
    '- KHÔNG chạy test trong thư mục lô: lượt kiểm đầy đủ đang chạy ở đó cùng lúc, chạy thêm sẽ chồng lên nó và làm sai kết quả. Kiểm test bằng cách đọc.',
    reviewerNoHeavyLine(false),
    '- Soát phạm vi: thay đổi ngoài ticket, sửa hay bỏ qua hook, tệp khoá bị đổi, dữ liệu thật, bí mật, đường dẫn tuyệt đối của máy. Chấm bốn mặt chất lượng (logic và ca biên, bảo mật, pattern sẵn có, hiệu năng) và MỘT khối danh mục kiểm bảy mục của tệp agent review cho cả lô, bằng cách đọc thay đổi.',
    ...repoReviewLines(repo),
    ...PLAN_REVIEW_LINES,
    '- Trả về đúng định dạng đã khai trong tệp agent review của gói: dòng `KẾT LUẬN: ĐẠT | TRƯỢT`, rồi các khối theo thứ tự tệp agent nêu (Tiêu chí, Danh mục kiểm, Lỗi phải sửa, Ghi chú không chặn, trong đó ghi chú chia hai khối "Ghi chú sửa ngay" và "Ghi chú để sau"). Mỗi lỗi phải kèm số ticket và vị trí hoặc cách tái hiện.',
  );
  const report = reportLine(input.reportPath);
  if (report) out.push(report);
  return out.join('\n');
}
