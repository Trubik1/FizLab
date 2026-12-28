/** A snapshot of recorded virtual readings, not a certificate of a real experiment. */
export function measurementCsv(headers: readonly string[], rows: readonly (readonly string[])[], context?: string): string | null {
  const valid = rows.filter(row => row.length === headers.length && row.some(cell => cell.trim() !== ''));
  if (!headers.length || !valid.length) return null;
  const cell = (value: string): string => {
    let v = value.trim();
    // Russian-language Excel expects decimal commas and semicolon separators.
    if (/^[+−-]?\d+(?:[.,]\d+)?$/.test(v)) v = v.replace('−', '-').replace('.', ',');
    // Keep literal text from ever becoming a spreadsheet formula.
    else if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;
    return /[;"\r\n]/.test(v) ? '"' + v.replaceAll('"', '""') + '"' : v;
  };
  const labels = [...headers, 'Источник', ...(context ? ['Условия опыта'] : [])];
  const data = valid.map(row => [...row, 'Виртуальная модель ФизЛаб', ...(context ? [context] : [])]);
  return '\uFEFF' + [labels, ...data].map(row => row.map(cell).join(';')).join('\r\n') + '\r\n';
}
