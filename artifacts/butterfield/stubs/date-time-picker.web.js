const React = require('react');
module.exports = function BrowserDateTimePicker({ value, onChange, mode, minimumDate, maximumDate, disabled }) {
  const pad = n => String(n).padStart(2, '0');
  const formatDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const time = mode === 'time';
  return React.createElement('input', {
    type: time ? 'time' : 'date',
    'aria-label': time ? 'Choose time' : 'Choose date',
    value: time ? `${pad(value.getHours())}:${pad(value.getMinutes())}` : formatDate(value),
    min: minimumDate && !time ? formatDate(minimumDate) : undefined,
    max: maximumDate && !time ? formatDate(maximumDate) : undefined,
    disabled,
    style: { font: 'inherit', padding: 10, border: '1px solid #cbd5e1', borderRadius: 8 },
    onChange: e => {
      if (!e.target.value) return;
      const date = new Date(value);
      const parts = e.target.value.split(time ? ':' : '-').map(Number);
      if (time) date.setHours(parts[0], parts[1], 0, 0);
      else date.setFullYear(parts[0], parts[1] - 1, parts[2]);
      onChange?.({ type: 'set', nativeEvent: { timestamp: date.getTime(), utcOffset: -date.getTimezoneOffset() } }, date);
    },
  });
};
