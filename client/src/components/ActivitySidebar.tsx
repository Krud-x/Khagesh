import { useEffect } from 'react';
import { useBoardStore } from '../store/boardStore';
import { X, Clock, Loader2, ChevronDown } from 'lucide-react';

interface Props {
  boardId: string;
  onClose: () => void;
}

function formatAction(action: string, entityType: string, metadata: Record<string, unknown>): string {
  const title = (metadata.title as string) || entityType;
  switch (action) {
    case 'created':
      return `created ${entityType} "${title}"`;
    case 'updated':
      return `updated ${entityType} "${title}"`;
    case 'deleted':
      return `deleted ${entityType} "${title}"`;
    case 'moved':
      return `moved task "${title}"`;
    case 'assigned':
      return `assigned task "${title}"`;
    case 'member_added':
      return `added ${(metadata.memberName as string) || 'a member'}`;
    default:
      return `${action} ${entityType}`;
  }
}

function timeAgo(date: string): string {
  const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function ActivitySidebar({ boardId, onClose }: Props) {
  const { activities, activitiesPage, activitiesTotalPages, activitiesLoading, fetchActivities } = useBoardStore();

  useEffect(() => {
    fetchActivities(boardId, 1);
  }, [boardId]);

  return (
    <div className="w-80 bg-white border-l border-gray-200 flex flex-col h-full">
      <div className="flex items-center justify-between p-4 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-gray-500" />
          <h3 className="font-semibold text-sm text-gray-900">Activity</h3>
        </div>
        <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded transition">
          <X className="w-4 h-4 text-gray-500" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {activities.map((a) => (
          <div key={a.id} className="flex gap-3">
            <div className="w-7 h-7 bg-indigo-100 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
              <span className="text-xs font-medium text-indigo-600">
                {a.user.name.charAt(0).toUpperCase()}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-gray-700">
                <span className="font-medium">{a.user.name}</span>{' '}
                {formatAction(a.action, a.entityType, a.metadata)}
              </p>
              <p className="text-xs text-gray-400 mt-0.5">{timeAgo(a.createdAt)}</p>
            </div>
          </div>
        ))}

        {activitiesLoading && (
          <div className="flex justify-center py-4">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
          </div>
        )}

        {!activitiesLoading && activities.length === 0 && (
          <p className="text-sm text-gray-400 text-center py-8">No activity yet</p>
        )}

        {activitiesPage < activitiesTotalPages && !activitiesLoading && (
          <button
            onClick={() => fetchActivities(boardId, activitiesPage + 1)}
            className="w-full flex items-center justify-center gap-1 py-2 text-sm text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
          >
            <ChevronDown className="w-4 h-4" />
            Load more
          </button>
        )}
      </div>
    </div>
  );
}
