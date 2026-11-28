// Phần đầu tệp bắt buộc của lệnh, skill và agent.
import { parseFrontmatter } from '../index.mjs';

export const id = 'phan-dau-tep';
export const description = 'Lệnh, skill, agent có đủ phần đầu tệp bắt buộc của loại đó.';

export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const SKILL_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Loại thành phần theo đường dẫn, kèm các trường bắt buộc. */
export function componentKind(file) {
  if (/^commands\/.+\.md$/.test(file)) return { kind: 'lệnh', required: ['description'] };
  if (/^skills\/[^/]+\/SKILL\.md$/.test(file)) return { kind: 'skill', required: ['name', 'description'] };
  if (/^agents\/.+\.md$/.test(file)) return { kind: 'agent', required: ['name', 'description'] };
  return null;
}

export function check(ctx) {
  const problems = [];

  // Mỗi thư mục con của skills/ phải có SKILL.md; không để tệp lẻ ngay trong skills/.
  const skillDirs = new Set();
  for (const f of ctx.files) {
    const m = /^skills\/([^/]+)(\/.*)?$/.exec(f);
    if (!m) continue;
    if (m[2] === undefined) problems.push({ file: f, message: 'skill phải là thư mục chứa SKILL.md, không phải tệp lẻ' });
    else skillDirs.add(m[1]);
  }
  for (const dir of skillDirs) {
    if (!ctx.files.includes(`skills/${dir}/SKILL.md`)) {
      problems.push({ file: `skills/${dir}/`, message: 'thư mục skill thiếu SKILL.md' });
    }
  }

  for (const file of ctx.files) {
    const kind = componentKind(file);
    if (!kind) continue;
    const fm = parseFrontmatter(ctx.read(file));
    if (!fm.ok) {
      problems.push({ file, message: `${kind.kind}: ${fm.error}` });
      continue;
    }
    for (const key of kind.required) {
      if (!fm.data[key] || !fm.data[key].trim()) {
        problems.push({ file, message: `${kind.kind} thiếu trường bắt buộc "${key}" ở phần đầu tệp` });
      }
    }
    if (kind.kind === 'skill' && fm.data.name && !SKILL_NAME.test(fm.data.name)) {
      problems.push({ file, message: `tên skill phải là chữ thường, số và gạch nối: ${fm.data.name}` });
    }
    if ('effort' in fm.data && !EFFORTS.includes(fm.data.effort)) {
      problems.push({ file, message: `"effort" phải là một trong ${EFFORTS.join('|')}: ${fm.data.effort}` });
    }
    if ('model' in fm.data && !fm.data.model.trim()) {
      problems.push({ file, message: '"model" không được để trống' });
    }
  }
  return problems;
}
