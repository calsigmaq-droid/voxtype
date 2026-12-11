import { randomUUID } from 'crypto'
import Store from 'electron-store'
import type { HistoryRecord } from '@shared/types'

interface HistoryStoreShape {
  records: HistoryRecord[]
}

const MAX_RECORDS = 200

export class HistoryService {
  private readonly store: Store<HistoryStoreShape>
  private readonly onChange?: (records: HistoryRecord[]) => void

  constructor(onChange?: (records: HistoryRecord[]) => void) {
    this.store = new Store<HistoryStoreShape>({
      name: 'voxtype-history',
      defaults: { records: [] }
    })
    this.onChange = onChange
  }

  list(): HistoryRecord[] {
    const records = this.store.get('records')
    return Array.isArray(records) ? records : []
  }

  add(record: Omit<HistoryRecord, 'id' | 'createdAt'>): HistoryRecord {
    const full: HistoryRecord = {
      ...record,
      id: randomUUID(),
      createdAt: Date.now()
    }
    const next = [full, ...this.list()].slice(0, MAX_RECORDS)
    this.store.set('records', next)
    this.onChange?.(next)
    return full
  }

  update(id: string, patch: Partial<HistoryRecord>): HistoryRecord | null {
    let updated: HistoryRecord | null = null
    const next = this.list().map((rec) => {
      if (rec.id !== id) return rec
      updated = { ...rec, ...patch }
      return updated
    })
    if (updated) {
      this.store.set('records', next)
      this.onChange?.(next)
    }
    return updated
  }

  delete(id: string): HistoryRecord[] {
    const next = this.list().filter((rec) => rec.id !== id)
    this.store.set('records', next)
    this.onChange?.(next)
    return next
  }

  clear(): HistoryRecord[] {
    this.store.set('records', [])
    this.onChange?.([])
    return []
  }
}
