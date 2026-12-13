function nextEmployeeIdFrom(employeeIds) {
  const highestNumber = employeeIds.reduce((highest, employeeId) => {
    const match = /^MC-(\d+)$/i.exec(employeeId);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);

  return `MC-${String(highestNumber + 1).padStart(3, '0')}`;
}

function temporaryPassword(name, employeeId) {
  const namePrefix = name
    .normalize('NFKD')
    .replace(/[^a-z]/gi, '')
    .slice(0, 4)
    .toLowerCase() || 'cafe';
  const idNumber = /^MC-(\d+)$/i.exec(employeeId);
  if (!idNumber) throw new Error('Cannot create a temporary password from an invalid employee ID.');
  return `${namePrefix}${idNumber[1].padStart(3, '0')}`;
}

module.exports = { nextEmployeeIdFrom, temporaryPassword };
