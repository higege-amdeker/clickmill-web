import { useRef, useState } from 'react'
import { emptyFacingForm, facingFields, validateFacingForm } from './features/facing/facingForm'
import type { FacingField, FacingFieldErrors, FacingFormValues } from './features/facing/facingForm'
import { createFacingPlan } from './features/facing/planning'
import type { FacingPlan } from './features/facing/planning'
import { FacingPreview } from './features/facing/FacingPreview'
import { emptyPostprocessForm, generateNc } from './features/facing/postprocessForm'
import type { PostprocessForm } from './features/facing/postprocessForm'
import './App.css'

function App() {
  const [values, setValues] = useState<FacingFormValues>({ ...emptyFacingForm })
  const [errors, setErrors] = useState<FacingFieldErrors>({})
  const [status, setStatus] = useState('未生成')
  const [plan, setPlan] = useState<{ value: FacingPlan; revision: number } | null>(null)
  const [settings, setSettings] = useState<PostprocessForm>(emptyPostprocessForm)
  const [nc, setNc] = useState<{ text: string; fileName: string; revision: number } | null>(null)
  const revisionRef = useRef(0)
  const ncRef = useRef<typeof nc>(null)
  const [revision, setRevision] = useState(0)
  const [messages, setMessages] = useState<readonly string[]>([])

  function invalidate(clearPlan: boolean) {
    revisionRef.current += 1
    setRevision(revisionRef.current)
    clearNc()
    if (clearPlan) setPlan(null)
    setMessages([])
    setStatus(clearPlan ? '未生成' : 'NC未生成')
  }

  function clearNc() {
    ncRef.current = null
    setNc(null)
  }

  function updateField(key: FacingField, value: string) {
    setValues((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
    invalidate(true)
  }

  function generate() {
    setPlan(null)
    clearNc()
    setMessages([])
    if (revision !== revisionRef.current) {
      setMessages(['入力の更新後にもう一度工具経路を生成してください。'])
      setStatus('工具経路エラー')
      return
    }
    const result = validateFacingForm(values)
    if (!result.ok) {
      setErrors(result.errors)
      setStatus('入力エラー')
      return
    }
    setErrors({})
    const generated = createFacingPlan(result.parameters)
    if (!generated.ok) {
      setMessages(generated.errors)
      setStatus('工具経路エラー')
      return
    }
    setPlan({ value: generated.plan, revision: revisionRef.current })
    setMessages([])
    setStatus('工具経路生成済み')
  }

  function handleGenerateNc() {
    clearNc()
    setMessages([])
    if (!plan || revision !== revisionRef.current) {
      setMessages(['現在の加工条件で工具経路を生成してください。'])
      setStatus('NC生成エラー')
      return
    }
    const result = generateNc(plan.value, settings)
    if (!result.ok) {
      setMessages(result.errors)
      setStatus('NC生成エラー')
      return
    }
    const snapshot = { text: result.ncText, fileName: result.fileName, revision: revisionRef.current }
    ncRef.current = snapshot
    setNc(snapshot)
    setStatus('NC生成済み（実機未検証）')
  }

  function downloadNc() {
    if (!nc || ncRef.current !== nc || nc.revision !== revisionRef.current || !nc.text || !nc.fileName.endsWith('.nc')) {
      setMessages(['現在の入力に対応するNCを生成してからダウンロードしてください。'])
      return
    }
    let url: string | undefined
    let link: HTMLAnchorElement | undefined
    try {
      url = URL.createObjectURL(new Blob([nc.text], { type: 'text/plain;charset=utf-8' }))
      link = document.createElement('a')
      link.href = url
      link.download = nc.fileName
      document.body.appendChild(link)
      link.click()
    } catch (error) {
      setMessages([`ダウンロードに失敗しました：${error instanceof Error ? error.message : String(error)}`])
    } finally {
      link?.remove()
      if (url !== undefined) URL.revokeObjectURL(url)
    }
  }

  return (
    <main>
      <header className="app-header">
        <div><h1>Web ClickMILL</h1><p>加工種類：面出し</p></div>
        <p role="status">状態：{status}</p>
      </header>
      <p className="warning">出力は汎用NCの下書きです。実機使用前に制御装置の確認、シミュレーション、乾式運転が必要です。</p>
      <div className="columns">
        <div className="column">
          <section className="panel" aria-labelledby="tool-conditions-heading">
            <h2 id="tool-conditions-heading">工具・切削条件</h2>
            <div className="field-grid">
              {facingFields.filter(({ key }) => key !== 'width' && key !== 'height' && key !== 'depth' && key !== 'safeZ' && key !== 'retractZ').map(({ key, label, unit }) => (
                <div className="field" key={key}>
                  <label htmlFor={key}>{label}（{unit}）</label>
                  <input id={key} type="text" inputMode="decimal" value={values[key]}
                    aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `${key}-error` : undefined}
                    onChange={(event) => updateField(key, event.target.value)} />
                  {errors[key] && <span className="error" id={`${key}-error`}>{errors[key]}</span>}
                </div>
              ))}
            </div>
            <label className="check"><input type="checkbox" checked={settings.spindleOn}
              onChange={(event) => {
                const spindleOn = event.target.checked
                setSettings((current) => ({ ...current, spindleOn }))
                invalidate(false)
              }} /> 主軸指令を出力（S / M3 / M5）</label>
            <p>{settings.spindleOn ? 'M3は時計回りです。主軸の実際の状態や起動待機は検知しません。' : '主軸指令はOFFです。外部での主軸管理が必要です。'}</p>
          </section>
        </div>
        <div className="column">
          <section className="panel" aria-labelledby="parameters-heading">
            <h2 id="parameters-heading">加工範囲</h2>
            <p>ワーク左下をXY原点、上面をZ0とします。</p>
            <div className="field-grid">
              {facingFields.filter(({ key }) => key === 'width' || key === 'height' || key === 'depth' || key === 'safeZ' || key === 'retractZ').map(({ key, label, unit }) => (
                <div className="field" key={key}>
                  <label htmlFor={key}>{label}（{unit}）</label>
                  <input id={key} type="text" inputMode="decimal" value={values[key]}
                    aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `${key}-error` : undefined}
                    onChange={(event) => updateField(key, event.target.value)} />
                  {errors[key] && <span className="error" id={`${key}-error`}>{errors[key]}</span>}
                </div>
              ))}
            </div>
          </section>
          <section className="panel" aria-labelledby="generation-heading">
            <h2 id="generation-heading">生成</h2>
            {messages.length > 0 && <ul className="error" role="alert">{messages.map((message, index) => <li key={index}>{message}</li>)}</ul>}
            <div className="field"><label htmlFor="fileName">NCファイル名</label>
              <input id="fileName" type="text" value={settings.fileName}
                onChange={(event) => {
                  const fileName = event.target.value
                  setSettings((current) => ({ ...current, fileName }))
                  invalidate(false)
                }} /></div>
            <button type="button" onClick={generate}>工具経路生成</button>
            <button type="button" onClick={handleGenerateNc}>NC生成</button>
            <button type="button" onClick={downloadNc} disabled={!nc || nc.revision !== revision}>.ncダウンロード</button>
            <label className="field" htmlFor="nc-preview">NCプレビュー
              <textarea id="nc-preview" readOnly rows={12} value={nc?.revision === revision ? nc.text : ''} />
            </label>
          </section>
        </div>
        <div className="column">
          <section className="panel" aria-labelledby="preview-heading">
            <h2 id="preview-heading">プレビュー</h2>
            <FacingPreview values={values} plan={plan?.value ?? null} />
          </section>
        </div>
      </div>
    </main>
  )
}

export default App
