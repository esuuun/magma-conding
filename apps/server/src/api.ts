import { app } from './app.js';
import { config } from './config.js';
import { startWorkerLoops } from './services/workerEngine.js';

app.listen(config.PORT, () => {
  console.log(`GARIS v2 API listening on http://localhost:${config.PORT}`);
  if (config.EMBED_WORKER) {
    startWorkerLoops();
  }
});
