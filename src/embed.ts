const params = new URLSearchParams(window.location.search)
const configuredParentOrigin = params.get('parentOrigin')

export const embed = {
  enabled: params.get('embed') === '1' && !!configuredParentOrigin,
  parentOrigin: configuredParentOrigin,
}

export type OpenPdfMessage = {
  type: 'pliego:open'
  name: string
  data: ArrayBuffer
}

export type HostMessage = OpenPdfMessage

export function isTrustedHostMessage(
  event: MessageEvent,
): event is MessageEvent<HostMessage> {
  return (
    embed.enabled &&
    event.source === window.parent &&
    event.origin === embed.parentOrigin &&
    !!event.data &&
    event.data.type === 'pliego:open' &&
    typeof event.data.name === 'string' &&
    event.data.data instanceof ArrayBuffer
  )
}

export function notifyHost(
  message:
    | { type: 'pliego:ready' }
    | { type: 'pliego:loaded'; name: string }
    | { type: 'pliego:error'; message: string }
    | {
        type: 'pliego:export'
        name: string
        mimeType: string
        project: boolean
        data: ArrayBuffer
      },
  transfer: Transferable[] = [],
) {
  if (!embed.enabled || window.parent === window) return
  window.parent.postMessage(message, embed.parentOrigin!, transfer)
}

export async function deliverFile(blob: Blob, name: string, project = false) {
  if (!embed.enabled) return false
  const data = await blob.arrayBuffer()
  notifyHost(
    {
      type: 'pliego:export',
      name,
      mimeType: blob.type || 'application/octet-stream',
      project,
      data,
    },
    [data],
  )
  return true
}
