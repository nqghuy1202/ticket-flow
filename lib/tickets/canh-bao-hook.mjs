// Cảnh báo đầu lô khi hook commit nặng mà cổng commit nhẹ chưa bật (lệnh con `bat-dau-phien --repo`).
// Logic thuần (không đọc đĩa): `heavyHookWarning` quyết định cảnh báo, `formatHeavyHook` dựng dòng chữ.
// Việc tìm lô khác có tệp số đo sửa gần nhất (đọc đĩa) nằm ở `latestLotHook` trong `bin/tf-lo.mjs`.
import { hasHeavyHook } from './assignment.mjs';
import { formatCount, formatPercent } from './metrics.mjs';

/**
 * Cảnh báo hook nặng: null khi không cần cảnh báo (không có cấu hình, không hook, `repo.hookChecks` trống hoặc cờ cổng nhẹ bật).
 * @param {object | null} config cấu hình của repo (null khi repo chưa có cấu hình)
 * @param {{ hookSeconds: number, hookRate: number } | null} lot số đo hook của lô gần nhất, null khi không có
 * @returns {{ warn: true, hookSeconds: number | null, hookRate: number | null, checks: number, line: string } | null}
 */
export function heavyHookWarning(config, lot) {
  const repo = config?.repo;
  if (!hasHeavyHook(repo)) return null;
  const warning = { warn: true, hookSeconds: lot?.hookSeconds ?? null, hookRate: lot?.hookRate ?? null, checks: repo.hookChecks.length };
  return { ...warning, line: formatHeavyHook(warning) };
}

/** Đúng một dòng cảnh báo, kèm số của lô gần nhất khi có. */
export function formatHeavyHook(warning) {
  const numbers =
    warning.hookSeconds === null || warning.hookRate === null
      ? ''
      : ` Lô gần nhất có số đo: tổng ${formatCount(warning.hookSeconds)} giây hook, ${formatPercent(warning.hookRate)} thời gian thực hiện.`;
  return (
    `Cảnh báo hook nặng: mỗi lần commit của agent sẽ chạy cả bộ lệnh nặng của hook (${warning.checks} lệnh).${numbers} ` +
    'Bật cổng commit nhẹ bằng lệnh thiết lập /ticket-flow:setup.'
  );
}
