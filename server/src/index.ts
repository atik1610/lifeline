import dotenv from 'dotenv';
import { configureMongoDns } from './configure-mongo-dns.js';

dotenv.config();

// Must run before app imports Better Auth / the MongoDB adapter.
configureMongoDns();

const { default: app } = await import('./app.js');

const port = Number(process.env.PORT || 4000);
app.listen(port, () => {
  console.info(`Lifeline API is running on http://localhost:${port}`);
});
