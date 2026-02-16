import { Router, Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { authMiddleware } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { logActivity } from '../services/activity';

const router = Router();
router.use(authMiddleware);

const createBoardSchema = z.object({
  title: z.string().min(1).max(100),
});

// GET /api/boards - list user's boards (paginated)
router.get('/', async (req: Request, res: Response) => {
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string) || 20));
  const offset = (page - 1) * limit;

  const where = {
    members: { some: { userId: req.user!.userId } },
  };

  const [boards, total] = await Promise.all([
    prisma.board.findMany({
      where,
      include: {
        owner: { select: { id: true, name: true, email: true } },
        members: {
          include: { user: { select: { id: true, name: true, email: true } } },
        },
        _count: { select: { lists: true } },
      },
      orderBy: { updatedAt: 'desc' },
      skip: offset,
      take: limit,
    }),
    prisma.board.count({ where }),
  ]);

  res.json({ boards, total, page, totalPages: Math.ceil(total / limit) });
});

// POST /api/boards - create board
router.post('/', async (req: Request, res: Response) => {
  const parsed = createBoardSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, parsed.error.errors[0].message);
  }

  const board = await prisma.board.create({
    data: {
      title: parsed.data.title,
      ownerId: req.user!.userId,
      members: {
        create: { userId: req.user!.userId, role: 'owner' },
      },
    },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      members: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
    },
  });

  await logActivity({
    action: 'created',
    entityType: 'board',
    entityId: board.id,
    metadata: { title: board.title },
    userId: req.user!.userId,
    boardId: board.id,
  });

  res.status(201).json(board);
});

// GET /api/boards/:id - get board with all lists, tasks, and members
router.get('/:id', async (req: Request, res: Response) => {
  const boardId = req.params.id as string;
  const board = await prisma.board.findUnique({
    where: { id: boardId },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      members: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
      lists: {
        orderBy: { position: 'asc' },
        include: {
          tasks: {
            orderBy: { position: 'asc' },
            include: {
              assignee: { select: { id: true, name: true, email: true } },
            },
          },
        },
      },
    },
  });

  if (!board) {
    throw new AppError(404, 'Board not found');
  }

  // Check membership
  const isMember = board.members.some((m) => m.userId === req.user!.userId);
  if (!isMember) {
    throw new AppError(403, 'Access denied');
  }

  res.json(board);
});

// PUT /api/boards/:id - update board
router.put('/:id', async (req: Request, res: Response) => {
  const boardId = req.params.id as string;
  const parsed = createBoardSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, parsed.error.errors[0].message);
  }

  const board = await prisma.board.findUnique({
    where: { id: boardId },
    include: { members: true },
  });

  if (!board) throw new AppError(404, 'Board not found');
  if (!board.members.some((m) => m.userId === req.user!.userId)) {
    throw new AppError(403, 'Access denied');
  }

  const updated = await prisma.board.update({
    where: { id: boardId },
    data: { title: parsed.data.title },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      members: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
    },
  });

  await logActivity({
    action: 'updated',
    entityType: 'board',
    entityId: board.id,
    metadata: { title: parsed.data.title },
    userId: req.user!.userId,
    boardId: board.id,
  });

  res.json(updated);
});

// DELETE /api/boards/:id
router.delete('/:id', async (req: Request, res: Response) => {
  const boardId = req.params.id as string;
  const board = await prisma.board.findUnique({
    where: { id: boardId },
    include: { members: true },
  });

  if (!board) throw new AppError(404, 'Board not found');
  if (board.ownerId !== req.user!.userId) {
    throw new AppError(403, 'Only the board owner can delete it');
  }

  await prisma.board.delete({ where: { id: boardId } });
  res.json({ message: 'Board deleted' });
});

// POST /api/boards/:id/members - add member
router.post('/:id/members', async (req: Request, res: Response) => {
  const boardId = req.params.id as string;
  const { email } = req.body;
  if (!email) throw new AppError(400, 'Email is required');

  const board = await prisma.board.findUnique({
    where: { id: boardId },
    include: { members: true },
  });

  if (!board) throw new AppError(404, 'Board not found');
  if (!board.members.some((m) => m.userId === req.user!.userId)) {
    throw new AppError(403, 'Access denied');
  }

  const userToAdd = await prisma.user.findUnique({ where: { email } });
  if (!userToAdd) throw new AppError(404, 'User not found');

  if (board.members.some((m) => m.userId === userToAdd.id)) {
    throw new AppError(409, 'User is already a member');
  }

  const member = await prisma.boardMember.create({
    data: { boardId: board.id, userId: userToAdd.id, role: 'member' },
    include: { user: { select: { id: true, name: true, email: true } } },
  });

  await logActivity({
    action: 'member_added',
    entityType: 'member',
    entityId: userToAdd.id,
    metadata: { memberName: userToAdd.name, memberEmail: userToAdd.email },
    userId: req.user!.userId,
    boardId: board.id,
  });

  // Emit socket event
  try {
    const { getIO } = require('../socket');
    const io = getIO();
    io.to(`board:${board.id}`).emit('member:added', member);
  } catch {}

  res.status(201).json(member);
});

export default router;
