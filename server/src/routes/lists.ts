import { Router, Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { authMiddleware } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { logActivity } from '../services/activity';
import { getIO } from '../socket';

const router = Router();
router.use(authMiddleware);

const createListSchema = z.object({
  title: z.string().min(1).max(100),
});

const updateListSchema = z.object({
  title: z.string().min(1).max(100).optional(),
  position: z.number().optional(),
});

async function checkBoardAccess(boardId: string, userId: string) {
  const member = await prisma.boardMember.findUnique({
    where: { boardId_userId: { boardId, userId } },
  });
  if (!member) throw new AppError(403, 'Access denied');
}

// POST /api/boards/:boardId/lists
router.post('/boards/:boardId/lists', async (req: Request, res: Response) => {
  const boardId = req.params.boardId as string;
  await checkBoardAccess(boardId, req.user!.userId);

  const parsed = createListSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, parsed.error.errors[0].message);

  // Get max position to append at end
  const maxPos = await prisma.list.aggregate({
    where: { boardId },
    _max: { position: true },
  });
  const position = (maxPos._max.position ?? 0) + 1;

  const list = await prisma.list.create({
    data: { title: parsed.data.title, position, boardId },
    include: { tasks: true },
  });

  await logActivity({
    action: 'created',
    entityType: 'list',
    entityId: list.id,
    metadata: { title: list.title },
    userId: req.user!.userId,
    boardId,
  });

  try {
    const io = getIO();
    io.to(`board:${boardId}`).emit('list:created', list);
  } catch {}

  res.status(201).json(list);
});

// PUT /api/lists/:id
router.put('/lists/:id', async (req: Request, res: Response) => {
  const listId = req.params.id as string;
  const list = await prisma.list.findUnique({ where: { id: listId } });
  if (!list) throw new AppError(404, 'List not found');

  await checkBoardAccess(list.boardId, req.user!.userId);

  const parsed = updateListSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, parsed.error.errors[0].message);

  const updated = await prisma.list.update({
    where: { id: listId },
    data: {
      ...(parsed.data.title !== undefined && { title: parsed.data.title }),
      ...(parsed.data.position !== undefined && { position: parsed.data.position }),
    },
    include: {
      tasks: {
        orderBy: { position: 'asc' },
        include: {
          assignee: { select: { id: true, name: true, email: true } },
        },
      },
    },
  });

  await logActivity({
    action: 'updated',
    entityType: 'list',
    entityId: list.id,
    metadata: { title: updated.title },
    userId: req.user!.userId,
    boardId: list.boardId,
  });

  try {
    const io = getIO();
    io.to(`board:${list.boardId}`).emit('list:updated', updated);
  } catch {}

  res.json(updated);
});

// DELETE /api/lists/:id
router.delete('/lists/:id', async (req: Request, res: Response) => {
  const listId = req.params.id as string;
  const list = await prisma.list.findUnique({ where: { id: listId } });
  if (!list) throw new AppError(404, 'List not found');

  await checkBoardAccess(list.boardId, req.user!.userId);

  await prisma.list.delete({ where: { id: listId } });

  await logActivity({
    action: 'deleted',
    entityType: 'list',
    entityId: list.id,
    metadata: { title: list.title },
    userId: req.user!.userId,
    boardId: list.boardId,
  });

  try {
    const io = getIO();
    io.to(`board:${list.boardId}`).emit('list:deleted', { id: list.id });
  } catch {}

  res.json({ message: 'List deleted' });
});

export default router;
