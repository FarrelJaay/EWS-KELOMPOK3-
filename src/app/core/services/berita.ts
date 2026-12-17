import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { Observable, of } from 'rxjs';

export interface BeritaAlam {
  id: number;
  judul: string;
  kategori: string;
  wilayahNama: string;
  ringkasanDampak: string;
  deskripsi: string;
  sumber?: string;
  fotoPath?: string | null;
  dibuatPada?: string;
}

export interface BeritaFormPayload {
  judul: string;
  kategori: string;
  wilayahNama: string;
  ringkasanDampak: string;
  deskripsi: string;
  sumber?: string;
  foto?: File | null;
}

@Injectable({ providedIn: 'root' })
export class BeritaService {
  private readonly baseUrl = 'http://localhost:8080/api/berita';

  constructor(
    private http: HttpClient,
    @Inject(PLATFORM_ID) private platformId: object,
  ) {}

  private get isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  getAllBerita(): Observable<BeritaAlam[]> {
    if (!this.isBrowser) return of([]);
    // Authorization dipasang oleh authInterceptor dari Auth.getToken().
    return this.http.get<BeritaAlam[]>(this.baseUrl);
  }

  createBerita(payload: BeritaFormPayload): Observable<BeritaAlam> {
    return this.http.post<BeritaAlam>(this.baseUrl, this.buildFormData(payload));
  }

  updateBerita(id: number, payload: BeritaFormPayload): Observable<BeritaAlam> {
    return this.http.put<BeritaAlam>(`${this.baseUrl}/${id}`, this.buildFormData(payload));
  }

  deleteBerita(id: number): Observable<unknown> {
    return this.http.delete(`${this.baseUrl}/${id}`);
  }

  getFotoBlob(id: number): Observable<Blob | null> {
    if (!this.isBrowser) return of(null);
    return this.http.get(`${this.baseUrl}/${id}/foto`, { responseType: 'blob' });
  }

  private buildFormData(payload: BeritaFormPayload): FormData {
    const formData = new FormData();
    formData.append('judul', payload.judul.trim());
    formData.append('kategori', payload.kategori.trim());
    formData.append('wilayahNama', payload.wilayahNama.trim());
    formData.append('ringkasanDampak', payload.ringkasanDampak.trim());
    formData.append('deskripsi', payload.deskripsi.trim());
    if (payload.sumber?.trim()) formData.append('sumber', payload.sumber.trim());
    if (payload.foto) formData.append('foto', payload.foto);
    return formData;
  }
}
