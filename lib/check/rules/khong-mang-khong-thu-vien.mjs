// Gói chạy được bằng Node trần: không khai thư viện, mã JS chỉ nạp mô-đun có sẵn
// (`node:*`) hoặc tệp tương đối, không dùng mạng.
// Các chuỗi cấm được ghép lúc chạy để chính tệp này không tự vi phạm.
export const id = 'khong-mang-khong-thu-vien';
export const description = 'Không thư viện ngoài, không mô-đun mạng, lệnh test là node --test.';

const DEP_KEYS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies', 'bundledDependencies'];
const NETWORK_MODULES = ['http', 'https', 'http2', 'net', 'tls', 'dgram', 'dns'].map((m) => `node:${m}`);
const NETWORK_GLOBALS = new RegExp(['\\b(', 'fet', 'ch', '|', 'Web', 'Socket', '|', 'XMLHttp', 'Request', '|', 'Event', 'Source', ')\\s*\\('].join(''));
const SPECIFIERS = [
  /\bfrom\s*['"]([^'"]+)['"]/g,
  /\bimport\s*['"]([^'"]+)['"]/g,
  /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
];

/** Các mô-đun một tệp JS nạp vào (chỉ những chuỗi viết thẳng). */
export function importSpecifiers(source) {
  const out = [];
  source.split(/\r?\n/).forEach((lineText, i) => {
    for (const re of SPECIFIERS) {
      for (const m of lineText.matchAll(re)) out.push({ line: i + 1, specifier: m[1] });
    }
  });
  return out;
}

export function check(ctx) {
  const problems = [];

  if (ctx.files.includes('package.json')) {
    let pkg;
    try {
      pkg = JSON.parse(ctx.read('package.json'));
    } catch {
      pkg = undefined; // quy tắc json-hop-le báo lỗi này
    }
    if (pkg && typeof pkg === 'object') {
      for (const key of DEP_KEYS) {
        const v = pkg[key];
        if (v && (Array.isArray(v) ? v.length : Object.keys(v).length)) {
          problems.push({ file: 'package.json', message: `không được khai thư viện ở "${key}"` });
        }
      }
      if (pkg.scripts?.test !== undefined && !/^node --test(\s|$)/.test(pkg.scripts.test)) {
        problems.push({ file: 'package.json', message: `lệnh test phải là node --test: ${pkg.scripts.test}` });
      }
    }
  }

  for (const file of ctx.files) {
    if (!/\.(m|c)?js$/.test(file)) continue;
    const source = ctx.read(file);
    for (const { line, specifier } of importSpecifiers(source)) {
      const local = specifier.startsWith('./') || specifier.startsWith('../');
      if (!local && !specifier.startsWith('node:')) {
        problems.push({ file, line, message: `nạp mô-đun ngoài "${specifier}" (chỉ dùng node:* hoặc tệp tương đối)` });
      } else if (NETWORK_MODULES.includes(specifier)) {
        problems.push({ file, line, message: `nạp mô-đun mạng "${specifier}"` });
      }
    }
    source.split(/\r?\n/).forEach((lineText, i) => {
      const m = NETWORK_GLOBALS.exec(lineText);
      if (m) problems.push({ file, line: i + 1, message: `gọi mạng "${m[1]}"` });
    });
  }
  return problems;
}
