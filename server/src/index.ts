import 'express-async-errors';
import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { env } from './lib/env';
import { errorHandler } from './middleware/errorHandler';
import { initSocket } from './socket';

import authRoutes from './routes/auth';
import boardRoutes from './routes/boards';
import listRoutes from './routes/lists';
import taskRoutes from './routes/tasks';
import activityRoutes from './routes/activity';

const app = express();
const httpServer = createServer(app);

// Middleware
app.use(cors({ origin: env.CLIENT_URL, credentials: true }));
app.use(express.json());

// Health check (before auth-protected routes)
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/boards', boardRoutes);
app.use('/api', listRoutes);
app.use('/api', taskRoutes);
app.use('/api', activityRoutes);

// Error handler (must be last)
app.use(errorHandler);

// Initialize Socket.IO
initSocket(httpServer);

// Start server
httpServer.listen(env.PORT, () => {
  console.log(`Server running on http://localhost:${env.PORT}`);
});

export { app, httpServer };
