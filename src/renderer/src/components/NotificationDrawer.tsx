import { AlertTriangle, Bell, CheckCheck, CheckCircle2, Info, Trash2, X, XCircle } from 'lucide-react'
import type { AppNotification, NotificationActionType } from '@shared/types'

interface NotificationDrawerProps {
  open: boolean
  notifications: AppNotification[]
  onClose: () => void
  onMarkRead: (id: string) => void
  onMarkAllRead: () => void
  onClear: () => void
  onAction: (actionType: NotificationActionType) => void
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export function NotificationDrawer({
  open,
  notifications,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onClear,
  onAction
}: NotificationDrawerProps): React.JSX.Element | null {
  if (!open) return null

  const unreadCount = notifications.filter((n) => !n.read).length

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/35">
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-slate-900" />
            <h2 className="text-sm font-semibold text-slate-900">通知中心</h2>
            {unreadCount > 0 && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                {unreadCount} 条未读
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {notifications.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-600 hover:bg-slate-100"
                  title="全部标记已读"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  全部已读
                </button>
                <button
                  type="button"
                  onClick={onClear}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-red-50 hover:text-red-600"
                  title="清空通知"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center text-slate-400">
              <Bell className="mb-2 h-8 w-8 opacity-40" />
              <div className="text-sm font-medium text-slate-500">暂无系统通知</div>
              <p className="mt-1 text-xs">API 状态、本地模型下载与权限提醒都会汇总展示在这里。</p>
            </div>
          ) : (
            notifications.map((item) => {
              const Icon =
                item.level === 'warning'
                  ? AlertTriangle
                  : item.level === 'success'
                    ? CheckCircle2
                    : item.level === 'error'
                      ? XCircle
                      : Info

              const colorClass =
                item.level === 'warning'
                  ? 'border-amber-200 bg-amber-50/70'
                  : item.level === 'success'
                    ? 'border-emerald-200 bg-emerald-50/70'
                    : item.level === 'error'
                      ? 'border-red-200 bg-red-50/70'
                      : 'border-slate-200 bg-slate-50/70'

              const iconColor =
                item.level === 'warning'
                  ? 'text-amber-600'
                  : item.level === 'success'
                    ? 'text-emerald-600'
                    : item.level === 'error'
                      ? 'text-red-600'
                      : 'text-blue-600'

              return (
                <div
                  key={item.id}
                  onClick={() => !item.read && onMarkRead(item.id)}
                  className={`cursor-pointer rounded-xl border p-3.5 transition ${colorClass} ${
                    item.read ? 'opacity-75' : 'ring-1 ring-slate-900/10'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">{item.title}</span>
                        {!item.read && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" />
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-700">{item.message}</p>
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-400">
                          {formatTime(item.createdAt)}
                        </span>
                        {item.actionLabel && item.actionType && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              onMarkRead(item.id)
                              onAction(item.actionType!)
                              onClose()
                            }}
                            className="rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800"
                          >
                            {item.actionLabel}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
