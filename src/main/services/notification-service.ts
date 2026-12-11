import { randomUUID } from 'crypto'
import Store from 'electron-store'
import type {
  AppNotification,
  NotificationActionType,
  NotificationLevel
} from '@shared/types'

interface NotificationStoreShape {
  items: AppNotification[]
}

export interface PushNotificationInput {
  level: NotificationLevel
  title: string
  message: string
  code?: string
  actionLabel?: string
  actionType?: NotificationActionType
}

const MAX_NOTIFICATIONS = 50

export class NotificationService {
  private readonly store: Store<NotificationStoreShape>
  private readonly onChange?: (items: AppNotification[]) => void

  constructor(onChange?: (items: AppNotification[]) => void) {
    this.store = new Store<NotificationStoreShape>({
      name: 'voxtype-notifications',
      defaults: { items: [] }
    })
    this.onChange = onChange
  }

  list(): AppNotification[] {
    const items = this.store.get('items')
    return Array.isArray(items) ? items : []
  }

  push(input: PushNotificationInput): AppNotification[] {
    const current = this.list()
    const nextItem: AppNotification = {
      id: randomUUID(),
      level: input.level,
      title: input.title,
      message: input.message,
      createdAt: Date.now(),
      read: false,
      code: input.code,
      actionLabel: input.actionLabel,
      actionType: input.actionType
    }

    // Deduplicate stateful notices by code so the latest status stays on top without spam
    const filtered = input.code ? current.filter((item) => item.code !== input.code) : current
    const next = [nextItem, ...filtered].slice(0, MAX_NOTIFICATIONS)
    this.store.set('items', next)
    this.onChange?.(next)
    return next
  }

  removeByCode(code: string): AppNotification[] {
    const next = this.list().filter((item) => item.code !== code)
    this.store.set('items', next)
    this.onChange?.(next)
    return next
  }

  markRead(id: string): AppNotification[] {
    const next = this.list().map((item) => (item.id === id ? { ...item, read: true } : item))
    this.store.set('items', next)
    this.onChange?.(next)
    return next
  }

  markAllRead(): AppNotification[] {
    const next = this.list().map((item) => ({ ...item, read: true }))
    this.store.set('items', next)
    this.onChange?.(next)
    return next
  }

  clear(): AppNotification[] {
    this.store.set('items', [])
    this.onChange?.([])
    return []
  }
}
