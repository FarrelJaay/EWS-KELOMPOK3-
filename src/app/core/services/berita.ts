import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';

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

@Injectable({
  providedIn: 'root',
})
export class BeritaService {
  private readonly baseUrl = 'http://localhost:8080/api/berita';

  constructor(private http: HttpClient) {}

  private getAuthHeaders(): HttpHeaders {
    const token =
      localStorage.getItem('token') ||
      localStorage.getItem('access_token') ||
      localStorage.getItem('jwt') ||
      '';
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }

  getAllBerita(): Observable<BeritaAlam[]> {
    return this.http.get<BeritaAlam[]>(this.baseUrl, {
      headers: this.getAuthHeaders(),
    });
  }

  createBerita(payload: BeritaFormPayload): Observable<BeritaAlam> {
    const formData = this.buildFormData(payload);
    return this.http.post<BeritaAlam>(this.baseUrl, formData, {
      headers: this.getAuthHeaders(),
    });
  }

  updateBerita(id: number, payload: BeritaFormPayload): Observable<BeritaAlam> {
    const formData = this.buildFormData(payload);
    return this.http.put<BeritaAlam>(`${this.baseUrl}/${id}`, formData, {
      headers: this.getAuthHeaders(),
    });
  }

  deleteBerita(id: number): Observable<unknown> {
    return this.http.delete(`${this.baseUrl}/${id}`, {
      headers: this.getAuthHeaders(),
    });
  }

  getFotoBlob(id: number): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/${id}/foto`, {
      headers: this.getAuthHeaders(),
      responseType: 'blob',
    });
  }

  private buildFormData(payload: BeritaFormPayload): FormData {
    const fd = new FormData();
    fd.append('judul', payload.judul.trim());
    fd.append('kategori', payload.kategori.trim());
    fd.append('wilayahNama', payload.wilayahNama.trim());
    fd.append('ringkasanDampak', payload.ringkasanDampak.trim());
    fd.append('deskripsi', payload.deskripsi.trim());
    if (payload.sumber && payload.sumber.trim()) {
      fd.append('sumber', payload.sumber.trim());
    }
    if (payload.foto) {
      fd.append('foto', payload.foto);
    }
    return fd;
  }
}
