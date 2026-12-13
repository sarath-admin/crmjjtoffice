const { seedCoreSystem, seedSampleAgencyData, clearSampleData } = require('./seed');

const arg = process.argv[2];
if (arg === '--clear') {
  clearSampleData();
  console.log('Cleared all sample data (is_sample = 1). Core services and staff accounts preserved.');
} else {
  seedCoreSystem();
  seedSampleAgencyData();
  console.log('Seeded JewelJothi CRM core services and sample agency data.');
}

