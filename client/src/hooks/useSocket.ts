import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { useBoardStore } from '../store/boardStore';

export function useSocket(boardId: string | undefined) {
  const socketRef = useRef<Socket | null>(null);
  const {
    handleTaskCreated,
    handleTaskUpdated,
    handleTaskDeleted,
    handleTaskMoved,
    handleListCreated,
    handleListUpdated,
    handleListDeleted,
    handleActivityNew,
  } = useBoardStore();

  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    if (!token || !boardId) return;

    const socket = io('/', {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('board:join', boardId);
    });

    socket.on('task:created', handleTaskCreated);
    socket.on('task:updated', handleTaskUpdated);
    socket.on('task:deleted', handleTaskDeleted);
    socket.on('task:moved', handleTaskMoved);
    socket.on('list:created', handleListCreated);
    socket.on('list:updated', handleListUpdated);
    socket.on('list:deleted', handleListDeleted);
    socket.on('activity:new', handleActivityNew);

    return () => {
      if (boardId) {
        socket.emit('board:leave', boardId);
      }
      socket.disconnect();
      socketRef.current = null;
    };
  }, [boardId]);

  return socketRef;
}
