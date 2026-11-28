// Mọi tệp .json của gói (kể cả hooks/hooks.json khi có) phải đọc được.
export const id = 'json-hop-le';
export const description = 'Mọi tệp .json là JSON hợp lệ.';

export function check(ctx) {
  const problems = [];
  for (const file of ctx.files) {
    if (!file.endsWith('.json')) continue;
    try {
      JSON.parse(ctx.read(file));
    } catch (err) {
      problems.push({ file, message: `JSON không hợp lệ: ${err.message}` });
    }
  }
  return problems;
}
