// Simple timezone test without imports
console.log('🕐 Testing current IST time calculation...');

// Simple IST calculation
const getSimpleISTDate = () => {
  const now = new Date();
  const utcTime = now.getTime() + (now.getTimezoneOffset() * 60000);
  const istOffset = 5.5; // IST is UTC+5:30
  const istTime = new Date(utcTime + (istOffset * 3600000));
  return istTime;
};

const isAfter530PMSimple = () => {
  const istDate = getSimpleISTDate();
  const currentHour = istDate.getHours();
  const currentMinute = istDate.getMinutes();
  const currentTimeInMinutes = currentHour * 60 + currentMinute;
  const cutoffTime = 17 * 60 + 30; // 5:30 PM in minutes
  return currentTimeInMinutes >= cutoffTime;
};

const istTime = getSimpleISTDate();
const codAvailable = isAfter530PMSimple();

console.log('📅 Current IST:', {
  date: istTime,
  dateString: istTime.toString(),
  hours: istTime.getHours(),
  minutes: istTime.getMinutes(),
  timeString: `${istTime.getHours()}:${istTime.getMinutes().toString().padStart(2, '0')}`,
  isValid: istTime instanceof Date && !isNaN(istTime),
  codAvailable,
  isAfter530PM: codAvailable
});

console.log('✅ Simple timezone test completed');
