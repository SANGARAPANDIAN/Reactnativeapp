/**
 * QR Code Generator for Kiosk Machines
 * This script generates QR codes for each billing kiosk machine
 * Each QR code is specific to one kiosk and will route print jobs only to that machine
 */

// QR code data generator function
function generateKioskQRData(kioskId, kioskName) {
  const qrData = {
    type: 'billing_kiosk',
    action: 'print_today_bills',
    kiosk_id: kioskId,
    kiosk_name: kioskName,
    timestamp: new Date().toISOString(),
  };
  
  return JSON.stringify(qrData);
}

// Kiosk configuration (adjust these based on your actual setup)
const kiosks = [
  { id: 'KIOSK_001', name: 'Main Counter Kiosk', location: 'Main Counter Area' },
  { id: 'KIOSK_002', name: 'Cafeteria Kiosk 1', location: 'Cafeteria Hall A' },
  { id: 'KIOSK_003', name: 'Cafeteria Kiosk 2', location: 'Cafeteria Hall B' },
  { id: 'KIOSK_004', name: 'Library Kiosk', location: 'Library Food Court' },
  { id: 'KIOSK_005', name: 'Hostel Kiosk', location: 'Hostel Block A' },
  { id: 'KIOSK_006', name: 'Sports Complex Kiosk', location: 'Sports Complex Canteen' }
];

// Generate QR codes for all kiosks
console.log('🖨️ Kiosk-Specific QR Code Data:');
console.log('=' .repeat(80));

kiosks.forEach((kiosk, index) => {
  const qrData = generateKioskQRData(kiosk.id, kiosk.name);
  
  console.log(`\n${index + 1}. ${kiosk.name} (${kiosk.id})`);
  console.log(`   Location: ${kiosk.location}`);
  console.log(`   QR Data: ${qrData}`);
  console.log('   -'.repeat(60));
});

console.log('\n📝 Instructions:');
console.log('1. Use the QR data strings above to generate QR codes');
console.log('2. Print each QR code and label it with the kiosk name');
console.log('3. Place each QR code near its corresponding kiosk machine');
console.log('4. Students scan the QR near the kiosk where they want their bill printed');
console.log('5. Bills will only print on the specific scanned kiosk');

console.log('\n🔧 Technical Details:');
console.log('- Each QR contains a unique kiosk_id');
console.log('- Print jobs are routed only to the specified kiosk');
console.log('- Database enforces kiosk validation and security');
console.log('- RLS policies prevent fake data injection');

// Example usage in mobile app
console.log('\n📱 Mobile App Integration:');
console.log('When a student scans a QR code, the app will:');
console.log('1. Extract kiosk_id from the QR data');
console.log('2. Validate the kiosk exists and is active');
console.log('3. Create a print job with the specific kiosk_id');
console.log('4. Only that kiosk will receive and print the bill');

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    generateKioskQRData,
    kiosks
  };
}