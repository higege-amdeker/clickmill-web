import type { PostprocessForm } from './postprocessForm'

interface Props {
  readonly value: PostprocessForm
  readonly onChange: (value: PostprocessForm) => void
}

export function PostprocessSettings({ value, onChange }: Props) {
  return (
    <>
      <section className="panel">
        <h2>主軸指令</h2>
        <label className="check"><input type="checkbox" checked={value.spindleOn}
          onChange={(event) => onChange({ ...value, spindleOn: event.target.checked })} /> 主軸指令を出力（S / M3 / M5）</label>
        <p>{value.spindleOn ? 'M3は時計回りです。主軸の実際の状態や起動待機は検知しません。' : '主軸指令はOFFです。外部での主軸管理が必要です。'}</p>
        <label className="check"><input type="checkbox" checked={value.readinessProcedureConfirmed}
          onChange={(event) => onChange({ ...value, readinessProcedureConfirmed: event.target.checked })} /> 主軸準備手順を確認しました</label>
        {!value.spindleOn && <label className="check"><input type="checkbox" checked={value.externalManagementConfirmed}
          onChange={(event) => onChange({ ...value, externalManagementConfirmed: event.target.checked })} /> 主軸を外部で管理します</label>}
        {value.spindleOn && <>
          <label className="check"><input type="checkbox" checked={value.clockwiseConfirmed}
            onChange={(event) => onChange({ ...value, clockwiseConfirmed: event.target.checked })} /> 時計回りM3を確認しました</label>
          <label className="check"><input type="checkbox" checked={value.spindleCommandsConfirmed}
            onChange={(event) => onChange({ ...value, spindleCommandsConfirmed: event.target.checked })} /> 主軸指令の制御装置対応を確認しました</label>
        </>}
      </section>
      <section className="panel">
        <h2>制御装置の対応確認</h2>
        <p>対象制御装置で各指令の対応を確認してください。</p>
        {(['G21', 'G90', 'G17', 'G0', 'G1', 'M2', ...(value.spindleOn ? ['S', 'M3', 'M5'] as const : [])] as const).map((command) => (
          <label className="check" key={command}><input type="checkbox" checked={value.controller[command] === true}
            onChange={(event) => onChange({ ...value, controller: { ...value.controller, [command]: event.target.checked } })} /> {command} に対応</label>
        ))}
        <div className="field"><label htmlFor="fileName">NCファイル名</label>
          <input id="fileName" type="text" value={value.fileName}
            onChange={(event) => onChange({ ...value, fileName: event.target.value })} /></div>
      </section>
    </>
  )
}
