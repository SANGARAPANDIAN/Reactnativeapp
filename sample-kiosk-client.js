/**
 * Sample Kiosk Client for Billing System
 * This script demonstrates how each kiosk machine should poll for and process print jobs
 * Each kiosk only processes jobs assigned to its specific kiosk_id
 */

// Configuration - Each kiosk should have its own unique ID
const KIOSK_CONFIG = {
  // Change this for each kiosk machine
  KIOSK_ID: 'KIOSK_001', // Change to KIOSK_002, KIOSK_003, etc.
  KIOSK_NAME: 'Main Counter Kiosk', // Update accordingly
  POLL_INTERVAL: 5000, // Poll every 5 seconds
  SUPABASE_URL: 'your-supabase-url',
  SUPABASE_ANON_KEY: 'your-supabase-anon-key'
};

// Import Supabase client (you'll need to install @supabase/supabase-js)
// const { createClient } = require('@supabase/supabase-js');
// const supabase = createClient(KIOSK_CONFIG.SUPABASE_URL, KIOSK_CONFIG.SUPABASE_ANON_KEY);

class KioskPrintManager {
  constructor(kioskId, kioskName) {
    this.kioskId = kioskId;
    this.kioskName = kioskName;
    this.isPolling = false;
    this.pollInterval = null;
  }

  // Start polling for print jobs
  startPolling() {
    if (this.isPolling) {
      console.log('⚠️ Already polling for print jobs');
      return;
    }

    console.log(`🖨️ Starting print job polling for ${this.kioskName} (${this.kioskId})`);
    this.isPolling = true;

    this.pollInterval = setInterval(async () => {
      try {
        await this.checkForPrintJobs();
      } catch (error) {
        console.error('❌ Error checking for print jobs:', error);
      }
    }, KIOSK_CONFIG.POLL_INTERVAL);
  }

  // Stop polling
  stopPolling() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
    this.isPolling = false;
    console.log(`🛑 Stopped polling for ${this.kioskName}`);
  }

  // Check for pending print jobs specific to this kiosk
  async checkForPrintJobs() {
    try {
      // In a real implementation, you would use the actual Supabase client
      console.log(`🔍 Checking for print jobs for kiosk ${this.kioskId}...`);
      
      // Simulated API call - replace with actual Supabase query
      const printJobs = await this.getPendingPrintJobs();
      
      if (printJobs.length > 0) {
        console.log(`📄 Found ${printJobs.length} pending print job(s)`);
        
        for (const job of printJobs) {
          await this.processPrintJob(job);
        }
      } else {
        // Optional: Comment out this line to reduce console noise
        // console.log('ℹ️ No pending print jobs');
      }
    } catch (error) {
      console.error('❌ Failed to check for print jobs:', error);
    }
  }

  // Get pending print jobs from database (mock implementation)
  async getPendingPrintJobs() {
    // In real implementation, this would be:
    /*
    const { data: printJobs, error } = await supabase
      .rpc('get_pending_print_jobs_for_kiosk', {
        p_kiosk_id: this.kioskId
      });

    if (error) throw error;
    return printJobs || [];
    */

    // Mock data for demonstration
    return [
      // Uncomment the following to simulate a print job
      /*
      {
        id: 1,
        user_id: 70,
        username: 'john_doe',
        orders_data: JSON.stringify([
          {
            order_id: 411,
            user_id: 70,
            order_status: 'PENDING',
            delivery_required: false,
            is_parcel: false,
            created_at: '2025-09-29T16:36:28.822',
            COD: false,
            rz_transaction_id: 'pay_RNUAREAAeNj21V',
            payment_status: 'success'
          }
        ]),
        created_at: new Date().toISOString()
      }
      */
    ];
  }

  // Process a single print job
  async processPrintJob(job) {
    try {
      console.log(`🖨️ Processing print job ${job.id} for user ${job.username}`);
      
      // Parse the orders data
      const orders = JSON.parse(job.orders_data);
      console.log(`📋 Printing ${orders.length} order(s)`);
      
      // Simulate bill generation and printing
      await this.generateAndPrintBill(job, orders);
      
      // Update job status to completed
      await this.updatePrintJobStatus(job.id, 'completed');
      
      console.log(`✅ Print job ${job.id} completed successfully`);
      
    } catch (error) {
      console.error(`❌ Failed to process print job ${job.id}:`, error);
      
      // Update job status to failed
      await this.updatePrintJobStatus(job.id, 'failed', error.message);
    }
  }

  // Generate and print the bill (mock implementation)
  async generateAndPrintBill(job, orders) {
    // Simulate bill generation time
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    console.log('📄 Bill generated successfully');
    console.log(`   Customer: ${job.username}`);
    console.log(`   Orders: ${orders.length}`);
    console.log(`   Total Orders Value: ${orders.map(o => o.order_id).join(', ')}`);
    console.log(`   Kiosk: ${this.kioskName}`);
    
    // Here you would integrate with your actual printer
    // For example: await this.printToPrinter(billContent);
    
    console.log('🖨️ Bill sent to printer');
  }

  // Update print job status in database
  async updatePrintJobStatus(jobId, status, errorMessage = null) {
    try {
      // In real implementation:
      /*
      const updateData = {
        status: status,
        updated_at: new Date().toISOString(),
      };

      if (errorMessage) {
        updateData.error_message = errorMessage;
      }

      const { error } = await supabase
        .from('print_jobs')
        .update(updateData)
        .eq('id', jobId);

      if (error) throw error;
      */
      
      console.log(`📝 Updated job ${jobId} status to: ${status}`);
      if (errorMessage) {
        console.log(`   Error: ${errorMessage}`);
      }
    } catch (error) {
      console.error(`❌ Failed to update job ${jobId} status:`, error);
    }
  }

  // Heartbeat to indicate kiosk is alive
  async sendHeartbeat() {
    try {
      // In real implementation:
      /*
      const { error } = await supabase
        .from('kiosk_machines')
        .update({ last_heartbeat: new Date().toISOString() })
        .eq('kiosk_id', this.kioskId);

      if (error) throw error;
      */
      
      console.log(`💓 Heartbeat sent for ${this.kioskId}`);
    } catch (error) {
      console.error('❌ Failed to send heartbeat:', error);
    }
  }
}

// Usage example
const kioskManager = new KioskPrintManager(
  KIOSK_CONFIG.KIOSK_ID,
  KIOSK_CONFIG.KIOSK_NAME
);

// Start the kiosk manager
console.log(`🚀 Starting ${KIOSK_CONFIG.KIOSK_NAME} Print Manager`);
console.log(`📍 Kiosk ID: ${KIOSK_CONFIG.KIOSK_ID}`);
console.log('=' .repeat(60));

// Start polling for print jobs
kioskManager.startPolling();

// Send heartbeat every minute
setInterval(() => {
  kioskManager.sendHeartbeat();
}, 60000);

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down kiosk manager...');
  kioskManager.stopPolling();
  process.exit(0);
});

console.log('✅ Kiosk manager is running...');
console.log('Press Ctrl+C to stop');

module.exports = KioskPrintManager;