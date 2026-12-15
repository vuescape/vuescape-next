import { describe, expect, it, vi } from 'vitest'
import type { Router } from 'vue-router'

import { ReportPaneKind } from '../../../feature/ReportPaneKind'
import { handleActionAsync } from '../ActionHandlers'
import type { InvokeAction } from '../InvokeAction'
import type { LoadAction } from '../LoadAction'

describe('handleActionAsync', () => {
  const router = {} as Router
  const invokeAction: InvokeAction = {
    typeName: 'action.invoke',
    payload: {
      url: 'https://api.example.com/Lockers/1/Files/2/Hold',
      confirmMessage: 'Put on hold?',
    },
  }

  it('should pass an invoke action to the host invokeAsync', async () => {
    // Arrange
    const loadReport = vi.fn()
    const invokeAsync = vi.fn().mockResolvedValue(undefined)

    // Act
    await handleActionAsync(
      { action: invokeAction, paneKind: ReportPaneKind.None },
      router,
      loadReport,
      invokeAsync,
    )

    // Assert
    expect(invokeAsync).toHaveBeenCalledWith(invokeAction)
    expect(loadReport).not.toHaveBeenCalled()
  })

  it('should throw for an invoke action when the host supplies no invokeAsync', async () => {
    await expect(
      handleActionAsync({ action: invokeAction, paneKind: ReportPaneKind.None }, router, vi.fn()),
    ).rejects.toThrow(
      'No handler for action.invoke: https://api.example.com/Lockers/1/Files/2/Hold',
    )
  })

  it('should refuse a load action, which the component that shows its content carries out', async () => {
    const loadAction: LoadAction = {
      typeName: 'action.load',
      payload: { url: 'https://api.example.com/Processing?tab=failures' },
    }

    await expect(
      handleActionAsync({ action: loadAction, paneKind: ReportPaneKind.None }, router, vi.fn()),
    ).rejects.toThrow('https://api.example.com/Processing?tab=failures')
  })
})
