import 'express-async-errors';
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';
import boardRoutes from './boards';
import { errorHandler } from '../middleware/errorHandler';

jest.mock('../lib/prisma', () => {
  const mockPrisma = {
    board: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
    },
    boardMember: {
      create: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
    activity: {
      create: jest.fn(),
    },
  };
  return { __esModule: true, default: mockPrisma };
});

jest.mock('../socket', () => ({
  getIO: jest.fn(() => ({
    to: jest.fn(() => ({ emit: jest.fn() })),
  })),
}));

import prisma from '../lib/prisma';

const app = express();
app.use(express.json());
app.use('/api/boards', boardRoutes);
app.use(errorHandler);

const testUser = { userId: 'user-1', email: 'test@test.com' };
const token = jwt.sign(testUser, process.env.JWT_SECRET || 'dev-secret');

describe('Board Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.activity.create as jest.Mock).mockResolvedValue({
      id: 'act-1',
      user: { id: 'user-1', name: 'Test', email: 'test@test.com' },
    });
  });

  describe('GET /api/boards', () => {
    it('should return paginated boards', async () => {
      (prisma.board.findMany as jest.Mock).mockResolvedValue([
        { id: 'b1', title: 'Board 1', members: [], owner: { id: 'user-1', name: 'Test', email: 'test@test.com' } },
      ]);
      (prisma.board.count as jest.Mock).mockResolvedValue(1);

      const res = await request(app)
        .get('/api/boards')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('boards');
      expect(res.body).toHaveProperty('total');
      expect(res.body).toHaveProperty('page');
    });

    it('should return 401 without token', async () => {
      const res = await request(app).get('/api/boards');
      expect(res.status).toBe(401);
    });
  });

  describe('POST /api/boards', () => {
    it('should create a board', async () => {
      (prisma.board.create as jest.Mock).mockResolvedValue({
        id: 'b1',
        title: 'New Board',
        ownerId: 'user-1',
        owner: { id: 'user-1', name: 'Test', email: 'test@test.com' },
        members: [{ userId: 'user-1', role: 'owner', user: { id: 'user-1', name: 'Test', email: 'test@test.com' } }],
      });

      const res = await request(app)
        .post('/api/boards')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: 'New Board' });

      expect(res.status).toBe(201);
      expect(res.body.title).toBe('New Board');
    });

    it('should return 400 for empty title', async () => {
      const res = await request(app)
        .post('/api/boards')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: '' });

      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/boards/:id', () => {
    it('should return board with lists and tasks', async () => {
      (prisma.board.findUnique as jest.Mock).mockResolvedValue({
        id: 'b1',
        title: 'Board 1',
        members: [{ userId: 'user-1' }],
        lists: [],
        owner: { id: 'user-1', name: 'Test', email: 'test@test.com' },
      });

      const res = await request(app)
        .get('/api/boards/b1')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.title).toBe('Board 1');
    });

    it('should return 403 for non-member', async () => {
      (prisma.board.findUnique as jest.Mock).mockResolvedValue({
        id: 'b1',
        title: 'Board 1',
        members: [{ userId: 'other-user' }],
        lists: [],
      });

      const res = await request(app)
        .get('/api/boards/b1')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(403);
    });

    it('should return 404 for non-existent board', async () => {
      (prisma.board.findUnique as jest.Mock).mockResolvedValue(null);

      const res = await request(app)
        .get('/api/boards/nonexistent')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(404);
    });
  });

  describe('DELETE /api/boards/:id', () => {
    it('should delete board if owner', async () => {
      (prisma.board.findUnique as jest.Mock).mockResolvedValue({
        id: 'b1',
        ownerId: 'user-1',
        members: [{ userId: 'user-1' }],
      });
      (prisma.board.delete as jest.Mock).mockResolvedValue({});

      const res = await request(app)
        .delete('/api/boards/b1')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
    });

    it('should return 403 if not owner', async () => {
      (prisma.board.findUnique as jest.Mock).mockResolvedValue({
        id: 'b1',
        ownerId: 'other-user',
        members: [{ userId: 'user-1' }],
      });

      const res = await request(app)
        .delete('/api/boards/b1')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(403);
    });
  });
});
