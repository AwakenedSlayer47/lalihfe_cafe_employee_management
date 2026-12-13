function formatDuration(clockIn, clockOut) {
  const minutes = Math.max(0, Math.floor((new Date(clockOut) - new Date(clockIn)) / 60000));
  return formatDurationMinutes(minutes);
}

function formatDurationMinutes(minutes) {
  minutes = Math.max(0, Math.floor(minutes));
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  if (hours && remainingMinutes) return `${hours}hr ${remainingMinutes}min`;
  if (hours) return `${hours}hr`;
  return `${remainingMinutes}min`;
}

function getZonedDayBounds(date, timeZone) {
  const dateParts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(date);
  const part = (type) => Number(dateParts.find((item) => item.type === type).value);
  const year = part('year');
  const month = part('month');
  const day = part('day');
  const timePartsFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hourCycle: 'h23',
  });

  function midnightUtc(dayOffset) {
    const targetWallTime = Date.UTC(year, month - 1, day + dayOffset);
    let timestamp = targetWallTime;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const parts = timePartsFormatter.formatToParts(new Date(timestamp));
      const value = (type) => Number(parts.find((item) => item.type === type).value);
      const representedWallTime = Date.UTC(
        value('year'),
        value('month') - 1,
        value('day'),
        value('hour'),
        value('minute'),
        value('second')
      );
      const adjustment = targetWallTime - representedWallTime;
      timestamp += adjustment;
      if (adjustment === 0) break;
    }
    return timestamp;
  }

  return {
    start: midnightUtc(0),
    end: midnightUtc(1),
  };
}

function minutesWorkedOnDay(records, now, timeZone) {
  const { start, end } = getZonedDayBounds(now, timeZone);
  const nowTimestamp = now.getTime();
  const milliseconds = records.reduce((total, record) => {
    const shiftStart = new Date(record.clockIn).getTime();
    const shiftEnd = record.clockOut ? new Date(record.clockOut).getTime() : nowTimestamp;
    const overlapStart = Math.max(shiftStart, start);
    const overlapEnd = Math.min(shiftEnd, end, nowTimestamp);
    return total + Math.max(0, overlapEnd - overlapStart);
  }, 0);

  return Math.floor(milliseconds / 60000);
}

module.exports = { formatDuration, formatDurationMinutes, getZonedDayBounds, minutesWorkedOnDay };
