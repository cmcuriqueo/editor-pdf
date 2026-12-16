import { DOCUMENT, isPlatformBrowser } from '@angular/common'
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  Inject,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  Output,
  PLATFORM_ID,
  SimpleChanges,
  ViewChild,
} from '@angular/core'
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser'

export type PliegoPdfSource = Blob | ArrayBuffer

export interface PliegoPdfExport {
  blob: Blob
  fileName: string
  mimeType: string
  project: boolean
}

type EditorMessage =
  | { type: 'pliego:ready' }
  | { type: 'pliego:loaded'; name: string }
  | { type: 'pliego:error'; message: string }
  | {
      type: 'pliego:export'
      name: string
      mimeType: string
      project: boolean
      data: ArrayBuffer
    }

@Component({
  selector: 'pliego-pdf-editor',
  standalone: true,
  template: `
    @if (embedUrl) {
      <iframe
        #frame
        title="Editor de PDF"
        [src]="embedUrl"
        allow="clipboard-read; clipboard-write"
      ></iframe>
    }
  `,
  styles: `
    :host {
      display: block;
      min-height: 36rem;
    }

    iframe {
      display: block;
      width: 100%;
      height: 100%;
      min-height: inherit;
      border: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PliegoPdfEditorComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) editorUrl = ''
  @Input() pdf: PliegoPdfSource | null = null
  @Input() fileName = 'Documento.pdf'

  @Output() readonly ready = new EventEmitter<void>()
  @Output() readonly loaded = new EventEmitter<string>()
  @Output() readonly exported = new EventEmitter<PliegoPdfExport>()
  @Output() readonly editorError = new EventEmitter<string>()

  @ViewChild('frame') private frame?: ElementRef<HTMLIFrameElement>

  embedUrl?: SafeResourceUrl
  private editorOrigin = ''
  private editorReady = false
  private pending?: {
    pdf: PliegoPdfSource
    fileName: string
    sequence: number
  }
  private sequence = 0
  private readonly browser: boolean
  private readonly onMessage = (event: MessageEvent<unknown>) =>
    this.receive(event)

  constructor(
    @Inject(DOCUMENT) private readonly document: Document,
    @Inject(PLATFORM_ID) platformId: object,
    private readonly sanitizer: DomSanitizer,
    private readonly zone: NgZone,
  ) {
    this.browser = isPlatformBrowser(platformId)
    this.document.defaultView?.addEventListener('message', this.onMessage)
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['editorUrl']) this.configureUrl()
    if (changes['pdf'] && this.pdf) void this.openPdf(this.pdf, this.fileName)
  }

  ngOnDestroy(): void {
    this.document.defaultView?.removeEventListener('message', this.onMessage)
  }

  async openPdf(
    pdf: PliegoPdfSource,
    fileName = 'Documento.pdf',
  ): Promise<void> {
    const sequence = ++this.sequence
    this.pending = { pdf, fileName, sequence }
    if (!this.editorReady) return

    const data = pdf instanceof Blob ? await pdf.arrayBuffer() : pdf.slice(0)
    if (sequence !== this.sequence || !this.editorReady) return
    this.pending = undefined
    this.frame?.nativeElement.contentWindow?.postMessage(
      { type: 'pliego:open', name: fileName, data },
      this.editorOrigin,
      [data],
    )
  }

  private configureUrl(): void {
    this.editorReady = false
    this.embedUrl = undefined
    if (!this.browser || !this.editorUrl) return

    const url = new URL(this.editorUrl, this.document.baseURI)
    const parentOrigin = this.document.defaultView?.location.origin
    if (!parentOrigin) return
    url.searchParams.set('embed', '1')
    url.searchParams.set('parentOrigin', parentOrigin)
    this.editorOrigin = url.origin
    this.embedUrl = this.sanitizer.bypassSecurityTrustResourceUrl(url.href)
  }

  private receive(event: MessageEvent<unknown>): void {
    if (
      event.source !== this.frame?.nativeElement.contentWindow ||
      event.origin !== this.editorOrigin ||
      !this.isEditorMessage(event.data)
    )
      return

    const message = event.data as EditorMessage
    this.zone.run(() => {
      if (message.type === 'pliego:ready') {
        this.editorReady = true
        this.ready.emit()
        if (this.pending)
          void this.openPdf(this.pending.pdf, this.pending.fileName)
      } else if (message.type === 'pliego:loaded') {
        this.loaded.emit(message.name)
      } else if (message.type === 'pliego:error') {
        this.editorError.emit(message.message)
      } else {
        this.exported.emit({
          blob: new Blob([message.data], { type: message.mimeType }),
          fileName: message.name,
          mimeType: message.mimeType,
          project: message.project,
        })
      }
    })
  }

  private isEditorMessage(value: unknown): value is EditorMessage {
    if (!value || typeof value !== 'object' || !('type' in value)) return false
    const message = value as Partial<EditorMessage>
    if (message.type === 'pliego:ready') return true
    if (message.type === 'pliego:loaded')
      return 'name' in message && typeof message.name === 'string'
    if (message.type === 'pliego:error')
      return 'message' in message && typeof message.message === 'string'
    return (
      message.type === 'pliego:export' &&
      'name' in message &&
      typeof message.name === 'string' &&
      'mimeType' in message &&
      typeof message.mimeType === 'string' &&
      'project' in message &&
      typeof message.project === 'boolean' &&
      'data' in message &&
      message.data instanceof ArrayBuffer
    )
  }
}
