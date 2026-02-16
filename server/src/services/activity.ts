import { Prisma } from '@prisma/client';
import prisma from '../lib/prisma';
import { getIO } from '../socket';

interface LogActivityParams {
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
  userId: string;
  boardId: string;
}

export async function logActivity(params: LogActivityParams) {
  const activity = await prisma.activity.create({
    data: {
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      metadata: (params.metadata || {}) as Prisma.InputJsonValue,
      userId: params.userId,
      boardId: params.boardId,
    },
    include: {
      user: { select: { id: true, name: true, email: true } },
    },
  });

  // Broadcast activity to all connected users on this board
  try {
    const io = getIO();
    io.to(`board:${params.boardId}`).emit('activity:new', activity);
  } catch {
    // Socket.IO not initialized yet (during tests, etc.)
  }

  return activity;
}
