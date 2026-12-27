import { useCallback, useEffect, useRef, useState } from 'react'

// The Web Speech API is not in TypeScript's DOM types.
type ResultEvent = { resultIndex: number; results: ArrayLike<{ isFinal: boolean } & ArrayLike<{ transcript: string }>> }
type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean
  onresult: ((e: ResultEvent) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void; stop: () => void; abort: () => void
}
type SpeechWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
const speechWindow = window as SpeechWindow
const SpeechRecognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition

const messages: Record<string, string> = {
  'not-allowed': 'Microphone access is blocked. Allow it in your browser settings, then try again.',
  'service-not-allowed': 'This browser has speech recognition turned off. You can still type a note.',
  'audio-capture': 'No microphone was found. You can still type a note.',
  'no-speech': 'No speech was heard. Try again a little closer to the microphone.',
  network: 'Dictation needs a connection. You can still type a note.',
}

export type DictationState = 'idle' | 'recording' | 'stopping' | 'done' | 'error'

export function useDictation(onText: (text: string) => void) {
  const [state, setState] = useState<DictationState>('idle')
  const [error, setError] = useState('')
  const [interim, setInterim] = useState('')
  const [seconds, setSeconds] = useState(0)
  const active = useRef<Recognition | null>(null)
  const emit = useRef(onText)
  useEffect(() => { emit.current = onText })

  const reset = useCallback(() => {
    const recognition = active.current
    active.current = null
    if (recognition) {
      recognition.onresult = recognition.onerror = recognition.onend = null
      recognition.abort()
    }
    setState('idle'); setInterim(''); setError(''); setSeconds(0)
  }, [])
  useEffect(() => reset, [reset])
  useEffect(() => {
    if (state !== 'recording') return
    const t = setInterval(() => setSeconds(s => s + 1), 1000)
    return () => clearInterval(t)
  }, [state])

  function start() {
    reset()
    if (!SpeechRecognition) return
    const recognition = new SpeechRecognition()
    let heard = false
    let failed = false
    recognition.lang = navigator.language
    recognition.continuous = true
    recognition.interimResults = true
    recognition.onresult = e => {
      let pending = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = e.results[i][0].transcript
        if (!e.results[i].isFinal) pending += text
        else if (text.trim()) { heard = true; emit.current(text.trim()) }
      }
      setInterim(pending)
    }
    recognition.onerror = e => {
      if (e.error === 'aborted') return
      failed = true
      setError(messages[e.error] ?? 'Dictation stopped unexpectedly. You can try again or type a note.')
    }
    recognition.onend = () => {
      active.current = null
      setInterim('')
      if (!failed && !heard) setError(messages['no-speech'])
      setState(failed || !heard ? 'error' : 'done')
    }
    active.current = recognition
    try { recognition.start(); setState('recording') }
    catch { active.current = null; setError('Dictation could not start. You can still type a note.'); setState('error') }
  }
  function stop() { setState('stopping'); active.current?.stop() }

  return { supported: Boolean(SpeechRecognition), state, error, interim, seconds, start, stop, reset }
}
