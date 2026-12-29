/**
 * billQueue.ts
 *
 * Provides offline-resilient bill saving.
 * Bills are written to AsyncStorage immediately, then flushed to the backend
 * in the background. If the flush fails, the bill stays in the queue and
 * is retried on the next flush call.
 *
 * This matches the original app's enqueueBill / flushBillQueue behaviour.
 */

import AsyncStorage from '@react-native-async-storage/async-storage'
import { createBill, generateBillNumber } from '../api/bills'
import type { CreateBillPayload } from '../api/bills'

const QUEUE_KEY = 'bill_pending_queue'

interface QueuedBill extends CreateBillPayload {
  billNumber: string
  _queuedAt: string
}

/** Read the current queue from AsyncStorage. */
async function readQueue(): Promise<QueuedBill[]> {
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

/** Write the queue back to AsyncStorage. */
async function writeQueue(queue: QueuedBill[]): Promise<void> {
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue))
}

/**
 * Add a bill payload to the persistent queue.
 * Deduplicates by billNumber — safe to call multiple times with the same payload.
 */
export async function enqueueBill(payload: CreateBillPayload): Promise<void> {
  const billNumber = payload.billNumber ?? generateBillNumber()
  const queue = await readQueue()

  const alreadyQueued = queue.some(b => b.billNumber === billNumber)
  if (alreadyQueued) return

  const queued: QueuedBill = {
    ...payload,
    billNumber,
    _queuedAt: new Date().toISOString(),
  }

  queue.push(queued)
  await writeQueue(queue)
}

/**
 * Attempt to flush all queued bills to the backend.
 * Successfully saved bills are removed from the queue.
 * Bills that fail (network error, etc.) remain for the next flush.
 */
export async function flushBillQueue(): Promise<void> {
  const queue = await readQueue()
  if (queue.length === 0) return

  const remaining: QueuedBill[] = []

  for (const bill of queue) {
    try {
      await createBill(bill)
      // Successfully saved — do NOT put it back
    } catch {
      // Failed — keep it for next retry
      remaining.push(bill)
    }
  }

  await writeQueue(remaining)
}

/**
 * Returns the count of bills currently in the pending queue.
 */
export async function getPendingCount(): Promise<number> {
  const queue = await readQueue()
  return queue.length
}
