import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { x402 } from './x402.js';
import services from './routes/services.js';
import routing from './routes/route.js';
import ledger from './routes/ledger.js';

const app = new Hono();

app.use('*', logger());
app.use('*', cors());

// Apply x402 to paid routes
app.use('/api/services/register', x402);
app.use('/api/services/:id/rate', x402);
app.use('/api/route', x402);

// Mount routes
app.route('/', services);
app.route('/', routing);
app.route('/', ledger);

// Health check
app.get('/health', (c) => c.json({ status: 'ok', agent: 'mercurius' }));

const port = parseInt(process.env.PORT_API || '3000');

export default {
  port,
  fetch: app.fetch,
};

console.log(`Mercurius server running on port ${port}`);
