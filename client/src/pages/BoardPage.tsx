import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  DragOverlay,
} from '@dnd-kit/core';
import type { DragEndEvent, DragOverEvent, DragStartEvent } from '@dnd-kit/core';
import { useBoardStore } from '../store/boardStore';
import { useSocket } from '../hooks/useSocket';
import KanbanList from '../components/KanbanList';
import TaskCard from '../components/TaskCard';
import TaskModal from '../components/TaskModal';
import ActivitySidebar from '../components/ActivitySidebar';
import type { Task } from '../types';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Plus,
  Search,
  Clock,
  UserPlus,
  Loader2,
  X,
} from 'lucide-react';

export default function BoardPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { currentBoard, boardLoading, fetchBoard, createList, moveTask, addMember, searchTasks, searchResults, searchLoading } = useBoardStore();

  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [showActivity, setShowActivity] = useState(false);
  const [newListTitle, setNewListTitle] = useState('');
  const [showNewList, setShowNewList] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const [memberEmail, setMemberEmail] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [activeTask, setActiveTask] = useState<Task | null>(null);

  // Connect socket for real-time updates
  useSocket(id);

  useEffect(() => {
    if (id) fetchBoard(id);
  }, [id]);

  // Debounced search
  useEffect(() => {
    if (!id || !searchQuery.trim()) return;
    const timer = setTimeout(() => {
      searchTasks(id, searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, id]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const task = active.data.current?.task as Task;
    if (task) setActiveTask(task);
  };

  const handleDragOver = (_event: DragOverEvent) => {
    // Visual feedback handled by DndContext
  };

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      const { active, over } = event;
      setActiveTask(null);

      if (!over || !currentBoard) return;

      const activeTask = active.data.current?.task as Task;
      if (!activeTask) return;

      let targetListId: string;
      let targetPosition: number;

      // Determine target list from the over element
      if (over.data.current?.type === 'list') {
        targetListId = over.data.current.listId;
        const targetList = currentBoard.lists.find((l) => l.id === targetListId);
        targetPosition = targetList ? targetList.tasks.length + 1 : 1;
      } else if (over.data.current?.type === 'task') {
        const overTask = over.data.current.task as Task;
        targetListId = overTask.listId;
        targetPosition = overTask.position;
      } else {
        return;
      }

      if (activeTask.listId === targetListId && activeTask.position === targetPosition) return;

      try {
        // Optimistically update the UI
        const board = currentBoard;
        const lists = board.lists.map((l) => {
          if (l.id === activeTask.listId && l.id !== targetListId) {
            return { ...l, tasks: l.tasks.filter((t) => t.id !== activeTask.id) };
          }
          if (l.id === targetListId) {
            const tasks = l.tasks.filter((t) => t.id !== activeTask.id);
            const updatedTask = { ...activeTask, listId: targetListId, position: targetPosition };
            tasks.push(updatedTask);
            tasks.sort((a, b) => a.position - b.position);
            return { ...l, tasks };
          }
          if (l.id === activeTask.listId) {
            return {
              ...l,
              tasks: l.tasks.filter((t) => t.id !== activeTask.id),
            };
          }
          return l;
        });
        useBoardStore.setState({ currentBoard: { ...board, lists } });

        await moveTask(activeTask.id, targetListId, targetPosition);
      } catch (err: any) {
        toast.error('Failed to move task');
        if (id) fetchBoard(id);
      }
    },
    [currentBoard, id],
  );

  const handleAddList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListTitle.trim() || !id) return;
    try {
      await createList(id, newListTitle.trim());
      setNewListTitle('');
      setShowNewList(false);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to create list');
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberEmail.trim() || !id) return;
    try {
      await addMember(id, memberEmail.trim());
      setMemberEmail('');
      setShowAddMember(false);
      toast.success('Member added!');
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to add member');
    }
  };

  if (boardLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!currentBoard) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-gray-500">Board not found</p>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/')}
            className="p-1.5 hover:bg-gray-100 rounded-lg transition"
          >
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <h1 className="text-lg font-bold text-gray-900">{currentBoard.title}</h1>
          <div className="flex items-center gap-1 ml-2">
            {currentBoard.members.slice(0, 5).map((m) => (
              <div
                key={m.id}
                className="w-7 h-7 bg-indigo-100 rounded-full flex items-center justify-center text-xs font-medium text-indigo-600"
                title={m.user.name}
              >
                {m.user.name.charAt(0).toUpperCase()}
              </div>
            ))}
            {currentBoard.members.length > 5 && (
              <span className="text-xs text-gray-500 ml-1">+{currentBoard.members.length - 5}</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Search */}
          <button
            onClick={() => setShowSearch(!showSearch)}
            className={`p-2 rounded-lg transition ${showSearch ? 'bg-indigo-100 text-indigo-600' : 'hover:bg-gray-100 text-gray-600'}`}
          >
            <Search className="w-4 h-4" />
          </button>
          {/* Add Member */}
          <button
            onClick={() => setShowAddMember(!showAddMember)}
            className="p-2 hover:bg-gray-100 rounded-lg transition text-gray-600"
          >
            <UserPlus className="w-4 h-4" />
          </button>
          {/* Activity */}
          <button
            onClick={() => setShowActivity(!showActivity)}
            className={`p-2 rounded-lg transition ${showActivity ? 'bg-indigo-100 text-indigo-600' : 'hover:bg-gray-100 text-gray-600'}`}
          >
            <Clock className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Search bar */}
      {showSearch && (
        <div className="bg-white border-b border-gray-200 px-4 py-3">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks..."
              autoFocus
              className="w-full pl-9 pr-4 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
            />
          </div>
          {searchQuery && (
            <div className="mt-2 max-h-48 overflow-y-auto">
              {searchLoading ? (
                <p className="text-xs text-gray-400 py-2">Searching...</p>
              ) : searchResults.length === 0 ? (
                <p className="text-xs text-gray-400 py-2">No results</p>
              ) : (
                searchResults.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => { setSelectedTask(t); setShowSearch(false); setSearchQuery(''); }}
                    className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 rounded"
                  >
                    <span className="font-medium">{t.title}</span>
                    {(t as any).list && (
                      <span className="text-xs text-gray-400 ml-2">in {(t as any).list.title}</span>
                    )}
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Add member form */}
      {showAddMember && (
        <div className="bg-white border-b border-gray-200 px-4 py-3">
          <form onSubmit={handleAddMember} className="flex gap-2 max-w-md">
            <input
              type="email"
              value={memberEmail}
              onChange={(e) => setMemberEmail(e.target.value)}
              placeholder="Enter email to invite..."
              autoFocus
              className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-1 focus:ring-indigo-500 outline-none"
            />
            <button type="submit" className="px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition">
              Add
            </button>
            <button
              type="button"
              onClick={() => { setShowAddMember(false); setMemberEmail(''); }}
              className="p-2 hover:bg-gray-100 rounded-lg"
            >
              <X className="w-4 h-4 text-gray-500" />
            </button>
          </form>
        </div>
      )}

      {/* Board content */}
      <div className="flex-1 flex overflow-hidden">
        <div className="flex-1 overflow-x-auto p-6">
          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
          >
            <div className="flex gap-4 h-full items-start">
              {currentBoard.lists.map((list) => (
                <KanbanList key={list.id} list={list} onTaskClick={setSelectedTask} />
              ))}

              {/* Add list */}
              <div className="flex-shrink-0 w-72">
                {showNewList ? (
                  <form onSubmit={handleAddList} className="bg-gray-100 rounded-xl p-3 space-y-2">
                    <input
                      type="text"
                      value={newListTitle}
                      onChange={(e) => setNewListTitle(e.target.value)}
                      placeholder="List title..."
                      autoFocus
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-1 focus:ring-indigo-500 outline-none"
                    />
                    <div className="flex gap-2">
                      <button type="submit" className="px-3 py-1.5 text-xs bg-indigo-600 text-white rounded-lg hover:bg-indigo-700">
                        Add List
                      </button>
                      <button
                        type="button"
                        onClick={() => { setShowNewList(false); setNewListTitle(''); }}
                        className="p-1.5 hover:bg-gray-200 rounded-lg"
                      >
                        <X className="w-4 h-4 text-gray-500" />
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    onClick={() => setShowNewList(true)}
                    className="w-full flex items-center gap-2 px-4 py-3 text-sm text-gray-500 bg-gray-100/70 hover:bg-gray-100 rounded-xl transition"
                  >
                    <Plus className="w-4 h-4" /> Add another list
                  </button>
                )}
              </div>
            </div>

            <DragOverlay>
              {activeTask ? (
                <div className="rotate-3 opacity-90">
                  <TaskCard task={activeTask} onClick={() => {}} />
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        </div>

        {/* Activity sidebar */}
        {showActivity && id && (
          <ActivitySidebar boardId={id} onClose={() => setShowActivity(false)} />
        )}
      </div>

      {/* Task modal */}
      {selectedTask && (
        <TaskModal task={selectedTask} onClose={() => setSelectedTask(null)} />
      )}
    </div>
  );
}
