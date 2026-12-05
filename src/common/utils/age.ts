const SEOUL_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** 한국 날짜 기준 오늘 (YYYY-MM-DD) */
export const todayInSeoul = (now = new Date()): string => SEOUL_DATE.format(now);

/** 만 나이. birthDate는 YYYY-MM-DD, 기준일은 한국 날짜 */
export const getAge = (birthDate: string, now = new Date()): number => {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [ty, tm, td] = todayInSeoul(now).split('-').map(Number);
  const beforeBirthday = tm < bm || (tm === bm && td < bd);
  return ty - by - (beforeBirthday ? 1 : 0);
};
