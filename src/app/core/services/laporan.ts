import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Inject, Injectable, PLATFORM_ID } from '@angular/core';

import {
  Observable,
  catchError,
  forkJoin,
  map,
  of,
  switchMap,
  tap,
  timeout,
  throwError,
} from 'rxjs';

import type { CitizenReportItem } from '../../features/dashboard/dashboard-page/dashboard-page';
import { Auth } from './auth';

// =====================================================
// INTERFACE PAYLOAD LAPORAN
// =====================================================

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

// =====================================================
// INTERFACE REQUEST BACKEND
// =====================================================

interface LaporanWargaRequestBody {
  idJenisBencana: number;
  idWilayah?: number | null;
  judul: string;
  deskripsi: string;
  latitude?: number | null;
  longitude?: number | null;
}

// =====================================================
// INTERFACE JENIS BENCANA
// =====================================================

interface JenisBencanaApi {
  id?: number;
  idJenisBencana?: number;
  nama?: string;
  namaJenisBencana?: string;
  namaBencana?: string;
  aktif?: boolean;
}

// =====================================================
// SERVICE LAPORAN
// =====================================================

@Injectable({
  providedIn: 'root',
})
export class LaporanService {
  private readonly API_BASE = 'http://localhost:8080/api';

  private readonly LAPORAN_URL =
    `${this.API_BASE}/laporan`;

  private readonly JENIS_BENCANA_URL =
    `${this.API_BASE}/jenis-bencana`;

  // =====================================================
  // CACHE BERDASARKAN PENGGUNA
  // =====================================================

  private get localCacheKey(): string {
    const userId =
      this.auth.getCurrentUser()?.id ?? 'anonymous';

    return `lumajang_resilient_citizen_reports_${userId}`;
  }

  constructor(
    private http: HttpClient,
    @Inject(PLATFORM_ID) private platformId: object,
    private auth: Auth,
  ) {}

  // =====================================================
  // HEADER HTTP
  // =====================================================

  private getAuthHeaders(
    includeJson = true,
  ): HttpHeaders {
    let headers = new HttpHeaders();

    if (includeJson) {
      headers = headers.set(
        'Content-Type',
        'application/json',
      );
    }

    const token = this.auth.getToken();

    if (token) {
      headers = headers.set(
        'Authorization',
        `Bearer ${token}`,
      );
    }

    return headers;
  }

  // =====================================================
  // CACHE LAPORAN
  // =====================================================

  getCachedReports(): CitizenReportItem[] {
    if (!isPlatformBrowser(this.platformId)) {
      return [];
    }

    try {
      const raw = localStorage.getItem(
        this.localCacheKey,
      );

      if (!raw) {
        return [];
      }

      const parsed = JSON.parse(raw);

      if (!Array.isArray(parsed)) {
        return [];
      }

      return parsed.map((item) => ({
        ...item,
        photoUrl:
          typeof item?.photoUrl === 'string' &&
          item.photoUrl.startsWith('blob:')
            ? undefined
            : item?.photoUrl,
      }));
    } catch {
      return [];
    }
  }

  saveToCache(report: CitizenReportItem): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const safeReport: CitizenReportItem = {
      ...report,
      photoUrl: report.photoUrl?.startsWith('blob:')
        ? undefined
        : report.photoUrl,
    };

    const current = this.getCachedReports().filter(
      (item) =>
        String(item.id) !== String(safeReport.id),
    );

    const updated = [
      safeReport,
      ...current,
    ].slice(0, 30);

    localStorage.setItem(
      this.localCacheKey,
      JSON.stringify(updated),
    );
  }

  removeFromCache(id: number | string): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const updated = this.getCachedReports().filter(
      (item) => String(item.id) !== String(id),
    );

    localStorage.setItem(
      this.localCacheKey,
      JSON.stringify(updated),
    );
  }

  // =====================================================
  // FOTO: MEMBUAT THUMBNAIL
  // =====================================================

  private fileToThumbnailDataUrl(
    file: File,
  ): Promise<string | undefined> {
    return new Promise((resolve) => {
      if (!isPlatformBrowser(this.platformId)) {
        resolve(undefined);
        return;
      }

      const reader = new FileReader();

      reader.onload = () => {
        const img = new Image();

        img.onload = () => {
          const maxW = 480;

          const scale =
            img.width > maxW
              ? maxW / img.width
              : 1;

          const canvas =
            document.createElement('canvas');

          canvas.width = Math.round(
            img.width * scale,
          );

          canvas.height = Math.round(
            img.height * scale,
          );

          const ctx = canvas.getContext('2d');

          if (!ctx) {
            resolve(
              typeof reader.result === 'string'
                ? reader.result
                : undefined,
            );
            return;
          }

          ctx.drawImage(
            img,
            0,
            0,
            canvas.width,
            canvas.height,
          );

          resolve(
            canvas.toDataURL('image/jpeg', 0.78),
          );
        };

        img.onerror = () => resolve(undefined);

        img.src = String(reader.result);
      };

      reader.onerror = () => resolve(undefined);

      reader.readAsDataURL(file);
    });
  }

  // =====================================================
  // MENGAMBIL FOTO LAPORAN MILIK PENGGUNA
  // =====================================================

  private attachPhotoFromBackend(
    report: CitizenReportItem,
  ): Observable<CitizenReportItem> {
    if (
      !isPlatformBrowser(this.platformId) ||
      typeof report.id !== 'number'
    ) {
      return of(report);
    }

    const headers = this.getAuthHeaders(false);

    return this.http
      .get<any[]>(
        `${this.LAPORAN_URL}/${report.id}/lampiran`,
        { headers },
      )
      .pipe(
        timeout(3500),

        switchMap((lampiranList) => {
          const first = Array.isArray(lampiranList)
            ? lampiranList[0]
            : null;

          if (!first || first.id == null) {
            return of(report);
          }

          return this.http
            .get(
              `${this.LAPORAN_URL}/${report.id}/lampiran/${first.id}/file`,
              {
                headers,
                responseType: 'blob',
              },
            )
            .pipe(
              timeout(4500),

              map((blob) => ({
                ...report,
                photoUrl: URL.createObjectURL(blob),
                imageLabel:
                  first.namaFile ?? report.imageLabel,
              })),

              catchError(() => of(report)),
            );
        }),

        catchError(() => of(report)),
      );
  }

  // =====================================================
  // MENGAMBIL JENIS BENCANA DARI BACKEND
  // =====================================================

  private getJenisBencana(): Observable<JenisBencanaApi[]> {
    return this.http
      .get<any>(
        this.JENIS_BENCANA_URL,
        {
          headers: this.getAuthHeaders(false),
        },
      )
      .pipe(
        timeout(6000),

        map((response) => {
          if (Array.isArray(response)) {
            return response;
          }

          if (Array.isArray(response?.content)) {
            return response.content;
          }

          if (Array.isArray(response?.data)) {
            return response.data;
          }

          if (Array.isArray(response?.items)) {
            return response.items;
          }

          throw new Error(
            'Format data jenis bencana dari backend tidak sesuai.',
          );
        }),
      );
  }

  // =====================================================
  // NORMALISASI NAMA JENIS BENCANA
  // =====================================================

  private normalizeJenisBencana(
    value: unknown,
  ): string {
    return String(value ?? '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
  }

  // =====================================================
  // MENCARI ID JENIS BENCANA
  // =====================================================

  private resolveJenisBencanaId(
    hazardTypeId: number | null | undefined,
    hazardType: string,
  ): Observable<number> {
    if (
      typeof hazardTypeId === 'number' &&
      Number.isInteger(hazardTypeId) &&
      hazardTypeId > 0
    ) {
      return of(hazardTypeId);
    }

    return this.getJenisBencana().pipe(
      map((jenisList) => {
        const selected =
          this.normalizeJenisBencana(hazardType);

        const aliases: Record<string, string[]> = {
          ERUPSI: [
            'ERUPSI',
            'VULKANIK',
            'GUNUNGERUPSI',
          ],

          LAHAR: [
            'LAHAR',
            'LAHARHUJAN',
          ],

          KEKERINGAN: [
            'KEKERINGAN',
            'KERING',
            'KRISIS AIR',
          ],
        };

        let possibleNames: string[] = [];

        if (
          selected.includes('ERUPSI') ||
          selected.includes('VULKANIK') ||
          selected.includes('SEMERU')
        ) {
          possibleNames = aliases['ERUPSI'];
        } else if (
          selected.includes('LAHAR')
        ) {
          possibleNames = aliases['LAHAR'];
        } else if (
          selected.includes('KERING') ||
          selected.includes('AIR')
        ) {
          possibleNames = aliases['KEKERINGAN'];
        }

        const found = jenisList.find((item) => {
          const id = Number(
            item.id ?? item.idJenisBencana,
          );

          const nama = this.normalizeJenisBencana(
            item.namaJenisBencana ??
            item.namaBencana ??
            item.nama,
          );

          return (
            Number.isInteger(id) &&
            id > 0 &&
            possibleNames.some((alias) =>
              nama.includes(
                this.normalizeJenisBencana(alias),
              ),
            )
          );
        });

        const id = Number(
          found?.id ?? found?.idJenisBencana,
        );

        if (
          !found ||
          !Number.isInteger(id) ||
          id <= 0
        ) {
          throw new Error(
            `Jenis bencana "${hazardType}" tidak ditemukan pada /api/jenis-bencana.`,
          );
        }

        return id;
      }),
    );
  }

  // =====================================================
  // FORMAT TANGGAL
  // =====================================================

  private formatDateTime(
    raw: unknown,
    fallback?: string,
  ): string {
    if (
      typeof raw !== 'string' ||
      !raw.trim()
    ) {
      return (
        fallback ??
        new Date().toLocaleString('id-ID')
      );
    }

    const parsed = new Date(raw);

    if (Number.isNaN(parsed.getTime())) {
      return raw;
    }

    return parsed.toLocaleString('id-ID');
  }

  // =====================================================
  // NORMALISASI JENIS BENCANA KE FRONTEND
  // =====================================================

  private normalizeHazard(
    val: unknown,
  ): 'Erupsi' | 'Lahar' | 'Kekeringan' {
    const s = String(val ?? '').toLowerCase();

    if (
      s.includes('erupsi') ||
      s.includes('vulkanik') ||
      s.includes('semeru')
    ) {
      return 'Erupsi';
    }

    if (
      s.includes('kering') ||
      s.includes('air')
    ) {
      return 'Kekeringan';
    }

    return 'Lahar';
  }

  // =====================================================
  // MEMISAHKAN DESKRIPSI DARI INFORMASI FORMULIR
  // =====================================================

  private extractLocation(
    description: string,
  ): string | undefined {
    const match = description.match(
      /\bLokasi:\s*([^\]]+)/i,
    );

    return match?.[1]?.trim() || undefined;
  }

  private cleanDescription(
    description: string,
  ): string {
    return description
      .replace(
        /^\[Status:\s*[^\]]+\]\s*/i,
        '',
      )
      .trim();
  }

  private extractAlertLevel(
    description: string,
    fallback?: CitizenReportItem['alertLevel'],
  ): CitizenReportItem['alertLevel'] {
    const match = description.match(
      /^\[Status:\s*([^|\]]+)/i,
    );

    const value = String(
      match?.[1] ?? fallback ?? 'Waspada',
    ).trim().toLowerCase();

    if (value === 'darurat' || value === 'awas') {
      return 'Awas';
    }

    if (value === 'siaga') {
      return 'Siaga';
    }

    return 'Waspada';
  }

  // =====================================================
  // MAPPING RESPONSE BACKEND KE FRONTEND
  // =====================================================

  private mapApiToCitizenReport(
    item: any,
    idx: number,
    fallback?: CitizenReportItem,
  ): CitizenReportItem {
    const rawHazard =
      item?.namaJenisBencana ??
      item?.hazardType ??
      fallback?.hazardType ??
      'Lahar';

    const hazardType =
      this.normalizeHazard(rawHazard);

    const title =
      item?.judul ??
      item?.title ??
      fallback?.title ??
      'Laporan Lapangan';

    const rawDescription = String(
      item?.deskripsi ??
      item?.description ??
      fallback?.description ??
      title,
    );

    const locationFromDescription =
      this.extractLocation(rawDescription);

    const description =
      this.cleanDescription(rawDescription);

    const statusVerifikasi = String(
      item?.statusVerifikasi ??
      fallback?.statusVerifikasi ??
      'MENUNGGU',
    ).toUpperCase();

    return {
      id:
        item?.id ??
        fallback?.id ??
        `rep-${idx}`,

      title,

      description:
        description ||
        fallback?.description ||
        title,

      location:
        item?.namaWilayah ||
        item?.location ||
        locationFromDescription ||
        fallback?.location ||
        'Kab. Lumajang',

      hazardType,

      alertLevel: this.extractAlertLevel(
        rawDescription,
        fallback?.alertLevel,
      ),

      senderName:
        item?.namaPelapor ??
        item?.senderName ??
        fallback?.senderName ??
        'Warga Lumajang',

      sentAt: this.formatDateTime(
        item?.waktuLaporan ??
        item?.createdAt ??
        item?.sentAt,
        fallback?.sentAt,
      ),

      // Status verifikasi ADMIN bukan validasi AI.
      // AI hanya true jika backend memang memberikan aiVerified: true.
      aiVerified: Boolean(
        item?.aiVerified ??
        fallback?.aiVerified ??
        false,
      ),

      statusVerifikasi,

      catatanPetugas:
        item?.catatanPetugas ??
        fallback?.catatanPetugas ??
        null,

      imageLabel:
        fallback?.imageLabel ??
        `Foto ${hazardType}`,

      photoUrl: fallback?.photoUrl,
    };
  }

  // =====================================================
  // MENGAMBIL LAPORAN MILIK WARGA / SEMUA LAPORAN ADMIN
  // =====================================================

  getReports(): Observable<CitizenReportItem[]> {
    const cached = this.getCachedReports();

    const cachedById = new Map(
      cached.map((item) => [
        String(item.id),
        item,
      ]),
    );

    const endpoint = this.auth.hasRole('ADMIN')
      ? this.LAPORAN_URL
      : `${this.LAPORAN_URL}/saya`;

    return this.http
      .get<any[]>(
        endpoint,
        {
          headers: this.getAuthHeaders(false),
        },
      )
      .pipe(
        timeout(6000),

        switchMap((rows) => {
          if (!Array.isArray(rows)) {
            return of([]);
          }

          if (rows.length === 0) {
            return of([]);
          }

          const baseItems = rows.map(
            (item, index) =>
              this.mapApiToCitizenReport(
                item,
                index,
                cachedById.get(String(item?.id)),
              ),
          );

          return forkJoin(
            baseItems.map((report) =>
              this.attachPhotoFromBackend(report),
            ),
          ).pipe(
            catchError(() => of(baseItems)),
          );
        }),

        catchError((error) => {
          if (
            error?.status === 401 ||
            error?.status === 403
          ) {
            return throwError(() => error);
          }

          return of(cached);
        }),
      );
  }

  // =====================================================
  // MENGAMBIL LAPORAN YANG SUDAH DIVERIFIKASI
  // =====================================================

  getPublicReports(): Observable<CitizenReportItem[]> {
    return this.http
      .get<any[]>(
        `${this.LAPORAN_URL}/publik`,
      )
      .pipe(
        timeout(6000),

        map((rows) => {
          if (!Array.isArray(rows)) {
            return [];
          }

          return rows
            .filter(
              (item) =>
                String(
                  item?.statusVerifikasi ?? '',
                ).toUpperCase() === 'DIVERIFIKASI',
            )
            .map((item, index) =>
              this.mapApiToCitizenReport(
                item,
                index,
              ),
            );
        }),
      );
  }

  // =====================================================
  // VERIFIKASI LAPORAN OLEH ADMIN
  // =====================================================

  verifyReport(
    id: number | string,
    statusVerifikasi: 'DIVERIFIKASI' | 'DITOLAK',
    catatanPetugas = '',
  ): Observable<any> {
    if (typeof id !== 'number') {
      return throwError(
        () =>
          new Error(
            'ID laporan dari server tidak valid.',
          ),
      );
    }

    return this.http
      .patch<any>(
        `${this.LAPORAN_URL}/${id}/verifikasi`,
        {
          statusVerifikasi,
          catatanPetugas,
        },
        {
          headers: this.getAuthHeaders(true),
        },
      )
      .pipe(timeout(6000));
  }

  // =====================================================
  // MEMBUAT LAPORAN WARGA
  // =====================================================

  createReport(
    payload: CreateReportPayload,
  ): Observable<CitizenReportItem> {
    const cleanTitle =
      payload.title.trim().slice(0, 200);

    const cleanDesc =
      payload.description.trim();

    const location =
      payload.location.trim() ||
      'Kab. Lumajang';

    const formattedDesc =
      `[Status: ${payload.alertLevel} | Lokasi: ${location}] ${cleanDesc}`;

    const preparePhoto$ = payload.photoFile
      ? new Observable<string | undefined>((sub) => {
          this.fileToThumbnailDataUrl(
            payload.photoFile!,
          ).then((dataUrl) => {
            sub.next(dataUrl);
            sub.complete();
          });
        })
      : of(
          payload.photoPreviewUrl &&
          !payload.photoPreviewUrl.startsWith('blob:')
            ? payload.photoPreviewUrl
            : undefined,
        );

    return this.resolveJenisBencanaId(
      payload.hazardTypeId,
      payload.hazardType,
    ).pipe(
      switchMap((jenisBencanaId) => {
        const requestBody: LaporanWargaRequestBody = {
          idJenisBencana: jenisBencanaId,
          idWilayah: payload.regionId ?? null,
          judul: cleanTitle,
          deskripsi: formattedDesc,
          latitude: payload.latitude ?? null,
          longitude: payload.longitude ?? null,
        };

        return preparePhoto$.pipe(
          switchMap((persistentPhotoUrl) => {
            const fallbackItem: CitizenReportItem = {
              id: 0,
              title: cleanTitle,
              description: cleanDesc,
              location,
              hazardType: this.normalizeHazard(
                payload.hazardType,
              ),
              alertLevel:
                payload.alertLevel === 'Darurat'
                  ? 'Awas'
                  : payload.alertLevel,
              senderName:
                payload.senderName?.trim() ||
                'Warga Lumajang',
              sentAt: new Date().toLocaleString('id-ID'),
              aiVerified: false,
              statusVerifikasi: 'MENUNGGU',
              catatanPetugas: null,
              imageLabel: payload.photoFile
                ? payload.photoFile.name
                : `Lampiran ${payload.hazardType}`,
              photoUrl: persistentPhotoUrl,
            };

            return this.http
              .post<any>(
                this.LAPORAN_URL,
                requestBody,
                {
                  headers: this.getAuthHeaders(true),
                },
              )
              .pipe(
                timeout(6000),

                switchMap((createdRes) => {
                  if (createdRes?.id == null) {
                    return throwError(
                      () =>
                        new Error(
                          'Backend tidak mengembalikan ID laporan.',
                        ),
                    );
                  }

                  const mappedBase =
                    this.mapApiToCitizenReport(
                      createdRes,
                      0,
                      fallbackItem,
                    );

                  // Upload foto setelah laporan berhasil disimpan.
                  if (payload.photoFile) {
                    const formData = new FormData();

                    formData.append(
                      'file',
                      payload.photoFile,
                      payload.photoFile.name,
                    );

                    return this.http
                      .post<any>(
                        `${this.LAPORAN_URL}/${createdRes.id}/lampiran`,
                        formData,
                        {
                          headers: this.getAuthHeaders(false),
                        },
                      )
                      .pipe(
                        timeout(8000),

                        map((lampiranRes) => ({
                          ...mappedBase,
                          photoUrl: persistentPhotoUrl,
                          imageLabel:
                            lampiranRes?.namaFile ??
                            payload.photoFile!.name,
                        })),

                        catchError(() =>
                          of(mappedBase),
                        ),
                      );
                  }

                  return of(mappedBase);
                }),

                tap((saved) => {
                  this.saveToCache(saved);
                }),
              );
          }),
        );
      }),
    );
  }

  // =====================================================
  // UPDATE LAPORAN
  // =====================================================

  updateReport(
    id: number | string,
    updated: CitizenReportItem,
  ): Observable<CitizenReportItem> {
    const cleanTitle =
      updated.title.trim().slice(0, 200);

    const cleanDesc = (
      updated.description || updated.title
    ).trim();

    const level =
      updated.alertLevel ?? 'Waspada';

    const location =
      updated.location.trim() ||
      'Kab. Lumajang';

    const formattedDesc =
      `[Status: ${level} | Lokasi: ${location}] ${cleanDesc}`;

    const nextItem: CitizenReportItem = {
      ...updated,
      title: cleanTitle,
      description: cleanDesc,
      location,
    };

    return this.resolveJenisBencanaId(
      null,
      updated.hazardType,
    ).pipe(
      switchMap((jenisBencanaId) => {
        const requestBody: LaporanWargaRequestBody = {
          idJenisBencana: jenisBencanaId,
          idWilayah: null,
          judul: cleanTitle,
          deskripsi: formattedDesc,
          latitude: null,
          longitude: null,
        };

        return this.http
          .put<any>(
            `${this.LAPORAN_URL}/${id}`,
            requestBody,
            {
              headers: this.getAuthHeaders(true),
            },
          )
          .pipe(
            timeout(6000),

            map((res) =>
              this.mapApiToCitizenReport(
                res,
                0,
                nextItem,
              ),
            ),

            tap((saved) => {
              this.saveToCache(saved);
            }),
          );
      }),
    );
  }

  // =====================================================
  // HAPUS LAPORAN
  // =====================================================

  deleteReport(
    id: number | string,
  ): Observable<void> {
    if (typeof id !== 'number') {
      return throwError(
        () =>
          new Error(
            'ID laporan dari server tidak valid.',
          ),
      );
    }

    return this.http
      .delete<void>(
        `${this.LAPORAN_URL}/${id}`,
        {
          headers: this.getAuthHeaders(false),
        },
      )
      .pipe(
        timeout(6000),

        tap(() => {
          this.removeFromCache(id);
        }),
      );
  }
}
