// Bản kê plugin (`.claude-plugin/plugin.json`) và chợ plugin (`marketplace.json`, nếu có).
export const id = 'ban-ke-plugin';
export const description = 'Bản kê plugin hợp lệ; thư mục thành phần nằm ở gốc gói.';

const MANIFEST = '.claude-plugin/plugin.json';
const MARKETPLACE = '.claude-plugin/marketplace.json';
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const nonEmptyString = (v) => typeof v === 'string' && v.trim() !== '';

function readJson(ctx, file, problems) {
  try {
    return JSON.parse(ctx.read(file));
  } catch (err) {
    problems.push({ file, message: `không đọc được JSON: ${err.message}` });
    return undefined;
  }
}

export function check(ctx) {
  const problems = [];

  if (!ctx.files.includes(MANIFEST)) {
    problems.push({ file: MANIFEST, message: 'thiếu bản kê plugin' });
  } else {
    const m = readJson(ctx, MANIFEST, problems);
    if (m !== undefined && !isObject(m)) {
      problems.push({ file: MANIFEST, message: 'bản kê phải là một đối tượng JSON' });
    } else if (m !== undefined) {
      if (!nonEmptyString(m.name)) problems.push({ file: MANIFEST, message: 'thiếu trường bắt buộc "name"' });
      else if (!KEBAB.test(m.name)) problems.push({ file: MANIFEST, message: `"name" phải dạng kebab-case: ${m.name}` });
      for (const key of ['description', 'version']) {
        if (key in m && !nonEmptyString(m[key])) problems.push({ file: MANIFEST, message: `"${key}" phải là chuỗi không rỗng` });
      }
      if ('author' in m && !(isObject(m.author) && nonEmptyString(m.author.name))) {
        problems.push({ file: MANIFEST, message: '"author" phải là đối tượng có "name"' });
      }
    }
  }

  if (ctx.files.includes(MARKETPLACE)) {
    const mk = readJson(ctx, MARKETPLACE, problems);
    if (mk !== undefined) {
      if (!isObject(mk)) {
        problems.push({ file: MARKETPLACE, message: 'chợ plugin phải là một đối tượng JSON' });
      } else {
        if (!nonEmptyString(mk.name) || !KEBAB.test(mk.name)) problems.push({ file: MARKETPLACE, message: 'thiếu "name" dạng kebab-case' });
        if (!isObject(mk.owner) || !nonEmptyString(mk.owner.name)) problems.push({ file: MARKETPLACE, message: 'thiếu "owner.name"' });
        if (!Array.isArray(mk.plugins) || mk.plugins.length === 0) {
          problems.push({ file: MARKETPLACE, message: '"plugins" phải là mảng không rỗng' });
        } else {
          mk.plugins.forEach((p, i) => {
            if (!isObject(p) || !nonEmptyString(p.name)) problems.push({ file: MARKETPLACE, message: `plugins[${i}] thiếu "name"` });
            if (!isObject(p) || !(nonEmptyString(p.source) || isObject(p.source))) {
              problems.push({ file: MARKETPLACE, message: `plugins[${i}] thiếu "source"` });
            }
          });
        }
      }
    }
  }

  for (const f of ctx.files) {
    if (f.startsWith('.claude-plugin/') && f !== MANIFEST && f !== MARKETPLACE) {
      problems.push({ file: f, message: 'chỉ bản kê nằm trong .claude-plugin/; lệnh, skill, agent, hook đặt ở gốc gói' });
    }
  }
  return problems;
}
