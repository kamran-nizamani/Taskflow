import { useEffect, useState } from 'react';
import { localDateKey, localDayCheckDelay } from './dates.js';

export function useLocalToday() {
  const [today, setToday] = useState(() => localDateKey(new Date()));
  useEffect(() => {
    let timer;
    function refresh() {
      clearTimeout(timer);
      const now = new Date();
      setToday(localDateKey(now));
      timer = setTimeout(refresh, localDayCheckDelay(now));
    }
    refresh();
    // Browser background throttling/sleep can delay timers. Re-read the
    // clock immediately when the user returns, without writing any tasks.
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return today;
}
