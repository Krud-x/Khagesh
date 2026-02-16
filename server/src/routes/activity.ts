import { Router, Request, Response } from 'express';
import prisma from '../lib/prisma';
import { authMiddleware } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();
router.use(authMiddleware);

// GET /api/boards/:boardId/activity
router.get('/boards/:boardId/activity', async (req: Request, res: Response) => {
  const boardId = req.params.boardId as string;

  // Check membership
  const member = await prisma.boardMember.findUnique({
    where: { boardId_userId: { boardId, userId: req.user!.userId } },
  });
  if (!member) throw new AppError(403, 'Access denied');

  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string) || 20));
  const offset = (page - 1) * limit;

  const [activities, total] = await Promise.all([
    prisma.activity.findMany({
      where: { boardId },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip: offset,
      take: limit,
    }),
    prisma.activity.count({ where: { boardId } }),
  ]);

  res.json({ activities, total, page, totalPages: Math.ceil(total / limit) });
});

export default router;
