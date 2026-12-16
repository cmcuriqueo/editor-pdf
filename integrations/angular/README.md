# @pliego/angular

Componente Angular standalone para cargar un PDF en Pliego y recibir el archivo editado como `Blob`.

## Compilar

```bash
npm ci
npm run build
```

El paquete queda en `../../dist/angular`.

## Uso

```ts
import { Component, OnInit } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import {
  PliegoPdfEditorComponent,
  type PliegoPdfExport,
} from "@pliego/angular";

@Component({
  selector: "app-report-editor",
  standalone: true,
  imports: [PliegoPdfEditorComponent],
  template: `
    <pliego-pdf-editor
      editorUrl="https://pdf-editor.example.com/"
      [pdf]="report"
      fileName="reporte.pdf"
      (exported)="save($event)"
      (editorError)="error = $event"
    />
    @if (error) {
      <p role="alert">{{ error }}</p>
    }
  `,
})
export class ReportEditorComponent implements OnInit {
  report: Blob | null = null;
  error = "";

  constructor(private readonly http: HttpClient) {}

  ngOnInit(): void {
    this.http
      .get("/api/reports/42/pdf", { responseType: "blob" })
      .subscribe((pdf) => (this.report = pdf));
  }

  save(result: PliegoPdfExport): void {
    if (result.project) return;
    this.http.put("/api/reports/42/pdf", result.blob).subscribe();
  }
}
```

También se puede usar `@ViewChild(PliegoPdfEditorComponent)` y llamar:

```ts
await editor.openPdf(pdfBlob, "reporte.pdf");
```

## Configuración del servicio Pliego

El origen exacto de Angular debe estar autorizado en la política CSP:

```bash
PLIEGO_HOST=0.0.0.0 \
PLIEGO_TRUSTED_HOSTS=pdf-editor.example.com \
PLIEGO_FRAME_ANCESTORS=https://app.example.com \
python app.py --server --port 5193
```

En producción, publica Pliego detrás del mismo proxy autenticado que la aplicación. No expongas directamente el proceso Flask a Internet.
