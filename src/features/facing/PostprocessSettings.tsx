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
      </section>
    </>
  )
}
