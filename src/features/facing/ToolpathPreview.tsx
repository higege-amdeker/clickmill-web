import type { FacingPlan } from './planning'
import { positiveFacingNumber } from './facingForm'
import type { FacingFormValues } from './facingForm'

export function FacingAreaPreview({ values }: { readonly values: FacingFormValues }) {
  const width = positiveFacingNumber(values.width)
  const height = positiveFacingNumber(values.height)
  const depth = positiveFacingNumber(values.depth)

  if (width === null || height === null || depth === null) {
    return <p>幅・長さ・深さに0より大きい数値を入力すると加工範囲を表示します。</p>
  }

  const scale = Math.max(width, height)
  const displayWidth = (width / scale) * 80
  const displayHeight = (height / scale) * 80

  return (
    <>
      <p>XY原点：ワーク左下。Z0：ワーク上面。工具経路や衝突のシミュレーションではありません。</p>
      <svg className="preview" role="img" aria-label="加工範囲プレビュー" viewBox="0 0 100 100">
        <rect className="stock" x={10} y={90 - displayHeight} width={displayWidth} height={displayHeight} />
        <circle className="origin" cx={10} cy={90} r={1} />
      </svg>
      <p>幅：{width} mm / 長さ：{height} mm / 深さ：{depth} mm</p>
    </>
  )
}

export function ToolpathPreview({ plan }: { readonly plan: FacingPlan | null }) {
  if (!plan) return <p>工具経路はまだ生成されていません。</p>

  const { parameters, toolpath, initialPosition } = plan
  const radius = parameters.toolDiameter / 2
  let minX = Math.min(-radius, parameters.width + radius, initialPosition.x)
  let maxX = Math.max(-radius, parameters.width + radius, initialPosition.x)
  let minY = Math.min(-radius, parameters.height + radius, initialPosition.y)
  let maxY = Math.max(-radius, parameters.height + radius, initialPosition.y)
  const depthSet = new Set<number>()
  for (const move of toolpath.moves) {
    minX = Math.min(minX, move.x)
    maxX = Math.max(maxX, move.x)
    minY = Math.min(minY, move.y)
    maxY = Math.max(maxY, move.y)
    if (move.kind === 'linear' && move.z < 0) depthSet.add(move.z)
  }
  const padding = Math.max(maxX - minX, maxY - minY) * 0.05
  const viewBox = [minX - padding, -maxY - padding, maxX - minX + 2 * padding, maxY - minY + 2 * padding]
  const drawable = viewBox.every(Number.isFinite) && viewBox[2] > 0 && viewBox[3] > 0
  const depths = [...depthSet]
  const maximumDepth = depths.reduce<number | null>(
    (current, depth) => current === null ? depth : Math.min(current, depth),
    null,
  )

  return (
    <>
      <p>XY原点：ワーク左下。X+は右、Y+は上。表示は衝突シミュレーションではありません。</p>
      {drawable ? <svg className="preview" role="img" aria-label="工具経路XYプレビュー"
        viewBox={viewBox.join(' ')}>
        <rect className="stock" x={0} y={-parameters.height} width={parameters.width} height={parameters.height} />
        <circle className="origin" cx={0} cy={0} r={Math.max(radius * 0.12, padding * 0.2)} />
        {toolpath.moves.map((move, index) => {
          const previous = index === 0 ? initialPosition : toolpath.moves[index - 1]
          if (previous.x === move.x && previous.y === move.y) return null
          return <line key={index} className={move.kind} x1={previous.x} y1={-previous.y} x2={move.x} y2={-move.y} />
        })}
      </svg> : <p className="error">表示範囲が大きすぎるためXYプレビューを表示できません。</p>}
      <p><span className="legend-rapid">破線：早送り</span> / <span className="legend-linear">実線：切削送り</span> / ○：XY原点</p>
      <h3>Z方向（Z0：ワーク上面）</h3>
      <p>加工深さ：{depths.length ? depths.map((depth) => `${depth} mm`).join('、') : 'なし'}</p>
      <p>最大加工深さ：{maximumDepth === null ? 'なし' : `${maximumDepth} mm`} / 安全高さ：{parameters.safeZ} mm / 退避高さ：{parameters.retractZ} mm</p>
    </>
  )
}
