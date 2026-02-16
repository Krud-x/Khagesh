import { useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useBoardStore } from '../store/boardStore';
import TaskCard from './TaskCard';
import type { List, Task } from '../types';
import toast from 'react-hot-toast';
import { Plus, MoreHorizontal, Trash2, Edit3, X } from 'lucide-react';

interface Props {
  list: List;
  onTaskClick: (task: Task) => void;
}

export default function KanbanList({ list, onTaskClick }: Props) {
  const { createTask, deleteList, updateList } = useBoardStore();
  const [showNewTask, setShowNewTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [showMenu, setShowMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(list.title);

  const { setNodeRef, isOver } = useDroppable({
    id: `list-${list.id}`,
    data: { type: 'list', listId: list.id },
  });

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    try {
      await createTask(list.id, newTaskTitle.trim());
      setNewTaskTitle('');
      setShowNewTask(false);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to create task');
    }
  };

  const handleDeleteList = async () => {
    if (!confirm(`Delete "${list.title}" and all its tasks?`)) return;
    try {
      await deleteList(list.id);
      toast.success('List deleted');
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to delete');
    }
  };

  const handleRenameList = async () => {
    if (!editTitle.trim() || editTitle === list.title) {
      setEditing(false);
      return;
    }
    try {
      await updateList(list.id, { title: editTitle.trim() });
      setEditing(false);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to rename');
    }
  };

  const taskIds = list.tasks.map((t) => t.id);

  return (
    <div
      className={`flex-shrink-0 w-72 bg-gray-100 rounded-xl flex flex-col max-h-full ${
        isOver ? 'ring-2 ring-indigo-400' : ''
      }`}
    >
      {/* List header */}
      <div className="p-3 flex items-center justify-between">
        {editing ? (
          <form
            onSubmit={(e) => { e.preventDefault(); handleRenameList(); }}
            className="flex-1 flex gap-1"
          >
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              autoFocus
              onBlur={handleRenameList}
              className="flex-1 px-2 py-1 text-sm font-semibold bg-white border border-gray-300 rounded focus:ring-1 focus:ring-indigo-500 outline-none"
            />
          </form>
        ) : (
          <h3 className="font-semibold text-sm text-gray-700 truncate">
            {list.title}
            <span className="ml-2 text-xs font-normal text-gray-400">{list.tasks.length}</span>
          </h3>
        )}
        <div className="relative">
          <button
            onClick={() => setShowMenu(!showMenu)}
            className="p-1 hover:bg-gray-200 rounded transition"
          >
            <MoreHorizontal className="w-4 h-4 text-gray-500" />
          </button>
          {showMenu && (
            <div className="absolute right-0 top-8 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-20 w-36">
              <button
                onClick={() => { setEditing(true); setShowMenu(false); setEditTitle(list.title); }}
                className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                <Edit3 className="w-3.5 h-3.5" /> Rename
              </button>
              <button
                onClick={() => { handleDeleteList(); setShowMenu(false); }}
                className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Tasks */}
      <div ref={setNodeRef} className="flex-1 overflow-y-auto px-3 pb-3 space-y-2 min-h-[40px]">
        <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
          {list.tasks.map((task) => (
            <TaskCard key={task.id} task={task} onClick={() => onTaskClick(task)} />
          ))}
        </SortableContext>
      </div>

      {/* Add task */}
      <div className="p-3 pt-0">
        {showNewTask ? (
          <form onSubmit={handleAddTask} className="space-y-2">
            <input
              type="text"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="Task title..."
              autoFocus
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-1 focus:ring-indigo-500 outline-none"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="px-3 py-1.5 text-xs bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition"
              >
                Add
              </button>
              <button
                type="button"
                onClick={() => { setShowNewTask(false); setNewTaskTitle(''); }}
                className="p-1.5 hover:bg-gray-200 rounded-lg transition"
              >
                <X className="w-4 h-4 text-gray-500" />
              </button>
            </div>
          </form>
        ) : (
          <button
            onClick={() => setShowNewTask(true)}
            className="w-full flex items-center gap-1.5 px-3 py-2 text-sm text-gray-500 hover:bg-gray-200 rounded-lg transition"
          >
            <Plus className="w-4 h-4" /> Add a task
          </button>
        )}
      </div>
    </div>
  );
}
