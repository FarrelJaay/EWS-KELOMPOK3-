import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap, tap, timeout } from 'rxjs';
import { CitizenReportItem } from '../../features/dashboard/dashboard-page/dashboard-page';

export interface CreateReportPayload {
  title: string;
  description: string;
  location: string;
  hazardType: string;
  hazardTypeId?: number | null;
  regionId?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  alertLevel: 'Waspada' | 'Siaga' | 'Awas' | 'Darurat';
  senderName?: string;
  photoFile?: File | null;
  photoPreviewUrl?: string | null;
}

interface LaporanWargaRequestBody {
  idJenisBencana: number;
  idWilayah?: number | null;
  judul: string;
  deskripsi: string;
  latitude?: number | null;
  longitude?: number | null;
}

@Injectable({
  providedIn: 'root',
})
export class LaporanService {
  private readonly API_BASE = 'http://localhost:8080/api';
  private readonly LAPORAN_URL = `${this.API_BASE}/laporan`;
  private readonly LOCAL_CACHE_KEY = 'lumajang_resilient_citizen_reports_v1';

  constructor(
    private http: HttpClient,
    @Inject(PLATFORM_ID) private platformId: object,
  ) {}

  private getAuthHeaders(includeJson = true): HttpHeaders {
    let headers = new HttpHeaders();
    if (includeJson) {
      headers = headers.set('Content-Type', 'application/json');
    }
    if (isPlatformBrowser(this.platformId)) {
      const token =
        localStorage.getItem('token') ||
        localStorage.getItem('accessToken') ||
        localStorage.getItem('jwt');
      if (token) {
        headers = headers.set('Authorization', `Bearer ${token}`);
      }
    }
    return headers;
  }

  getCachedReports(): CitizenReportItem[] {
    if (!isPlatformBrowser(this.platformId)) return [];
    try {
      const raw = localStorage.getItem(this.LOCAL_CACHE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  saveToCache(report: CitizenReportItem): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const current = this.getCachedReports().filter((item) => item.id !== report.id);
    const updated = [report, ...current].slice(0, 30);
    localStorage.setItem(this.LOCAL_CACHE_KEY, JSON.stringify(updated));
  }

  private attachPhotoFromBackend(report: CitizenReportItem): Observable<CitizenReportItem> {
    if (!isPlatformBrowser(this.platformId) || typeof report.id !== 'number') {
      return of(report);
    }

    const headers = this.getAuthHeaders(false);
    return this.http.get<any[]>(`${this.LAPORAN_URL}/${report.id}/lampiran`, { headers }).pipe(
      timeout(3500),
      switchMap((lampiranList) => {
        const first = Array.isArray(lampiranList) ? lampiranList[0] : null;
        if (!first || first.id == null) {
          return of(report);
        }

        return this.http
          .get(`${this.LAPORAN_URL}/${report.id}/lampiran/${first.id}/file`, {
            headers,
            responseType: 'blob',
          })
          .pipe(
            timeout(4500),
            map((blob) => ({
              ...report,
              photoUrl: URL.createObjectURL(blob),
              imageLabel: first.namaFile ?? report.imageLabel,
            })),
            catchError(() => of(report)),
          );
      }),
      catchError(() => of(report)),
    );
  }

  getReports(): Observable<CitizenReportItem[]> {
    const cached = this.getCachedReports();
    const cachedById = new Map(cached.map((c) => [String(c.id), c]));

    return this.http
      .get<any[]>(`${this.LAPORAN_URL}/saya`, { headers: this.getAuthHeaders(false) })
      .pipe(
        timeout(4000),
        switchMap((rows) => {
          if (!Array.isArray(rows) || rows.length === 0) {
            return of(cached);
          }

          const baseItems = rows.map((item, idx) =>
            this.mapApiToCitizenReport(item, idx, cachedById.get(String(item?.id))),
          );

          return forkJoin(baseItems.map((rep) => this.attachPhotoFromBackend(rep))).pipe(
            catchError(() => of(baseItems)),
          );
        }),
        catchError(() => of(cached)),
      );
  }

  createReport(payload: CreateReportPayload): Observable<CitizenReportItem> {
    const cleanTitle = payload.title.trim().slice(0, 200);
    const cleanDesc = payload.description.trim();
    const formattedDesc = `[Status: ${payload.alertLevel} | Lokasi: ${payload.location.trim() || 'Kab. Lumajang'}] ${cleanDesc}`;
    const resolvedJenisBencanaId = this.resolveJenisBencanaId(
      payload.hazardTypeId,
      payload.hazardType,
    );

    const requestBody: LaporanWargaRequestBody = {
      idJenisBencana: resolvedJenisBencanaId,
      idWilayah: payload.regionId ?? null,
      judul: cleanTitle,
      deskripsi: formattedDesc,
      latitude: payload.latitude ?? null,
      longitude: payload.longitude ?? null,
    };

    const fallbackItem: CitizenReportItem = {
      id: Date.now(),
      title: cleanTitle,
      description: cleanDesc,
      location: payload.location.trim() || 'Kab. Lumajang',
      hazardType: this.normalizeHazard(payload.hazardType),
      alertLevel: payload.alertLevel === 'Darurat' ? 'Awas' : payload.alertLevel,
      senderName: payload.senderName?.trim() || 'Warga Lumajang',
      sentAt: new Date().toLocaleString('id-ID'),
      aiVerified: false,
      imageLabel: payload.photoFile ? payload.photoFile.name : `Lampiran ${payload.hazardType}`,
      photoUrl: payload.photoPreviewUrl ?? undefined,
    };

    return this.http
      .post<any>(this.LAPORAN_URL, requestBody, { headers: this.getAuthHeaders(true) })
      .pipe(
        timeout(6000),
        switchMap((createdRes) => {
          const createdId = createdRes?.id;
          const mappedBase = this.mapApiToCitizenReport(createdRes, 0, fallbackItem);

          if (payload.photoFile && createdId != null) {
            const formData = new FormData();
            formData.append('file', payload.photoFile, payload.photoFile.name);

            return this.http
              .post<any>(`${this.LAPORAN_URL}/${createdId}/lampiran`, formData, {
                headers: this.getAuthHeaders(false),
              })
              .pipe(
                timeout(8000),
                map((lampiranRes) => ({
                  ...mappedBase,
                  photoUrl: payload.photoPreviewUrl ?? mappedBase.photoUrl,
                  imageLabel: lampiranRes?.namaFile ?? payload.photoFile!.name,
                })),
                catchError(() => of(mappedBase)),
              );
          }

          return of(mappedBase);
        }),
        catchError(() => of(fallbackItem)),
        tap((saved) => this.saveToCache(saved)),
      );
  }

  private resolveJenisBencanaId(
    hazardTypeId: number | null | undefined,
    hazardType: string,
  ): number {
    if (typeof hazardTypeId === 'number' && !Number.isNaN(hazardTypeId) && hazardTypeId > 0) {
      return hazardTypeId;
    }
    const s = hazardType.toLowerCase();
    if (s.includes('banjir')) return 1;
    if (s.includes('longsor')) return 2;
    if (
      s.includes('erupsi') ||
      s.includes('lahar') ||
      s.includes('semeru') ||
      s.includes('vulkanik')
    ) {
      return 3;
    }
    if (s.includes('angin')) return 4;
    return 3;
  }

  private normalizeHazard(val: unknown): 'Erupsi' | 'Lahar' | 'Kekeringan' {
    const s = String(val ?? '').toLowerCase();
    if (s.includes('erupsi') || s.includes('vulkanik') || s.includes('semeru')) {
      return 'Erupsi';
    }
    if (s.includes('kering') || s.includes('air')) {
      return 'Kekeringan';
    }
    return 'Lahar';
  }

  private formatDateTime(raw: unknown, fallback?: string): string {
    if (typeof raw !== 'string' || !raw.trim()) {
      return fallback ?? new Date().toLocaleString('id-ID');
    }
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) {
      return raw;
    }
    return parsed.toLocaleString('id-ID');
  }

  private mapApiToCitizenReport(
    item: any,
    idx: number,
    fallback?: CitizenReportItem,
  ): CitizenReportItem {
    const rawHazard = item?.namaJenisBencana ?? item?.hazardType ?? fallback?.hazardType ?? 'Lahar';
    const hazardType = this.normalizeHazard(rawHazard);
    const title = item?.judul ?? item?.title ?? fallback?.title ?? 'Laporan Lapangan';
    const description = item?.deskripsi ?? item?.description ?? fallback?.description ?? title;
    const statusVerifikasi = String(item?.statusVerifikasi ?? '').toUpperCase();
    const isVerified =
      statusVerifikasi.includes('TERVERIFIKASI') ||
      statusVerifikasi.includes('VERIFIED') ||
      statusVerifikasi.includes('DISETUJUI');

    return {
      id: item?.id ?? fallback?.id ?? `rep-${idx}`,
      title,
      description,
      location: item?.namaWilayah ?? item?.location ?? fallback?.location ?? 'Kab. Lumajang',
      hazardType,
      alertLevel: fallback?.alertLevel ?? 'Waspada',
      senderName: item?.namaPelapor ?? item?.senderName ?? fallback?.senderName ?? 'Warga Lumajang',
      sentAt: this.formatDateTime(item?.waktuLaporan ?? item?.sentAt, fallback?.sentAt),
      aiVerified: isVerified || Boolean(item?.aiVerified ?? false),
      imageLabel: fallback?.imageLabel ?? `Foto ${hazardType}`,
      photoUrl: fallback?.photoUrl,
    };
  }
}
