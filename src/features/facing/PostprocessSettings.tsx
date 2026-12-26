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
        </>}
      </section>
      <section className="panel">
        <h2>NC出力</h2>
        <div className="field"><label htmlFor="fileName">NCファイル名</label>
          <input id="fileName" type="text" value={value.fileName}
            onChange={(event) => onChange({ ...value, fileName: event.target.value })} /></div>
      </section>
    </>
  )
}
