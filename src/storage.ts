import { useEffect, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'

const prefix = 'persona:'
export const storageErrorEvent = 'persona-storage-error'
let failed = false
/** True once a save has failed, including one that failed before anyone was listening. */
export const hasStorageFailed = () => failed

function parse<T>(raw: string | null, isValid: (value: unknown) => boolean): T | undefined {
  if (raw === null) return undefined
  try {
    const value: unknown = JSON.parse(raw)
    return isValid(value) ? (value as T) : undefined
  } catch {
    return undefined
  }
}

function read<T>(key: string, fallback: T, isValid: (value: unknown) => boolean): T {
  try {
    const raw = localStorage.getItem(prefix + key)
    const value = parse<T>(raw, isValid)
    // Keep a copy of anything unreadable, because the next save replaces it.
    if (raw !== null && value === undefined) localStorage.setItem(`${prefix}${key}:unreadable`, raw)
    return value ?? fallback
  } catch {
    return fallback
  }
}

/** Removes the copies kept by read(). */
export function clearUnreadable() {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(prefix) && key.endsWith(':unreadable')) localStorage.removeItem(key)
  } catch { /* storage is blocked, so there is nothing to remove */ }
}

/** useState that is saved in this browser and kept in step with other open tabs. */
export function useStored<T>(key: string, fallback: T, isValid: (value: unknown) => boolean = value => typeof value === typeof fallback): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => read(key, fallback, isValid))
  useEffect(() => {
    try {
      const next = JSON.stringify(value)
      if (localStorage.getItem(prefix + key) !== next) localStorage.setItem(prefix + key, next)
    } catch {
      failed = true
      window.dispatchEvent(new Event(storageErrorEvent))
    }
  }, [key, value])
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key !== prefix + key) return
      const next = parse<T>(e.newValue, isValid)
      if (next !== undefined) setValue(next)
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
    // isValid is a pure check, so a new function identity does not need a new listener.
  }, [key])
  return [value, setValue]
}
