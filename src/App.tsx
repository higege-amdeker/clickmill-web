import { useRef, useState } from 'react'
import { emptyFacingForm, facingFields, validateFacingForm } from './features/facing/facingForm'
import type { FacingField, FacingFieldErrors, FacingFormValues } from './features/facing/facingForm'
import { createFacingPlan, emptyPlanningForm } from './features/facing/planning'
import type { FacingPlan, PlanningForm } from './features/facing/planning'
import { FacingAreaPreview, ToolpathPreview } from './features/facing/ToolpathPreview'
import { emptyPostprocessForm, generateNc } from './features/facing/postprocessForm'
import type { PostprocessForm } from './features/facing/postprocessForm'
import { PostprocessSettings } from './features/facing/PostprocessSettings'
import './App.css'

function App() {
  const [values, setValues] = useState<FacingFormValues>({ ...emptyFacingForm })
  const [errors, setErrors] = useState<FacingFieldErrors>({})
  const [status, setStatus] = useState('未生成')
  const [planning, setPlanning] = useState<PlanningForm>({ ...emptyPlanningForm })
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

  function updatePlanning(update: Partial<PlanningForm>) {
    setPlanning((current) => ({ ...current, ...update }))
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
    const generated = createFacingPlan(result.parameters, planning)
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
      <section className="panel" aria-labelledby="parameters-heading">
        <h2 id="parameters-heading">加工範囲</h2>
        <p>ワーク左下をXY原点、上面をZ0とします。</p>
        <div className="field-grid">
          {facingFields.filter(({ key }) => key === 'width' || key === 'height' || key === 'depth').map(({ key, label, unit }) => (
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
      <section className="panel"><h2>加工範囲プレビュー</h2><FacingAreaPreview values={values} /></section>
      </div>
      <details className="panel">
      <summary>工具経路・NC生成の設定</summary>
      <p>工具経路やNCの生成には、加工条件、初期位置、制御装置と主軸の確認が必要です。機械限界や治具との干渉は検証しません。安全高さと退避高さは実機の安全性を保証しません。</p>
      <p>工具経路に画面処理上限はありません。大きな加工条件では、生成やプレビューに時間がかかり、ブラウザーのメモリを多く使用する場合があります。</p>
      <section className="panel" aria-labelledby="tool-conditions-heading">
        <h2 id="tool-conditions-heading">工具・切削条件</h2>
        <div className="field-grid">
          {facingFields.filter(({ key }) => key !== 'width' && key !== 'height' && key !== 'depth').map(({ key, label, unit }) => (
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
      <section className="panel">
        <h2>初期位置</h2>
        <p>初期位置はワーク座標です。</p>
        <div className="field-grid">
          {([
            ['initialX', '初期X（mm）'], ['initialY', '初期Y（mm）'], ['initialZ', '初期Z（mm）'],
          ] as const).map(([key, label]) => (
            <div className="field" key={key}><label htmlFor={key}>{label}</label>
              <input id={key} type="text" inputMode="decimal" value={planning[key]}
                onChange={(event) => updatePlanning({ [key]: event.target.value })} /></div>
          ))}
        </div>
        <label className="check"><input type="checkbox" checked={planning.initialConfirmed}
          onChange={(event) => updatePlanning({ initialConfirmed: event.target.checked })} /> 初期XYZ位置を確認しました</label>
        <label className="check"><input type="checkbox" checked={planning.accessVerified}
          onChange={(event) => updatePlanning({ accessVerified: event.target.checked })} /> 初期アクセス経路を確認しました</label>
      </section>
      <PostprocessSettings value={settings} onChange={(value) => { setSettings(value); invalidate(false) }} />
      <section className="panel"><h2>工具経路プレビュー</h2><ToolpathPreview plan={plan?.value ?? null} /></section>
      <section className="panel"><h2>生成</h2>
        {messages.length > 0 && <ul className="error" role="alert">{messages.map((message, index) => <li key={index}>{message}</li>)}</ul>}
        <button type="button" onClick={generate}>工具経路生成</button>
        <button type="button" onClick={handleGenerateNc}>NC生成</button>
        <button type="button" onClick={downloadNc} disabled={!nc || nc.revision !== revision}>.ncダウンロード</button>
        <label className="field" htmlFor="nc-preview">NCプレビュー
          <textarea id="nc-preview" readOnly rows={12} value={nc?.revision === revision ? nc.text : ''} />
        </label>
      </section>
      </details>
    </main>
  )
}

export default App
