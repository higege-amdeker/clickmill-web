import type { Axis, BoundsText, PostprocessForm } from './postprocessForm'

interface Props {
  readonly value: PostprocessForm
  readonly onChange: (value: PostprocessForm) => void
}

const axes: readonly Axis[] = ['x', 'y', 'z']
const confirmationLabels = {
  workEnvelope: '工具中心の移動範囲を確認',
  externalTravel: 'ワーク外周への移動を確認',
  fixtureClearance: '全経路の治具・固定具との干渉を確認',
  rapidClearance: '早送り経路全体のクリアランスを確認',
  retractArea: '退避領域を確認',
  workOffset: 'ワーク座標系・オフセットを確認',
  toolLength: '工具長補正の状態を確認',
  machineLimits: '機械移動限界を確認',
} as const

export function PostprocessSettings({ value, onChange }: Props) {
  function updateBounds(key: 'workEnvelope' | 'rapidEnvelope' | 'machineLimits', side: keyof BoundsText, axis: Axis, text: string) {
    onChange({ ...value, [key]: { ...value[key], [side]: { ...value[key][side], [axis]: text } } })
  }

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
        <h2>機械セットアップと安全確認</h2>
        <p>以下は使用者の申告であり、実機の測定や衝突回避の証明ではありません。範囲と確認内容は全移動区間に適用します。</p>
        {([
          ['workEnvelope', 'ワーク座標の工具中心移動範囲'],
          ['rapidEnvelope', 'ワーク座標の早送り・退避範囲'],
          ['machineLimits', '機械座標の移動限界'],
        ] as const).map(([key, title]) => (
          <fieldset key={key}><legend>{title}（mm）</legend>
            <div className="field-grid">
              {(['min', 'max'] as const).flatMap((side) => axes.map((axis) => {
                const id = `${key}-${side}-${axis}`
                return <div className="field" key={id}><label htmlFor={id}>{title} {side === 'min' ? '最小' : '最大'} {axis.toUpperCase()}</label>
                  <input id={id} type="text" inputMode="decimal" value={value[key][side][axis]}
                    onChange={(event) => updateBounds(key, side, axis, event.target.value)} /></div>
              }))}
            </div>
          </fieldset>
        ))}
        <fieldset><legend>ワークから機械への平行移動（mm）</legend>
          <p>軸が平行・同方向の場合のみ対応。工具長補正を含む実効変換値を入力してください。</p>
          <div className="field-grid">{axes.map((axis) => (
            <div className="field" key={axis}><label htmlFor={`offset-${axis}`}>変換値 {axis.toUpperCase()}</label>
              <input id={`offset-${axis}`} type="text" inputMode="decimal" value={value.offset[axis]}
                onChange={(event) => onChange({ ...value, offset: { ...value.offset, [axis]: event.target.value } })} /></div>
          ))}</div>
          <label className="check"><input type="checkbox" checked={value.transformConfirmed}
            onChange={(event) => onChange({ ...value, transformConfirmed: event.target.checked })} /> 平行移動と補正を含む変換値を確認しました</label>
        </fieldset>
        {Object.entries(confirmationLabels).map(([key, label]) => {
          const field = key as keyof typeof confirmationLabels
          return <label className="check" key={field}><input type="checkbox" checked={value.confirmations[field]}
            onChange={(event) => onChange({ ...value, confirmations: { ...value.confirmations, [field]: event.target.checked } })} /> {label}</label>
        })}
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
