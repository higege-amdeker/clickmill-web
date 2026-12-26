import type { FacingPlan } from './planning'
import { positiveFacingNumber } from './facingForm'
import type { FacingFormValues } from './facingForm'

interface Props {
  readonly values: FacingFormValues
  readonly plan: FacingPlan | null
}

export function FacingPreview({ values, plan }: Props) {
  const width = positiveFacingNumber(values.width)
  const height = positiveFacingNumber(values.height)
  const depth = positiveFacingNumber(values.depth)

  if (width === null || height === null || depth === null) {
    return <p>幅・長さ・深さに0より大きい数値を入力すると加工範囲を表示します。</p>
  }

  const parameters = plan?.parameters
  const toolpath = plan?.toolpath
  const radius = parameters ? parameters.toolDiameter / 2 : 0
  let minX = parameters ? -radius : 0
  let maxX = width + radius
  let minY = parameters ? -radius : 0
  let maxY = height + radius
  const depthSet = new Set<number>()

  if (toolpath) {
    for (const move of toolpath.moves) {
      minX = Math.min(minX, move.x)
      maxX = Math.max(maxX, move.x)
      minY = Math.min(minY, move.y)
      maxY = Math.max(maxY, move.y)
      if (move.kind === 'linear' && move.z < 0) depthSet.add(move.z)
    }
  }

  const padding = Math.max(maxX - minX, maxY - minY) * 0.05
  const viewBox = [
    minX - padding,
    -maxY - padding,
    maxX - minX + 2 * padding,
    maxY - minY + 2 * padding,
  ]
  const drawable = viewBox.every(Number.isFinite) && viewBox[2] > 0 && viewBox[3] > 0
  const depths = [...depthSet]
  const maximumDepth = depths.reduce<number | null>(
    (current, cuttingDepth) => current === null ? cuttingDepth : Math.min(current, cuttingDepth),
    null,
  )

  return (
    <>
      <p>XY原点：ワーク左下。X+は右、Y+は上。表示は衝突シミュレーションではありません。</p>
      {drawable ? <svg className="preview" role="img" aria-label="プレビュー" viewBox={viewBox.join(' ')}>
        <rect className="stock" x={0} y={-height} width={width} height={height} />
        <circle className="origin" cx={0} cy={0} r={Math.max(radius * 0.12, padding * 0.2)} />
        {toolpath?.moves.map((move, index) => {
          if (index === 0) return null
          const previous = toolpath.moves[index - 1]
          if (!previous || (previous.x === move.x && previous.y === move.y)) return null
          return <line key={index} className={move.kind} x1={previous.x} y1={-previous.y} x2={move.x} y2={-move.y} />
        })}
      </svg> : <p className="error">表示範囲が大きすぎるためプレビューを表示できません。</p>}
      {plan && <>
        <p><span className="legend-rapid">破線：早送り</span> / <span className="legend-linear">実線：切削送り</span> / ○：XY原点</p>
        <h3>Z方向（Z0：ワーク上面）</h3>
        <p>加工深さ：{depths.length ? depths.map((cuttingDepth) => `${cuttingDepth} mm`).join('、') : 'なし'}</p>
        <p>最大加工深さ：{maximumDepth === null ? 'なし' : `${maximumDepth} mm`} / 安全高さ：{plan.parameters.safeZ} mm / 退避高さ：{plan.parameters.retractZ} mm</p>
      </>}
      <p>幅：{width} mm / 長さ：{height} mm / 深さ：{depth} mm</p>
    </>
  )
}
