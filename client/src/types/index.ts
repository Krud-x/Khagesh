export interface User {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}

export interface Board {
  id: string;
  title: string;
  ownerId: string;
  owner: Pick<User, 'id' | 'name' | 'email'>;
  members: BoardMember[];
  lists: List[];
  createdAt: string;
  updatedAt: string;
  _count?: { lists: number };
}

export interface BoardMember {
  id: string;
  boardId: string;
  userId: string;
  role: string;
  user: Pick<User, 'id' | 'name' | 'email'>;
}

export interface List {
  id: string;
  title: string;
  position: number;
  boardId: string;
  tasks: Task[];
}

export interface Task {
  id: string;
  title: string;
  description: string | null;
  position: number;
  listId: string;
  assigneeId: string | null;
  assignee: Pick<User, 'id' | 'name' | 'email'> | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Activity {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown>;
  userId: string;
  user: Pick<User, 'id' | 'name' | 'email'>;
  boardId: string;
  createdAt: string;
}

export interface PaginatedResponse<T> {
  total: number;
  page: number;
  totalPages: number;
  [key: string]: T[] | number;
}

export interface AuthResponse {
  user: User;
  accessToken: string;
  refreshToken: string;
}
