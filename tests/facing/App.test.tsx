// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } })
}

function check(label: string) {
  fireEvent.click(screen.getByLabelText(label, { exact: true }))
}

function openGenerationSettings() {
  fireEvent.click(screen.getByText('工具経路・NC生成の設定'))
}

function preparePlan() {
  openGenerationSettings()
  const inputs: Record<string, string> = {
    'ワーク幅（mm）': '20', 'ワーク長さ（mm）': '10', '工具径（mm）': '4', 'ピックフィード（mm）': '2',
    '総切込み深さ（mm）': '2.5', '1回の最大切込み（mm）': '1', '安全高さ（mm）': '10',
    '退避高さ（mm）': '5', 'XY切削送り（mm/min）': '300', 'Z切削送り（mm/min）': '100',
    '主軸回転数（rpm）': '8000', '初期X（mm）': '0', '初期Y（mm）': '0', '初期Z（mm）': '10',
  }
  for (const [label, value] of Object.entries(inputs)) fill(label, value)
  check('初期XYZ位置を確認しました')
  check('初期アクセス経路を確認しました')
  fireEvent.click(screen.getByRole('button', { name: '工具経路生成' }))
}

function prepareSafety() {
  for (const [title, values] of [
    ['ワーク座標の工具中心移動範囲', ['-10', '-10', '-5', '30', '20', '20']],
    ['ワーク座標の早送り・退避範囲', ['-10', '-10', '5', '30', '20', '20']],
    ['機械座標の移動限界', ['0', '0', '0', '200', '200', '200']],
  ] as const) {
    let i = 0
    for (const side of ['最小', '最大']) for (const axis of ['X', 'Y', 'Z']) fill(`${title} ${side} ${axis}`, values[i++])
  }
  for (const axis of ['X', 'Y', 'Z']) fill(`変換値 ${axis}`, '100')
  for (const label of [
    '平行移動と補正を含む変換値を確認しました', '工具中心の移動範囲を確認', 'ワーク外周への移動を確認',
    '全経路の治具・固定具との干渉を確認', '早送り経路全体のクリアランスを確認', '退避領域を確認',
    'ワーク座標系・オフセットを確認', '工具長補正の状態を確認', '機械移動限界を確認',
    '主軸準備手順を確認しました', '主軸を外部で管理します',
    ...['G21', 'G90', 'G17', 'G0', 'G1', 'M2'].map((command) => `${command} に対応`),
  ]) check(label)
  fill('NCファイル名', 'facing')
}

function generateNc() {
  fireEvent.click(screen.getByRole('button', { name: 'NC生成' }))
}

function ncText() {
  return (screen.getByLabelText('NCプレビュー') as HTMLTextAreaElement).value
}

describe('面出し画面の統合', () => {
  it('加工範囲だけを入力してプレビューでき、不正値では表示しない', () => {
    render(<App />)
    expect(screen.getByText('工具経路・NC生成の設定').closest('details')?.open).toBe(false)
    fill('ワーク幅（mm）', '20')
    fill('ワーク長さ（mm）', '10')
    fill('総切込み深さ（mm）', '2')
    expect(screen.getByRole('img', { name: '加工範囲プレビュー' })).toBeTruthy()
    expect(screen.getByText('幅：20 mm / 長さ：10 mm / 深さ：2 mm')).toBeTruthy()
    fill('ワーク幅（mm）', '0')
    expect(screen.queryByRole('img', { name: '加工範囲プレビュー' })).toBeNull()
    expect(screen.getByText(/幅・長さ・深さに0より大きい数値/)).toBeTruthy()
    fill('ワーク幅（mm）', 'Infinity')
    expect(screen.queryByRole('img', { name: '加工範囲プレビュー' })).toBeNull()
  })

  it('UI-001〜003,005: 11項目を表示し、空欄・不正値を拒否する', () => {
    render(<App />)
    openGenerationSettings()
    for (const label of [
      'ワーク幅（mm）', 'ワーク長さ（mm）', '工具径（mm）', 'ピックフィード（mm）', '総切込み深さ（mm）',
      '1回の最大切込み（mm）', '安全高さ（mm）', '退避高さ（mm）', 'XY切削送り（mm/min）',
      'Z切削送り（mm/min）', '主軸回転数（rpm）',
    ]) expect(screen.getByLabelText(label, { exact: true })).toBeTruthy()
    fill('ワーク幅（mm）', 'Infinity')
    fill('ワーク長さ（mm）', '-1')
    fireEvent.click(screen.getByRole('button', { name: '工具経路生成' }))
    expect(screen.getByLabelText('ワーク幅（mm）').getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByLabelText('ワーク長さ（mm）').getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByLabelText('工具径（mm）').getAttribute('aria-invalid')).toBe('true')
    expect(screen.queryByRole('img', { name: '工具経路XYプレビュー' })).toBeNull()
  })

  it('UI-004,006〜009: 実際の経路を作り、XYと深さを表示する', () => {
    render(<App />)
    preparePlan()
    expect(screen.queryByLabelText('走査線上限（最大2000）')).toBeNull()
    expect(screen.queryByLabelText('深さパス上限（最大1000）')).toBeNull()
    expect(screen.queryByLabelText('移動数上限（最大10000）')).toBeNull()
    const svg = screen.getByRole('img', { name: '工具経路XYプレビュー' })
    expect(svg.querySelector('rect.stock')).not.toBeNull()
    expect(svg.querySelectorAll('line.rapid').length).toBeGreaterThan(0)
    expect(svg.querySelectorAll('line.linear').length).toBeGreaterThan(0)
    const upward = [...svg.querySelectorAll('line.linear')].find((line) => Number(line.getAttribute('y2')) < Number(line.getAttribute('y1')))
    expect(upward).toBeDefined()
    expect(screen.getByText('加工深さ：-1 mm、-2 mm、-2.5 mm')).toBeTruthy()
    expect(screen.getByText(/最大加工深さ：-2.5 mm/)).toBeTruthy()
  })

  it('UI-010,012,016: 確認不足ではNCもダウンロードも許可しない', () => {
    render(<App />)
    preparePlan()
    generateNc()
    expect(screen.getByRole('alert').textContent).toContain('入力してください')
    expect(ncText()).toBe('')
    expect((screen.getByRole('button', { name: '.ncダウンロード' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('UI-011,013〜015: NC生成後の条件・安全確認・主軸変更は古いNCを破棄する', () => {
    render(<App />)
    preparePlan()
    prepareSafety()
    generateNc()
    expect(ncText()).toMatch(/^G21 G90 G17\n/)
    check('工具長補正の状態を確認')
    expect(ncText()).toBe('')
    generateNc()
    expect(ncText()).toBe('')
    expect(screen.getByRole('alert').textContent).toContain('工具長補正')
    check('工具長補正の状態を確認')
    expect(ncText()).toBe('')
    generateNc()
    expect(ncText()).not.toBe('')
    check('主軸指令を出力（S / M3 / M5）')
    expect(ncText()).toBe('')
    check('主軸指令を出力（S / M3 / M5）')
    generateNc()
    expect(ncText()).not.toBe('')
    fill('ワーク幅（mm）', '21')
    expect(ncText()).toBe('')
    fill('ワーク幅（mm）', '20')
    generateNc()
    expect(ncText()).toBe('')
  })

  it('主軸ONの確認不足は拒否し、明示確認後のみ指令を出す', () => {
    render(<App />)
    preparePlan()
    prepareSafety()
    check('主軸指令を出力（S / M3 / M5）')
    generateNc()
    expect(ncText()).toBe('')
    expect(screen.getByRole('alert')).toBeTruthy()
    for (const label of ['時計回りM3を確認しました', '主軸指令の制御装置対応を確認しました', 'S に対応', 'M3 に対応', 'M5 に対応']) check(label)
    generateNc()
    expect(ncText()).toContain('S8000 M3\n')
    expect(ncText()).toContain('M5\nM2\n')
  })

  it('UI-017〜019: 実際のNCとファイル名で保存し、古いリビジョンは処理内でも拒否する', async () => {
    render(<App />)
    preparePlan()
    prepareSafety()
    generateNc()
    const expected = ncText()
    const create = vi.fn((blob: Blob) => blob ? 'blob:test' : '')
    const revoke = vi.fn()
    vi.stubGlobal('URL', { createObjectURL: create, revokeObjectURL: revoke })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe('facing.nc')
    })
    const button = screen.getByRole('button', { name: '.ncダウンロード' })
    fireEvent.click(button)
    expect(click).toHaveBeenCalledOnce()
    expect(revoke).toHaveBeenCalledWith('blob:test')
    const blob = create.mock.calls[0][0] as Blob
    expect(blob.type).toBe('text/plain;charset=utf-8')
    const text = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(reader.error)
      reader.readAsText(blob)
    })
    expect(text).toBe(expected)
    act(() => {
      fill('NCファイル名', 'changed')
      fireEvent.click(button)
    })
    expect(create).toHaveBeenCalledTimes(1)
  })
})
