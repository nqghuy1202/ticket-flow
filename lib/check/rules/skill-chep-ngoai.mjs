// Skill chép từ ngoài phải giữ giấy phép và ghi nguồn.
// Một skill được coi là chép từ ngoài khi thư mục có LICENSE hoặc SKILL.md có dòng
// `Nguồn:`; khi đó phải có cả hai: LICENSE không rỗng và dòng ghi nguồn kèm commit.
// Nhờ vậy xoá một trong hai thứ là bộ kiểm đỏ.
export const id = 'skill-chep-ngoai';
export const description = 'Skill chép từ ngoài còn LICENSE và dòng ghi nguồn kèm commit.';

/** Dấu hiệu skill có ghi nguồn (có hay không có commit). */
export const SOURCE_MARK = new RegExp('Nguồn:'.normalize('NFC'));

/** Dòng ghi nguồn hợp lệ: `Nguồn: … commit <mã 7–40 ký tự hex>`. */
export const ATTRIBUTION = new RegExp('Nguồn:.*\\bcommit\\s+`?[0-9a-f]{7,40}\\b'.normalize('NFC'));

export function check(ctx) {
  const problems = [];
  const dirs = new Set();
  for (const f of ctx.files) {
    const m = /^skills\/([^/]+)\/SKILL\.md$/.exec(f);
    if (m) dirs.add(m[1]);
  }
  for (const dir of dirs) {
    const skill = `skills/${dir}/SKILL.md`;
    const license = `skills/${dir}/LICENSE`;
    const text = ctx.read(skill);
    const hasLicense = ctx.files.includes(license);
    if (!hasLicense && !SOURCE_MARK.test(text)) continue; // skill của chính gói

    if (!hasLicense) {
      problems.push({ file: license, message: 'skill chép từ ngoài thiếu tệp LICENSE' });
    } else if (!ctx.read(license).trim()) {
      problems.push({ file: license, message: 'tệp LICENSE rỗng' });
    }
    if (!text.split(/\r?\n/).some((line) => ATTRIBUTION.test(line))) {
      problems.push({ file: skill, message: 'skill chép từ ngoài thiếu dòng ghi nguồn kèm commit (dạng "Nguồn: … commit <mã>")' });
    }
  }
  return problems;
}
