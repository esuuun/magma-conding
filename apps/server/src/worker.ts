import { seedDatabase } from './db/seed.js';
import { startWorkerLoops } from './services/workerEngine.js';

seedDatabase();
console.log('GARIS v2 Worker started');
startWorkerLoops();
