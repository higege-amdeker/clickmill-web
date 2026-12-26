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

function preparePlan() {
  const inputs: Record<string, string> = {
    'ワーク幅（mm）': '20', 'ワーク長さ（mm）': '10', '工具径（mm）': '4', 'ピックフィード（mm）': '2',
    '総切込み深さ（mm）': '2.5', '1回の最大切込み（mm）': '1', '安全高さ（mm）': '10',
    '退避高さ（mm）': '5', 'XY切削送り（mm/min）': '300', 'Z切削送り（mm/min）': '100',
    '主軸回転数（rpm）': '8000',
  }
  for (const [label, value] of Object.entries(inputs)) fill(label, value)
  fireEvent.click(screen.getByRole('button', { name: '工具経路生成' }))
}

function preparePostprocessSettings() {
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
    expect(screen.getByRole('heading', { name: '工具・切削条件' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: '生成' })).toBeTruthy()
    fill('ワーク幅（mm）', '20')
    fill('ワーク長さ（mm）', '10')
    fill('総切込み深さ（mm）', '2')
    expect(screen.getByRole('img', { name: 'プレビュー' })).toBeTruthy()
    expect(screen.getByText('幅：20 mm / 長さ：10 mm / 深さ：2 mm')).toBeTruthy()
    fill('ワーク幅（mm）', '0')
    expect(screen.queryByRole('img', { name: 'プレビュー' })).toBeNull()
    expect(screen.getByText(/幅・長さ・深さに0より大きい数値/)).toBeTruthy()
    fill('ワーク幅（mm）', 'Infinity')
    expect(screen.queryByRole('img', { name: 'プレビュー' })).toBeNull()
  })

  it('UI-001〜003,005: 11項目を表示し、空欄・不正値を拒否する', () => {
    render(<App />)
    expect(screen.getByLabelText('NCファイル名').closest('section')?.querySelector('h2')?.textContent).toBe('生成')
    expect(screen.queryByRole('heading', { name: 'NC出力' })).toBeNull()
    expect(screen.queryByText('機械セットアップと安全確認')).toBeNull()
    expect(screen.queryByText('制御装置の対応確認')).toBeNull()
    expect(screen.queryByText('G21 に対応')).toBeNull()
    expect(screen.queryByText('初期位置')).toBeNull()
    expect(screen.getByLabelText('主軸指令を出力（S / M3 / M5）')
      .closest('section')?.querySelector('h2')?.textContent).toBe('工具・切削条件')
    expect(screen.getByLabelText('安全高さ（mm）').closest('section')?.querySelector('h2')?.textContent).toBe('加工範囲')
    expect(screen.getByLabelText('退避高さ（mm）').closest('section')?.querySelector('h2')?.textContent).toBe('加工範囲')
    expect(screen.queryByRole('heading', { name: '主軸指令' })).toBeNull()
    const columns = document.querySelector('.columns')
    const columnElements = Array.from(columns?.children ?? [])
    expect(columnElements).toHaveLength(3)
    for (const heading of [
      screen.getByRole('heading', { name: '工具・切削条件' }),
      screen.getByRole('heading', { name: '加工範囲' }),
      screen.getByRole('heading', { name: '生成' }),
      screen.getByRole('heading', { name: 'プレビュー' }),
    ]) {
      expect(columnElements).toContain(heading.closest('.column'))
    }
    expect(screen.getByRole('heading', { name: '工具・切削条件' }).closest('.column')).toBe(columnElements[0])
    expect(screen.getByRole('heading', { name: '加工範囲' }).closest('.column')).toBe(columnElements[1])
    expect(screen.getByRole('heading', { name: '生成' }).closest('.column')).toBe(columnElements[1])
    expect(screen.getByRole('heading', { name: 'プレビュー' }).closest('.column')).toBe(columnElements[2])
    expect(screen.getByLabelText('工具径（mm）').closest('section')?.querySelector('h2')?.textContent).toBe('工具・切削条件')
    const previewHeading = screen.getByRole('heading', { name: 'プレビュー' })
    expect(previewHeading.closest('.column')?.parentElement).toBe(columns)
    expect(screen.queryByRole('heading', { name: '加工範囲プレビュー' })).toBeNull()
    expect(screen.queryByRole('heading', { name: '工具経路プレビュー' })).toBeNull()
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
    expect(screen.queryByRole('img', { name: 'プレビュー' })).toBeNull()
  })

  it('UI-004,006〜009: 実際の経路を作り、XYと深さを表示する', () => {
    render(<App />)
    preparePlan()
    const svg = screen.getByRole('img', { name: 'プレビュー' })
    const previewSection = screen.getByRole('heading', { name: 'プレビュー' }).closest('section')
    expect(previewSection?.querySelector('svg')).toBe(svg)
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
    expect(screen.getByRole('alert').textContent).toContain('確認してください')
    expect(ncText()).toBe('')
    expect((screen.getByRole('button', { name: '.ncダウンロード' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('UI-011,013〜015: NC生成後の主軸指令チェック変更は古いNCを破棄する', () => {
    render(<App />)
    preparePlan()
    preparePostprocessSettings()
    generateNc()
    expect(ncText()).toMatch(/^G21 G90 G17\n/)
    expect(ncText()).not.toMatch(/^(?:S\d+|M3|M5)$/m)
    check('主軸指令を出力（S / M3 / M5）')
    expect(ncText()).toBe('')
    generateNc()
    expect(ncText()).toContain('S8000 M3\n')
    expect(ncText()).toContain('M5\nM2\n')
    check('主軸指令を出力（S / M3 / M5）')
    expect(ncText()).toBe('')
    generateNc()
    expect(ncText()).not.toBe('')
    expect(ncText()).not.toMatch(/^(?:S\d+|M3|M5)$/m)
    fill('ワーク幅（mm）', '21')
    expect(ncText()).toBe('')
    fill('ワーク幅（mm）', '20')
    generateNc()
    expect(ncText()).toBe('')
  })

  it('主軸指令の切り替えに追加確認チェックは不要', () => {
    render(<App />)
    preparePlan()
    preparePostprocessSettings()
    generateNc()
    expect(ncText()).not.toBe('')
    expect(screen.queryByLabelText('主軸準備手順を確認しました')).toBeNull()
    expect(screen.queryByLabelText('主軸を外部で管理します')).toBeNull()
    expect(screen.queryByLabelText('時計回りM3を確認しました')).toBeNull()
    check('主軸指令を出力（S / M3 / M5）')
    generateNc()
    expect(ncText()).toContain('S8000 M3\n')
    expect(ncText()).toContain('M5\nM2\n')
  })

  it('UI-017〜019: 実際のNCとファイル名で保存し、古いリビジョンは処理内でも拒否する', async () => {
    render(<App />)
    preparePlan()
    preparePostprocessSettings()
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
