// Mốc nghỉ sạch của lô: logic thuần, không đụng đĩa, không xem đồng hồ.
//
// Mốc đến hạn là bội số lớn nhất của khoảng `every` không vượt số ticket cho agent đã đạt.
// Có tín hiệu nghỉ khi mốc đến hạn lớn hơn 0 và lớn hơn mốc đã ghi nhận (`recorded`, mặc định 0).
// Bỏ lỡ lượt hỏi vẫn có tín hiệu (7 ticket đạt, khoảng 5, chưa ghi nhận → mốc 5).

/**
 * @param {{ passed: number, every: number, mode: string, recorded?: number | null }} input
 * @returns {{ signal: boolean, point: number, due: number, every: number, mode: string, passed: number, recorded: number }}
 * `point` là mốc đến hạn khi có tín hiệu, 0 khi không; `due` luôn là mốc đến hạn.
 */
export function cleanBreakSignal({ passed, every, mode, recorded = null }) {
  if (!Number.isInteger(passed) || passed < 0) throw new RangeError(`số ticket đã đạt không hợp lệ: ${JSON.stringify(passed)}`);
  if (!Number.isInteger(every) || every < 1) throw new RangeError(`khoảng nghỉ sạch không hợp lệ: ${JSON.stringify(every)}`);
  const last = recorded ?? 0;
  const due = Math.floor(passed / every) * every;
  const signal = due > 0 && due > last;
  return { signal, point: signal ? due : 0, due, every, mode, passed, recorded: last };
}
