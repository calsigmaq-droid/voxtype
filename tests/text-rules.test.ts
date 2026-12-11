import { describe, expect, it } from 'vitest'
import { applyRuleBasedPolish } from '@shared/text-rules'

describe('applyRuleBasedPolish', () => {
  it('removes Chinese filler words and normalizes CJK/Latin spacing', () => {
    const input = '嗯，那个，我们今天把Electron和TypeScript的架构确认一下。'
    const output = applyRuleBasedPolish(input, {
      removeFillers: true,
      normalizeSpacing: true,
      dictionary: []
    })

    expect(output).toBe('我们今天把 Electron 和 TypeScript 的架构确认一下。')
  })

  it('applies personal dictionary replacements accurately', () => {
    const input = '请把雪帕语音引擎集成到语笔项目里。'
    const output = applyRuleBasedPolish(input, {
      removeFillers: true,
      normalizeSpacing: true,
      dictionary: [
        { id: '1', spoken: '雪帕语音引擎', written: 'sherpa-onnx' },
        { id: '2', spoken: '语笔', written: 'VoxType' }
      ]
    })

    expect(output).toBe('请把 sherpa-onnx 集成到 VoxType 项目里。')
  })

  it('collapses repeated stuttering characters and English fillers', () => {
    const input = 'um, 我我我想确认一下这个 API 的返回格式，，'
    const output = applyRuleBasedPolish(input, {
      removeFillers: true,
      normalizeSpacing: true,
      dictionary: []
    })

    expect(output).toBe('我想确认一下这个 API 的返回格式，')
  })
})
