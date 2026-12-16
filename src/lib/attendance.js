const minutes = (a, b) => Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000));

export function shiftWindow(shift, date) {
  const startTime = shift?.start_time || "09:00";
  const endTime = shift?.end_time || "18:00";
  const start = new Date(`${date}T${startTime}:00`);
  const end = new Date(`${date}T${endTime}:00`);
  if (end <= start) end.setDate(end.getDate() + 1);
  return { start, end };
}

export function evaluateAttendance({ shift, date, checkIn, checkOut }) {
  const grace = Number(shift?.grace_minutes ?? 15);
  const breakMinutes = Number(shift?.break_minutes ?? 60);
  const { start, end } = shiftWindow(shift, date);

  const lateMinutes = checkIn
    ? Math.max(0, Math.round((new Date(checkIn).getTime() - (start.getTime() + grace * 60000)) / 60000))
    : 0;
  const earlyDepartureMinutes = checkOut
    ? Math.max(0, Math.round((end.getTime() - new Date(checkOut).getTime()) / 60000))
    : 0;
  const workedMinutes = checkIn && checkOut ? Math.max(0, minutes(checkIn, checkOut) - breakMinutes) : 0;
  const shiftMinutes = Math.max(0, minutes(start, end) - breakMinutes);
  const overtimeMinutes = Math.max(0, workedMinutes - shiftMinutes);

  let status = "Present";
  if (lateMinutes > 0) status = "Late";
  if (checkIn && checkOut && workedMinutes > 0 && workedMinutes < shiftMinutes / 2) status = "Half Day";

  return { lateMinutes, earlyDepartureMinutes, workedMinutes, overtimeMinutes, status };
}

export function combineDateTime(date, time) {
  if (!date || !time) return null;
  const value = new Date(`${date}T${time}:00`);
  return Number.isNaN(value.getTime()) ? null : value.toISOString();
}