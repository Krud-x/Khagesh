import { Router, Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { authMiddleware } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { logActivity } from '../services/activity';
import { getIO } from '../socket';

const router = Router();
router.use(authMiddleware);

const createTaskSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().optional(),
});

const updateTaskSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().nullable().optional(),
  assigneeId: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
});

const moveTaskSchema = z.object({
  listId: z.string(),
  position: z.number(),
});

async function getBoardIdFromList(listId: string): Promise<string> {
  const list = await prisma.list.findUnique({ where: { id: listId }, select: { boardId: true } });
  if (!list) throw new AppError(404, 'List not found');
  return list.boardId;
}

async function checkBoardAccess(boardId: string, userId: string) {
  const member = await prisma.boardMember.findUnique({
    where: { boardId_userId: { boardId, userId } },
  });
  if (!member) throw new AppError(403, 'Access denied');
}

// POST /api/lists/:listId/tasks
router.post('/lists/:listId/tasks', async (req: Request, res: Response) => {
  const listId = req.params.listId as string;
  const boardId = await getBoardIdFromList(listId);
  await checkBoardAccess(boardId, req.user!.userId);

  const parsed = createTaskSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, parsed.error.errors[0].message);

  const maxPos = await prisma.task.aggregate({
    where: { listId },
    _max: { position: true },
  });
  const position = (maxPos._max.position ?? 0) + 1;

  const task = await prisma.task.create({
    data: {
      title: parsed.data.title,
      description: parsed.data.description,
      position,
      listId,
    },
    include: {
      assignee: { select: { id: true, name: true, email: true } },
    },
  });

  await logActivity({
    action: 'created',
    entityType: 'task',
    entityId: task.id,
    metadata: { title: task.title, listId },
    userId: req.user!.userId,
    boardId,
  });

  try {
    const io = getIO();
    io.to(`board:${boardId}`).emit('task:created', task);
  } catch {}

  res.status(201).json(task);
});

// PUT /api/tasks/:id
router.put('/tasks/:id', async (req: Request, res: Response) => {
  const taskId = req.params.id as string;
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: { list: { select: { boardId: true } } },
  });
  if (!task) throw new AppError(404, 'Task not found');

  await checkBoardAccess(task.list.boardId, req.user!.userId);

  const parsed = updateTaskSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, parsed.error.errors[0].message);

  const updateData: Record<string, unknown> = {};
  if (parsed.data.title !== undefined) updateData.title = parsed.data.title;
  if (parsed.data.description !== undefined) updateData.description = parsed.data.description;
  if (parsed.data.assigneeId !== undefined) updateData.assigneeId = parsed.data.assigneeId;
  if (parsed.data.dueDate !== undefined) {
    updateData.dueDate = parsed.data.dueDate ? new Date(parsed.data.dueDate) : null;
  }

  const updated = await prisma.task.update({
    where: { id: taskId },
    data: updateData,
    include: {
      assignee: { select: { id: true, name: true, email: true } },
    },
  });

  const action = parsed.data.assigneeId !== undefined ? 'assigned' : 'updated';
  await logActivity({
    action,
    entityType: 'task',
    entityId: task.id,
    metadata: { title: updated.title, changes: parsed.data },
    userId: req.user!.userId,
    boardId: task.list.boardId,
  });

  try {
    const io = getIO();
    io.to(`board:${task.list.boardId}`).emit('task:updated', updated);
  } catch {}

  res.json(updated);
});

// DELETE /api/tasks/:id
router.delete('/tasks/:id', async (req: Request, res: Response) => {
  const taskId = req.params.id as string;
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: { list: { select: { boardId: true } } },
  });
  if (!task) throw new AppError(404, 'Task not found');

  await checkBoardAccess(task.list.boardId, req.user!.userId);

  await prisma.task.delete({ where: { id: taskId } });

  await logActivity({
    action: 'deleted',
    entityType: 'task',
    entityId: task.id,
    metadata: { title: task.title },
    userId: req.user!.userId,
    boardId: task.list.boardId,
  });

  try {
    const io = getIO();
    io.to(`board:${task.list.boardId}`).emit('task:deleted', { id: task.id, listId: task.listId });
  } catch {}

  res.json({ message: 'Task deleted' });
});

// PUT /api/tasks/:id/move - drag and drop
router.put('/tasks/:id/move', async (req: Request, res: Response) => {
  const taskId = req.params.id as string;
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: { list: { select: { boardId: true } } },
  });
  if (!task) throw new AppError(404, 'Task not found');

  await checkBoardAccess(task.list.boardId, req.user!.userId);

  const parsed = moveTaskSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, parsed.error.errors[0].message);

  // Verify target list belongs to same board
  const targetList = await prisma.list.findUnique({ where: { id: parsed.data.listId } });
  if (!targetList) throw new AppError(404, 'Target list not found');
  if (targetList.boardId !== task.list.boardId) {
    throw new AppError(400, 'Cannot move task to a different board');
  }

  const updated = await prisma.task.update({
    where: { id: taskId },
    data: {
      listId: parsed.data.listId,
      position: parsed.data.position,
    },
    include: {
      assignee: { select: { id: true, name: true, email: true } },
    },
  });

  await logActivity({
    action: 'moved',
    entityType: 'task',
    entityId: task.id,
    metadata: {
      title: task.title,
      fromListId: task.listId,
      toListId: parsed.data.listId,
    },
    userId: req.user!.userId,
    boardId: task.list.boardId,
  });

  try {
    const io = getIO();
    io.to(`board:${task.list.boardId}`).emit('task:moved', {
      task: updated,
      fromListId: task.listId,
      toListId: parsed.data.listId,
    });
  } catch {}

  res.json(updated);
});

// GET /api/boards/:boardId/tasks/search
router.get('/boards/:boardId/tasks/search', async (req: Request, res: Response) => {
  const boardId = req.params.boardId as string;
  await checkBoardAccess(boardId, req.user!.userId);

  const q = (req.query.q as string) || '';
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string) || 20));
  const offset = (page - 1) * limit;

  const where = {
    list: { boardId },
    ...(q && {
      OR: [
        { title: { contains: q, mode: 'insensitive' as const } },
        { description: { contains: q, mode: 'insensitive' as const } },
      ],
    }),
  };

  const [tasks, total] = await Promise.all([
    prisma.task.findMany({
      where,
      include: {
        assignee: { select: { id: true, name: true, email: true } },
        list: { select: { id: true, title: true } },
      },
      orderBy: { updatedAt: 'desc' },
      skip: offset,
      take: limit,
    }),
    prisma.task.count({ where }),
  ]);

  res.json({ tasks, total, page, totalPages: Math.ceil(total / limit) });
});

export default router;
