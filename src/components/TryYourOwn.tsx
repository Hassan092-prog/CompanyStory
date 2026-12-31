import { useEffect, useId, useRef, useState } from 'react'
import { MAX_BYTES, TOO_LARGE } from '../pipeline/parse'
import type { LoadError } from '../pipeline/types'
import { FORMAT_EXAMPLE, SAMPLES } from '../samples'

interface Props {
  error: { name: string; error: LoadError } | null
  onLoad: (text: string, name: string) => void
  onError: (error: LoadError, name: string) => void
}

/** Load a file by choosing, dropping or pasting it, or try a difficult sample. Files never leave the browser. */
export function TryYourOwn({ error, onLoad, onError }: Props) {
  const [pasting, setPasting] = useState(false)
  const [pasted, setPasted] = useState('')
  const [dragging, setDragging] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  /** Counts attempts, so a slow file can't replace one chosen after it. */
  const latest = useRef(0)
  const id = useId()
  const errorBox = useRef<HTMLDivElement>(null)

  // The message can otherwise appear off-screen. `nearest` moves the page only when it has to.
  useEffect(() => {
    if (error) errorBox.current?.scrollIntoView?.({ block: 'nearest' })
  }, [error])

  // A file dropped just outside the box would otherwise make the browser leave the page.
  useEffect(() => {
    const stay = (e: DragEvent) => e.preventDefault()
    window.addEventListener('dragover', stay)
    window.addEventListener('drop', stay)
    return () => {
      window.removeEventListener('dragover', stay)
      window.removeEventListener('drop', stay)
    }
  }, [])

  async function read(file: File | undefined) {
    if (!file) return
    const turn = ++latest.current
    // Check the size first, to avoid reading a huge file into memory.
    if (file.size > MAX_BYTES) return onError(TOO_LARGE, file.name)
    try {
      const text = await file.text()
      if (turn === latest.current) onLoad(text, file.name)
    } catch {
      if (turn === latest.current)
        onError(
          {
            title: 'We couldn’t open this file',
            message: 'It may have been moved, or it isn’t a file. Choose it again.',
          },
          file.name,
        )
    }
  }
  /** For text we already have: samples and pasted filings. */
  const use = (text: string, name: string) => {
    latest.current++
    onLoad(text, name)
  }

  return (
    <div className="try">
      <div
        className={`picker${dragging ? ' picker-active' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          void read(e.dataTransfer.files[0])
        }}
      >
        <fieldset className="picker-mode">
          <legend className="sr-only">How to add filings</legend>
          <span aria-hidden="true">Use:</span>
          <label>
            <input type="radio" name={id} checked={!pasting} onChange={() => setPasting(false)} />A file
          </label>
          <label>
            <input type="radio" name={id} checked={pasting} onChange={() => setPasting(true)} />
            Pasted text
          </label>
        </fieldset>
        {pasting ? (
          <div className="picker-paste">
            <textarea
              aria-label="Filings in JSON format"
              rows={7}
              spellCheck={false}
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              placeholder={FORMAT_EXAMPLE}
            />
            <button type="button" className="button" onClick={() => use(pasted, 'Pasted text')}>
              Show the story
            </button>
          </div>
        ) : (
          <div className="picker-file">
            <div>
              <p className="picker-hint">Drop a JSON file of filings here</p>
              <p className="quiet">Up to 2 MB. It stays on your device.</p>
            </div>
            <button type="button" className="button" onClick={() => picker.current?.click()}>
              Choose a file
            </button>
          </div>
        )}
        <input
          ref={picker}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          tabIndex={-1}
          aria-label="Filings file"
          onChange={(e) => {
            void read(e.target.files?.[0])
            e.target.value = '' /* so the same file can be chosen again */
          }}
        />
      </div>

      <div className="samples" role="group" aria-labelledby={`${id}-samples`}>
        <p id={`${id}-samples`}>No file? Try a test case</p>
        {SAMPLES.map((s) => (
          <button key={s.label} type="button" className="chip" onClick={() => use(s.text(), s.name)}>
            {s.label}
          </button>
        ))}
      </div>

      <div role="alert" ref={errorBox}>
        {error && (
          <div className="error">
            <h3>{error.error.title}</h3>
            <p className="quiet error-name">{error.name}</p>
            <p>{error.error.message}</p>
            <p>The story below hasn’t changed.</p>
            {error.error.showFormat && (
              <pre tabIndex={0} aria-label="Expected format">
                {FORMAT_EXAMPLE}
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
