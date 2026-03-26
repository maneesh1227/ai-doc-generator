import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class DocService {
  private apiUrl = 'http://localhost:3000/generate-doc';

  constructor(private http: HttpClient) {}

  generateDocument(data: any): Observable<Blob> {
    // 'blob' is required for binary file downloads (PDFs)
    return this.http.post(this.apiUrl, data, { responseType: 'blob' });
  }
}
