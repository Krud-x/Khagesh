import { create } from 'zustand';
import api from '../services/api';
import type { Board, List, Task, Activity } from '../types';

interface BoardState {
  // Board list (dashboard)
  boards: Board[];
  boardsLoading: boolean;
  boardsPage: number;
  boardsTotalPages: number;

  // Current board detail
  currentBoard: Board | null;
  boardLoading: boolean;

  // Activity
  activities: Activity[];
  activitiesPage: number;
  activitiesTotalPages: number;
  activitiesLoading: boolean;

  // Search
  searchResults: Task[];
  searchTotal: number;
  searchLoading: boolean;

  // Board list actions
  fetchBoards: (page?: number) => Promise<void>;
  createBoard: (title: string) => Promise<Board>;
  deleteBoard: (id: string) => Promise<void>;

  // Board detail actions
  fetchBoard: (id: string) => Promise<void>;
  updateBoardTitle: (id: string, title: string) => Promise<void>;
  addMember: (boardId: string, email: string) => Promise<void>;

  // List actions
  createList: (boardId: string, title: string) => Promise<void>;
  updateList: (listId: string, data: { title?: string; position?: number }) => Promise<void>;
  deleteList: (listId: string) => Promise<void>;

  // Task actions
  createTask: (listId: string, title: string, description?: string) => Promise<void>;
  updateTask: (taskId: string, data: Partial<Task>) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;
  moveTask: (taskId: string, listId: string, position: number) => Promise<void>;

  // Activity
  fetchActivities: (boardId: string, page?: number) => Promise<void>;

  // Search
  searchTasks: (boardId: string, query: string, page?: number) => Promise<void>;

  // Real-time helpers
  handleTaskCreated: (task: Task) => void;
  handleTaskUpdated: (task: Task) => void;
  handleTaskDeleted: (data: { id: string; listId: string }) => void;
  handleTaskMoved: (data: { task: Task; fromListId: string; toListId: string }) => void;
  handleListCreated: (list: List) => void;
  handleListUpdated: (list: List) => void;
  handleListDeleted: (data: { id: string }) => void;
  handleActivityNew: (activity: Activity) => void;
}

export const useBoardStore = create<BoardState>((set, get) => ({
  boards: [],
  boardsLoading: false,
  boardsPage: 1,
  boardsTotalPages: 1,
  currentBoard: null,
  boardLoading: false,
  activities: [],
  activitiesPage: 1,
  activitiesTotalPages: 1,
  activitiesLoading: false,
  searchResults: [],
  searchTotal: 0,
  searchLoading: false,

  fetchBoards: async (page = 1) => {
    set({ boardsLoading: true });
    const { data } = await api.get(`/boards?page=${page}&limit=20`);
    set({
      boards: data.boards,
      boardsPage: data.page,
      boardsTotalPages: data.totalPages,
      boardsLoading: false,
    });
  },

  createBoard: async (title) => {
    const { data } = await api.post('/boards', { title });
    set((state) => ({ boards: [data, ...state.boards] }));
    return data;
  },

  deleteBoard: async (id) => {
    await api.delete(`/boards/${id}`);
    set((state) => ({ boards: state.boards.filter((b) => b.id !== id) }));
  },

  fetchBoard: async (id) => {
    set({ boardLoading: true });
    const { data } = await api.get(`/boards/${id}`);
    set({ currentBoard: data, boardLoading: false });
  },

  updateBoardTitle: async (id, title) => {
    const { data } = await api.put(`/boards/${id}`, { title });
    set({ currentBoard: data });
  },

  addMember: async (boardId, email) => {
    const { data } = await api.post(`/boards/${boardId}/members`, { email });
    const board = get().currentBoard;
    if (board) {
      set({ currentBoard: { ...board, members: [...board.members, data] } });
    }
  },

  createList: async (boardId, title) => {
    const { data } = await api.post(`/boards/${boardId}/lists`, { title });
    const board = get().currentBoard;
    if (board) {
      set({ currentBoard: { ...board, lists: [...board.lists, { ...data, tasks: data.tasks || [] }] } });
    }
  },

  updateList: async (listId, updateData) => {
    await api.put(`/lists/${listId}`, updateData);
  },

  deleteList: async (listId) => {
    await api.delete(`/lists/${listId}`);
    const board = get().currentBoard;
    if (board) {
      set({ currentBoard: { ...board, lists: board.lists.filter((l) => l.id !== listId) } });
    }
  },

  createTask: async (listId, title, description) => {
    const { data } = await api.post(`/lists/${listId}/tasks`, { title, description });
    const board = get().currentBoard;
    if (board) {
      const lists = board.lists.map((l) =>
        l.id === listId ? { ...l, tasks: [...l.tasks, data] } : l,
      );
      set({ currentBoard: { ...board, lists } });
    }
  },

  updateTask: async (taskId, updateData) => {
    const { data } = await api.put(`/tasks/${taskId}`, updateData);
    const board = get().currentBoard;
    if (board) {
      const lists = board.lists.map((l) => ({
        ...l,
        tasks: l.tasks.map((t) => (t.id === taskId ? data : t)),
      }));
      set({ currentBoard: { ...board, lists } });
    }
  },

  deleteTask: async (taskId) => {
    await api.delete(`/tasks/${taskId}`);
    const board = get().currentBoard;
    if (board) {
      const lists = board.lists.map((l) => ({
        ...l,
        tasks: l.tasks.filter((t) => t.id !== taskId),
      }));
      set({ currentBoard: { ...board, lists } });
    }
  },

  moveTask: async (taskId, listId, position) => {
    await api.put(`/tasks/${taskId}/move`, { listId, position });
  },

  fetchActivities: async (boardId, page = 1) => {
    set({ activitiesLoading: true });
    const { data } = await api.get(`/boards/${boardId}/activity?page=${page}&limit=20`);
    set({
      activities: page === 1 ? data.activities : [...get().activities, ...data.activities],
      activitiesPage: data.page,
      activitiesTotalPages: data.totalPages,
      activitiesLoading: false,
    });
  },

  searchTasks: async (boardId, query, page = 1) => {
    set({ searchLoading: true });
    const { data } = await api.get(`/boards/${boardId}/tasks/search?q=${encodeURIComponent(query)}&page=${page}`);
    set({ searchResults: data.tasks, searchTotal: data.total, searchLoading: false });
  },

  // Real-time event handlers
  handleTaskCreated: (task) => {
    const board = get().currentBoard;
    if (!board) return;
    const lists = board.lists.map((l) =>
      l.id === task.listId ? { ...l, tasks: [...l.tasks.filter((t) => t.id !== task.id), task] } : l,
    );
    set({ currentBoard: { ...board, lists } });
  },

  handleTaskUpdated: (task) => {
    const board = get().currentBoard;
    if (!board) return;
    const lists = board.lists.map((l) => ({
      ...l,
      tasks: l.tasks.map((t) => (t.id === task.id ? task : t)),
    }));
    set({ currentBoard: { ...board, lists } });
  },

  handleTaskDeleted: ({ id, listId }) => {
    const board = get().currentBoard;
    if (!board) return;
    const lists = board.lists.map((l) =>
      l.id === listId ? { ...l, tasks: l.tasks.filter((t) => t.id !== id) } : l,
    );
    set({ currentBoard: { ...board, lists } });
  },

  handleTaskMoved: ({ task, fromListId, toListId }) => {
    const board = get().currentBoard;
    if (!board) return;
    const lists = board.lists.map((l) => {
      if (l.id === fromListId) {
        return { ...l, tasks: l.tasks.filter((t) => t.id !== task.id) };
      }
      if (l.id === toListId) {
        return { ...l, tasks: [...l.tasks.filter((t) => t.id !== task.id), task].sort((a, b) => a.position - b.position) };
      }
      return l;
    });
    set({ currentBoard: { ...board, lists } });
  },

  handleListCreated: (list) => {
    const board = get().currentBoard;
    if (!board) return;
    if (board.lists.some((l) => l.id === list.id)) return;
    set({ currentBoard: { ...board, lists: [...board.lists, { ...list, tasks: list.tasks || [] }] } });
  },

  handleListUpdated: (list) => {
    const board = get().currentBoard;
    if (!board) return;
    const lists = board.lists.map((l) => (l.id === list.id ? { ...list, tasks: list.tasks || l.tasks } : l));
    set({ currentBoard: { ...board, lists } });
  },

  handleListDeleted: ({ id }) => {
    const board = get().currentBoard;
    if (!board) return;
    set({ currentBoard: { ...board, lists: board.lists.filter((l) => l.id !== id) } });
  },

  handleActivityNew: (activity) => {
    set((state) => ({ activities: [activity, ...state.activities] }));
  },
}));
