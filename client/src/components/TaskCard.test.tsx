import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TaskCard from './TaskCard';
import type { Task } from '../types';

// Mock @dnd-kit/sortable
vi.mock('@dnd-kit/sortable', () => ({
  useSortable: () => ({
    attributes: {},
    listeners: {},
    setNodeRef: vi.fn(),
    transform: null,
    transition: null,
    isDragging: false,
  }),
}));

vi.mock('@dnd-kit/utilities', () => ({
  CSS: { Transform: { toString: () => undefined } },
}));

const mockTask: Task = {
  id: 'task-1',
  title: 'Test Task',
  description: 'A test task description',
  position: 1,
  listId: 'list-1',
  assigneeId: 'user-1',
  assignee: { id: 'user-1', name: 'Alice', email: 'alice@test.com' },
  dueDate: '2026-03-01T00:00:00.000Z',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('TaskCard', () => {
  it('renders task title', () => {
    render(<TaskCard task={mockTask} onClick={vi.fn()} />);
    expect(screen.getByText('Test Task')).toBeInTheDocument();
  });

  it('renders task description', () => {
    render(<TaskCard task={mockTask} onClick={vi.fn()} />);
    expect(screen.getByText('A test task description')).toBeInTheDocument();
  });

  it('renders assignee name', () => {
    render(<TaskCard task={mockTask} onClick={vi.fn()} />);
    expect(screen.getByText('Alice')).toBeInTheDocument();
  });

  it('calls onClick when clicked', async () => {
    const onClick = vi.fn();
    render(<TaskCard task={mockTask} onClick={onClick} />);
    await userEvent.click(screen.getByText('Test Task'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders without assignee', () => {
    const taskNoAssignee = { ...mockTask, assignee: null, assigneeId: null };
    render(<TaskCard task={taskNoAssignee} onClick={vi.fn()} />);
    expect(screen.getByText('Test Task')).toBeInTheDocument();
    expect(screen.queryByText('Alice')).not.toBeInTheDocument();
  });

  it('renders without description', () => {
    const taskNoDesc = { ...mockTask, description: null };
    render(<TaskCard task={taskNoDesc} onClick={vi.fn()} />);
    expect(screen.getByText('Test Task')).toBeInTheDocument();
    expect(screen.queryByText('A test task description')).not.toBeInTheDocument();
  });
});
