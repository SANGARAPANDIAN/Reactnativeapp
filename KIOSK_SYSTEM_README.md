# Secure Kiosk-Specific Bill Printing System

This document outlines the implementation of a secure, kiosk-specific bill printing system that addresses the following requirements:

1. **Kiosk-Specific Printing**: Bills print only on the machine that was scanned
2. **Security**: Prevent students from sending fake data or printing unauthorized bills
3. **Audit Trail**: Complete logging of all print activities
4. **Scalability**: Support for multiple kiosk machines (currently 6)

## 🔧 System Architecture

### Database Changes

1. **New `kiosk_machines` Table**:
   - Manages registered kiosk machines
   - Tracks which kiosks are active
   - Stores location and heartbeat information

2. **Enhanced `print_jobs` Table**:
   - Added `kiosk_id` column for routing
   - Re-enabled Row Level Security (RLS)
   - Added audit trail functionality

3. **Security Policies**:
   - Users can only create print jobs for their own orders
   - Kiosk validation prevents invalid routing
   - Order validation ensures only legitimate bills are printed

### Mobile App Changes

1. **QR Code Enhancement**:
   - Each QR code now contains a specific `kiosk_id`
   - QR scanning validates kiosk before processing
   - Error handling for invalid/inactive kiosks

2. **API Security**:
   - Server-side validation of all print requests
   - User authentication verification
   - Order ownership validation

## 🖨️ Kiosk Configuration

### Current Kiosk Setup

| Kiosk ID | Name | Location |
|----------|------|----------|
| KIOSK_001 | Main Counter Kiosk | Main Counter Area |
| KIOSK_002 | Cafeteria Kiosk 1 | Cafeteria Hall A |
| KIOSK_003 | Cafeteria Kiosk 2 | Cafeteria Hall B |
| KIOSK_004 | Library Kiosk | Library Food Court |
| KIOSK_005 | Hostel Kiosk | Hostel Block A |
| KIOSK_006 | Sports Complex Kiosk | Sports Complex Canteen |

### QR Code Generation

Each kiosk has a unique QR code containing:
```json
{
  "type": "billing_kiosk",
  "action": "print_today_bills",
  "kiosk_id": "KIOSK_001",
  "kiosk_name": "Main Counter Kiosk",
  "timestamp": "2025-09-29T16:00:00.000Z"
}
```

## 🔒 Security Features

### Row Level Security (RLS) Policies

1. **Secure Insert Policy**:
   - Validates user_id belongs to a real user
   - Ensures kiosk_id exists and is active
   - Prevents fake user insertion

2. **Secure Select Policy**:
   - Users can only view their own print jobs
   - Prevents data leakage between users

3. **Secure Update Policy**:
   - Only allows status updates (for kiosk completion)
   - Prevents tampering with order data

4. **No Delete Policy**:
   - Maintains complete audit trail
   - Prevents evidence deletion

### Validation Functions

1. **`validate_user_print_request()`**:
   - Verifies all orders belong to the requesting user
   - Ensures orders are paid and pending
   - Restricts to today's orders only

2. **`get_pending_print_jobs_for_kiosk()`**:
   - Kiosk-specific job retrieval
   - Ordered by creation time
   - Security through database functions

## 📱 How It Works

### Student Workflow

1. **Order Food**: Student places and pays for order through mobile app
2. **Visit Kiosk**: Student goes to any of the 6 kiosk locations
3. **Scan QR**: Student scans the QR code near the desired kiosk
4. **Validation**: System validates student, orders, and kiosk
5. **Print Bill**: Bill prints ONLY on the scanned kiosk machine
6. **Collect Order**: Student presents printed bill to collect food

### Kiosk Machine Workflow

1. **Polling**: Each kiosk polls for jobs assigned to its `kiosk_id`
2. **Processing**: Kiosk processes only its assigned print jobs
3. **Printing**: Bill is printed with order details
4. **Status Update**: Kiosk reports completion back to database
5. **Heartbeat**: Regular status updates to show kiosk is online

## 🚀 Implementation Steps

### 1. Database Migration
```bash
# Run the migration script
psql -d your_database -f backend/migrations/004_secure_kiosk_system.sql
```

### 2. Generate QR Codes
```bash
# Generate QR codes for all kiosks
node generate-kiosk-qr-codes.js
```

### 3. Deploy Mobile App
- Updated QR scanning with kiosk validation
- Enhanced security policies
- Improved error handling

### 4. Configure Kiosk Machines
- Install kiosk client software on each machine
- Configure unique kiosk_id for each machine
- Set up printer integration

## 🔍 Monitoring & Audit

### Print Job Audit Trail

The system maintains complete audit logs in `print_jobs_audit` table:
- When print jobs are created
- Status changes (pending → completed/failed)
- User and kiosk information
- Timestamps for all activities

### Kiosk Monitoring

- **Heartbeat Tracking**: Monitor which kiosks are online
- **Print Statistics**: Track print volumes per kiosk
- **Error Logging**: Failed print jobs with error messages
- **Performance Metrics**: Print job processing times

## 🛡️ Security Benefits

1. **Prevents Fake Orders**: RLS policies ensure only valid user orders can be printed
2. **Kiosk-Specific Routing**: Bills can't print on wrong machines
3. **Audit Trail**: Complete logging prevents tampering
4. **User Isolation**: Students can only print their own orders
5. **Kiosk Validation**: Invalid kiosks are rejected
6. **Data Integrity**: Order data filtering prevents system crashes

## 📋 Testing

### Test Scenarios

1. **Valid Order**: Student with paid orders scans correct kiosk QR
2. **Invalid Kiosk**: Student scans QR from inactive kiosk
3. **No Orders**: Student with no pending orders scans QR
4. **Wrong User**: Attempt to print another user's orders (should fail)
5. **Expired Orders**: Attempt to print old orders (should fail)

### Security Tests

1. **SQL Injection**: Attempt to inject malicious data (should be blocked)
2. **Fake User ID**: Try to print with invalid user_id (should fail)
3. **Data Tampering**: Modify order amounts or details (should be prevented)
4. **Cross-User Access**: Access another user's print jobs (should be denied)

## 🔧 Maintenance

### Adding New Kiosks

1. Insert new kiosk into `kiosk_machines` table
2. Generate new QR code with unique kiosk_id
3. Configure kiosk client software
4. Test end-to-end printing workflow

### Kiosk Management

```sql
-- Disable a kiosk
UPDATE kiosk_machines SET is_active = false WHERE kiosk_id = 'KIOSK_001';

-- Check kiosk status
SELECT * FROM kiosk_machines ORDER BY kiosk_name;

-- View print job statistics
SELECT 
  kiosk_id,
  COUNT(*) as total_jobs,
  COUNT(*) FILTER (WHERE status = 'completed') as completed,
  COUNT(*) FILTER (WHERE status = 'failed') as failed
FROM print_jobs 
WHERE created_at >= CURRENT_DATE
GROUP BY kiosk_id;
```

## 📞 Support

For technical issues or questions:
1. Check audit logs in `print_jobs_audit` table
2. Verify kiosk heartbeat status
3. Review RLS policy compliance
4. Test with sample QR codes

The system is designed to be secure, auditable, and maintainable while providing a smooth user experience for students and reliable operation for kiosk machines.