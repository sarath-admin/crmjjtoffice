const { createBackup } = require('./db');

const info = createBackup();
console.log(`Database backup created: ${info.fullPath} (${info.sizeBytes} bytes) at ${info.createdAt}`);

